from collections.abc import Callable, Iterable
from pathlib import Path
from threading import Lock
from typing import Any

from .config import WHISPER_COMPUTE_TYPE, WHISPER_DEVICE
from .schemas import RawCueSchema, WordTokenSchema

_model_lock = Lock()
_model_cache: dict[tuple[str, str, str], Any] = {}


def is_faster_whisper_available() -> bool:
    try:
        import faster_whisper  # noqa: F401

        return True
    except Exception:
        return False


def get_whisper_model(
    model_name: str,
    device: str = WHISPER_DEVICE,
    compute_type: str = WHISPER_COMPUTE_TYPE,
) -> Any:
    key = (model_name, device, compute_type)
    with _model_lock:
        if key not in _model_cache:
            from faster_whisper import WhisperModel

            _model_cache[key] = WhisperModel(
                model_name,
                device=device,
                compute_type=compute_type,
            )
        return _model_cache[key]


def normalize_segments_to_cues(segments: Iterable[Any]) -> list[RawCueSchema]:
    """
    Converts faster-whisper segment objects (or compatible mocks) into RawCueSchema
    entries with sanitized word-level timestamps.
    """
    cues: list[RawCueSchema] = []

    for seg in segments:
        no_speech = getattr(seg, "no_speech_prob", 0.0) or 0.0
        avg_logprob = getattr(seg, "avg_logprob", 0.0) or 0.0
        if no_speech > 0.75 and avg_logprob < -1.0:
            continue

        text = str(getattr(seg, "text", "") or "").strip()
        if not text:
            continue

        start_ms = max(0, int(round(float(getattr(seg, "start", 0.0)) * 1000)))
        raw_end_ms = int(round(float(getattr(seg, "end", 0.0)) * 1000))
        end_ms = max(start_ms + 150, raw_end_ms)

        raw_words = getattr(seg, "words", None)
        words: list[WordTokenSchema] | None = None
        if raw_words:
            sanitized_words: list[WordTokenSchema] = []
            for w in raw_words:
                w_text = str(getattr(w, "word", None) or getattr(w, "text", "") or "").strip()
                if not w_text:
                    continue
                w_start = max(
                    start_ms,
                    int(round(float(getattr(w, "start", start_ms / 1000)) * 1000)),
                )
                w_raw_end = int(round(float(getattr(w, "end", end_ms / 1000)) * 1000))
                w_end = min(end_ms, max(w_start + 30, w_raw_end))
                if w_end <= w_start:
                    w_end = w_start + 30
                sanitized_words.append(
                    WordTokenSchema(text=w_text, startMs=w_start, endMs=w_end)
                )
            if sanitized_words:
                words = sanitized_words

        cues.append(
            RawCueSchema(
                id=f"whisper-{len(cues) + 1}",
                startMs=start_ms,
                endMs=end_ms,
                text=text,
                words=words,
            )
        )

    return cues


def transcribe_audio_file(
    audio_path: Path,
    model_name: str,
    language: str | None = None,
    on_progress: Callable[[int, str], None] | None = None,
    is_cancelled: Callable[[], bool] | None = None,
) -> tuple[list[RawCueSchema], str | None, float | None]:
    """
    Runs faster-whisper on `audio_path` with VAD and word-level timestamps.
    Returns `(cues, detected_language, duration_sec)`.
    """
    if on_progress:
        on_progress(40, f"Loading Whisper ({model_name}) model...")

    model = get_whisper_model(model_name)

    if is_cancelled and is_cancelled():
        raise RuntimeError("Transcription cancelled by user.")

    if on_progress:
        on_progress(45, f"Transcribing audio with Whisper ({model_name})...")

    segments_gen, info = model.transcribe(
        str(audio_path),
        language=language,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
    )

    total_duration = float(getattr(info, "duration", 0.0) or 0.0)
    detected_language = getattr(info, "language", None)
    collected_segments: list[Any] = []

    for seg in segments_gen:
        if is_cancelled and is_cancelled():
            raise RuntimeError("Transcription cancelled by user.")
        collected_segments.append(seg)
        if on_progress and total_duration > 0:
            ratio = min(1.0, max(0.0, float(getattr(seg, "end", 0.0)) / total_duration))
            pct = min(96, 45 + int(ratio * 50))
            on_progress(pct, f"Transcribing audio with Whisper ({model_name})...")

    cues = normalize_segments_to_cues(collected_segments)
    return cues, detected_language, total_duration if total_duration > 0 else None

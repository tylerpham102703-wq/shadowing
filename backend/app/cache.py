import json
from pathlib import Path
from pydantic import BaseModel

from .config import CACHE_DIR
from .schemas import RawCueSchema


class CachedTranscript(BaseModel):
    videoId: str
    model: str
    language: str | None
    detectedLanguage: str | None
    durationSec: float | None
    cues: list[RawCueSchema]


def _cache_path(video_id: str, model: str, language: str | None, cache_dir: Path = CACHE_DIR) -> Path:
    lang_key = language or "auto"
    safe_name = f"{video_id}_{model}_{lang_key}.json"
    return cache_dir / safe_name


def load_cached_transcript(
    video_id: str,
    model: str,
    language: str | None,
    cache_dir: Path = CACHE_DIR,
) -> CachedTranscript | None:
    path = _cache_path(video_id, model, language, cache_dir)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return CachedTranscript.model_validate(data)
    except Exception:
        return None


def save_cached_transcript(
    entry: CachedTranscript,
    language_key: str | None,
    cache_dir: Path = CACHE_DIR,
) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = _cache_path(entry.videoId, entry.model, language_key, cache_dir)
    path.write_text(entry.model_dump_json(indent=2), encoding="utf-8")
    return path

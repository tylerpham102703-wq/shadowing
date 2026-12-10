from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock
from uuid import uuid4

from .cache import CachedTranscript, load_cached_transcript, save_cached_transcript
from .config import TEMP_DIR
from .schemas import JobStatus, JobStatusResponse, RawCueSchema, TranscribeRequest
from .whisper_engine import transcribe_audio_file
from .youtube_audio import download_youtube_audio


@dataclass
class JobRecord:
    job_id: str
    status: JobStatus = "queued"
    stage_message: str = "Queued for transcription..."
    progress_pct: int = 0
    detected_language: str | None = None
    duration_sec: float | None = None
    cues: list[RawCueSchema] | None = None
    error: str | None = None
    cancelled: bool = False
    temp_files: list[Path] = field(default_factory=list)

    def to_response(self) -> JobStatusResponse:
        return JobStatusResponse(
            jobId=self.job_id,
            status=self.status,
            stageMessage=self.stage_message,
            progressPct=self.progress_pct,
            detectedLanguage=self.detected_language,
            durationSec=self.duration_sec,
            cues=self.cues,
            error=self.error,
        )


class TranscriptionJobManager:
    def __init__(self, max_workers: int = 1) -> None:
        self._jobs: dict[str, JobRecord] = {}
        self._lock = Lock()
        self._executor = ThreadPoolExecutor(max_workers=max_workers)

    def get_job(self, job_id: str) -> JobStatusResponse | None:
        with self._lock:
            record = self._jobs.get(job_id)
            return record.to_response() if record else None

    def cancel_job(self, job_id: str) -> JobStatusResponse | None:
        with self._lock:
            record = self._jobs.get(job_id)
            if not record:
                return None
            record.cancelled = True
            if record.status in ("queued", "downloading", "transcribing"):
                record.status = "cancelled"
                record.stage_message = "Transcription cancelled."
            return record.to_response()

    def _update_job(
        self,
        job_id: str,
        *,
        status: JobStatus | None = None,
        progress_pct: int | None = None,
        stage_message: str | None = None,
    ) -> None:
        with self._lock:
            record = self._jobs.get(job_id)
            if not record or record.cancelled:
                return
            if status is not None:
                record.status = status
            if progress_pct is not None:
                record.progress_pct = progress_pct
            if stage_message is not None:
                record.stage_message = stage_message

    def _is_cancelled(self, job_id: str) -> bool:
        with self._lock:
            record = self._jobs.get(job_id)
            return bool(record and record.cancelled)

    def submit_youtube_job(self, request: TranscribeRequest) -> tuple[JobStatusResponse, bool]:
        if not request.forceRefresh:
            cached = load_cached_transcript(
                request.videoId, request.model, request.language
            )
            if cached is not None:
                job_id = f"job_{uuid4().hex[:10]}"
                record = JobRecord(
                    job_id=job_id,
                    status="completed",
                    stage_message="Loaded cached Whisper transcript.",
                    progress_pct=100,
                    detected_language=cached.detectedLanguage,
                    duration_sec=cached.durationSec,
                    cues=cached.cues,
                )
                with self._lock:
                    self._jobs[job_id] = record
                return record.to_response(), True

        job_id = f"job_{uuid4().hex[:10]}"
        record = JobRecord(job_id=job_id)
        with self._lock:
            self._jobs[job_id] = record

        self._executor.submit(self._run_youtube_job, job_id, request)
        return record.to_response(), False

    def submit_uploaded_audio_job(
        self,
        temp_audio_path: Path,
        model: str,
        language: str | None,
    ) -> JobStatusResponse:
        job_id = f"job_{uuid4().hex[:10]}"
        record = JobRecord(
            job_id=job_id,
            status="transcribing",
            stage_message=f"Preparing uploaded audio for Whisper ({model})...",
            progress_pct=35,
            temp_files=[temp_audio_path],
        )
        with self._lock:
            self._jobs[job_id] = record

        self._executor.submit(
            self._run_audio_file_job, job_id, temp_audio_path, model, language
        )
        return record.to_response()

    def _cleanup_temp_files(self, job_id: str) -> None:
        with self._lock:
            record = self._jobs.get(job_id)
            files = list(record.temp_files) if record else []
        for path in files:
            try:
                if path.exists():
                    path.unlink()
            except OSError:
                pass

    def _run_youtube_job(self, job_id: str, request: TranscribeRequest) -> None:
        audio_path: Path | None = None
        try:
            if self._is_cancelled(job_id):
                return

            self._update_job(
                job_id,
                status="downloading",
                progress_pct=5,
                stage_message="Downloading YouTube audio...",
            )

            audio_path, yt_duration = download_youtube_audio(
                request.videoId,
                TEMP_DIR,
                job_id,
                on_progress=lambda pct, msg: self._update_job(
                    job_id, progress_pct=pct, stage_message=msg
                ),
                is_cancelled=lambda: self._is_cancelled(job_id),
            )

            with self._lock:
                if job_id in self._jobs:
                    self._jobs[job_id].temp_files.append(audio_path)

            if self._is_cancelled(job_id):
                return

            self._update_job(
                job_id,
                status="transcribing",
                progress_pct=38,
                stage_message=f"Transcribing audio with Whisper ({request.model})...",
            )

            cues, detected_lang, whisper_duration = transcribe_audio_file(
                audio_path,
                request.model,
                request.language,
                on_progress=lambda pct, msg: self._update_job(
                    job_id, progress_pct=pct, stage_message=msg
                ),
                is_cancelled=lambda: self._is_cancelled(job_id),
            )

            final_duration = whisper_duration or yt_duration
            if self._is_cancelled(job_id):
                return

            save_cached_transcript(
                CachedTranscript(
                    videoId=request.videoId,
                    model=request.model,
                    language=request.language,
                    detectedLanguage=detected_lang,
                    durationSec=final_duration,
                    cues=cues,
                ),
                language_key=request.language,
            )

            with self._lock:
                record = self._jobs[job_id]
                record.status = "completed"
                record.progress_pct = 100
                record.stage_message = f"Transcribed {len(cues)} timed segments."
                record.detected_language = detected_lang
                record.duration_sec = final_duration
                record.cues = cues
        except Exception as exc:
            with self._lock:
                record = self._jobs[job_id]
                if not record.cancelled:
                    record.status = "failed"
                    record.error = str(exc)
                    record.stage_message = "Transcription failed."
        finally:
            self._cleanup_temp_files(job_id)

    def _run_audio_file_job(
        self,
        job_id: str,
        audio_path: Path,
        model: str,
        language: str | None,
    ) -> None:
        try:
            if self._is_cancelled(job_id):
                return

            cues, detected_lang, duration = transcribe_audio_file(
                audio_path,
                model,
                language,
                on_progress=lambda pct, msg: self._update_job(
                    job_id, progress_pct=pct, stage_message=msg
                ),
                is_cancelled=lambda: self._is_cancelled(job_id),
            )

            if self._is_cancelled(job_id):
                return

            with self._lock:
                record = self._jobs[job_id]
                record.status = "completed"
                record.progress_pct = 100
                record.stage_message = f"Transcribed {len(cues)} timed segments."
                record.detected_language = detected_lang
                record.duration_sec = duration
                record.cues = cues
        except Exception as exc:
            with self._lock:
                record = self._jobs[job_id]
                if not record.cancelled:
                    record.status = "failed"
                    record.error = str(exc)
                    record.stage_message = "Transcription failed."
        finally:
            self._cleanup_temp_files(job_id)


job_manager = TranscriptionJobManager()

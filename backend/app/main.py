from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .config import AVAILABLE_MODELS, DEFAULT_MODEL, TEMP_DIR
from .job_manager import job_manager
from .schemas import (
    HealthResponse,
    JobStatusResponse,
    TranscribeRequest,
    TranscribeStartResponse,
    WhisperModelName,
)
from .whisper_engine import is_faster_whisper_available
from .youtube_audio import get_ffmpeg_executable, is_yt_dlp_available

app = FastAPI(title="Shadowing Whisper Service", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".mp4", ".webm", ".ogg", ".flac"}


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    whisper_ok = is_faster_whisper_available()
    yt_dlp_ok = is_yt_dlp_available()
    ffmpeg_ok = get_ffmpeg_executable() is not None
    return HealthResponse(
        ok=whisper_ok and yt_dlp_ok,
        engine="faster-whisper",
        ffmpegAvailable=ffmpeg_ok,
        ytDlpAvailable=yt_dlp_ok,
        availableModels=list(AVAILABLE_MODELS),
        defaultModel=DEFAULT_MODEL,
    )


@app.post("/api/transcribe", response_model=TranscribeStartResponse, status_code=202)
def start_transcription(payload: TranscribeRequest) -> TranscribeStartResponse:
    job, cached = job_manager.submit_youtube_job(payload)
    return TranscribeStartResponse(
        jobId=job.jobId,
        status=job.status,
        cached=cached,
    )


@app.post("/api/transcribe/upload", response_model=TranscribeStartResponse, status_code=202)
async def start_uploaded_audio_transcription(
    file: UploadFile = File(...),
    model: WhisperModelName = Form("small"),
    language: str | None = Form(None),
) -> TranscribeStartResponse:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported media extension '{suffix}'. Allowed: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}",
        )

    TEMP_DIR.mkdir(parents=True, exist_ok=True)
    temp_path = TEMP_DIR / f"upload_{uuid4().hex[:10]}{suffix}"
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded media file is empty.")
    temp_path.write_bytes(content)

    clean_lang = None if not language or language.strip().lower() == "auto" else language.strip().lower()
    job = job_manager.submit_uploaded_audio_job(temp_path, model, clean_lang)
    return TranscribeStartResponse(jobId=job.jobId, status=job.status, cached=False)


@app.get("/api/jobs/{job_id}", response_model=JobStatusResponse)
def get_job_status(job_id: str) -> JobStatusResponse:
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Transcription job not found.")
    return job


@app.delete("/api/jobs/{job_id}", response_model=JobStatusResponse)
def cancel_job(job_id: str) -> JobStatusResponse:
    job = job_manager.cancel_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Transcription job not found.")
    return job

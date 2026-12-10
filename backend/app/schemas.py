import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator

VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")

WhisperModelName = Literal["tiny", "base", "small", "medium", "large-v3"]
JobStatus = Literal[
    "queued",
    "downloading",
    "transcribing",
    "completed",
    "failed",
    "cancelled",
]


class WordTokenSchema(BaseModel):
    text: str
    startMs: int = Field(ge=0)
    endMs: int = Field(ge=0)


class RawCueSchema(BaseModel):
    id: str
    startMs: int = Field(ge=0)
    endMs: int = Field(ge=0)
    text: str
    words: list[WordTokenSchema] | None = None


class TranscribeRequest(BaseModel):
    videoId: str
    model: WhisperModelName = "small"
    language: str | None = None
    forceRefresh: bool = False

    @field_validator("videoId")
    @classmethod
    def validate_video_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not VIDEO_ID_PATTERN.match(cleaned):
            raise ValueError("videoId must be a valid 11-character YouTube ID.")
        return cleaned

    @field_validator("language")
    @classmethod
    def validate_language(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not cleaned or cleaned == "auto":
            return None
        if not re.match(r"^[a-z]{2,3}(?:-[a-z]{2,4})?$", cleaned):
            raise ValueError("language must be a valid ISO language code.")
        return cleaned


class TranscribeStartResponse(BaseModel):
    jobId: str
    status: JobStatus
    cached: bool = False


class JobStatusResponse(BaseModel):
    jobId: str
    status: JobStatus
    stageMessage: str
    progressPct: int = Field(ge=0, le=100)
    detectedLanguage: str | None = None
    durationSec: float | None = None
    cues: list[RawCueSchema] | None = None
    error: str | None = None


class HealthResponse(BaseModel):
    ok: bool
    engine: str
    ffmpegAvailable: bool
    ytDlpAvailable: bool
    availableModels: list[str]
    defaultModel: str

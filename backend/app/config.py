import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CACHE_DIR = Path(os.getenv("WHISPER_CACHE_DIR", str(BASE_DIR / "cache")))
TEMP_DIR = Path(os.getenv("WHISPER_TEMP_DIR", str(BASE_DIR / "temp")))

AVAILABLE_MODELS = ("tiny", "base", "small", "medium", "large-v3")
DEFAULT_MODEL = os.getenv("WHISPER_DEFAULT_MODEL", "small")
WHISPER_DEVICE = os.getenv("WHISPER_DEVICE", "auto")
WHISPER_COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
MAX_DURATION_SEC = int(os.getenv("WHISPER_MAX_DURATION_SEC", "3600"))

import shutil
from collections.abc import Callable
from pathlib import Path

from .config import MAX_DURATION_SEC
from .schemas import VIDEO_ID_PATTERN


def get_ffmpeg_executable() -> str | None:
    on_path = shutil.which("ffmpeg")
    if on_path:
        return on_path
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def is_yt_dlp_available() -> bool:
    try:
        import yt_dlp  # noqa: F401

        return True
    except Exception:
        return False


def download_youtube_audio(
    video_id: str,
    output_dir: Path,
    job_id: str,
    on_progress: Callable[[int, str], None] | None = None,
    is_cancelled: Callable[[], bool] | None = None,
) -> tuple[Path, float | None]:
    """
    Safely downloads the best audio track for a validated 11-character YouTube videoId.
    Returns `(audio_file_path, duration_sec)`.
    """
    if not VIDEO_ID_PATTERN.match(video_id):
        raise ValueError("Invalid YouTube video ID.")

    import yt_dlp

    output_dir.mkdir(parents=True, exist_ok=True)
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    out_template = str(output_dir / f"{job_id}.%(ext)s")
    ffmpeg_location = get_ffmpeg_executable()

    def progress_hook(status_dict: dict) -> None:
        if is_cancelled and is_cancelled():
            raise RuntimeError("Transcription cancelled by user.")
        if status_dict.get("status") == "downloading" and on_progress:
            total = status_dict.get("total_bytes") or status_dict.get("total_bytes_estimate")
            downloaded = status_dict.get("downloaded_bytes") or 0
            if total and total > 0:
                pct = min(35, max(5, int((downloaded / total) * 30) + 5))
                on_progress(pct, "Downloading YouTube audio...")

    ydl_opts: dict = {
        "format": "bestaudio[ext=m4a]/bestaudio/best",
        "outtmpl": out_template,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "progress_hooks": [progress_hook],
    }
    if ffmpeg_location:
        ydl_opts["ffmpeg_location"] = ffmpeg_location

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(watch_url, download=False)
            duration = info.get("duration") if isinstance(info, dict) else None
            if duration and duration > MAX_DURATION_SEC:
                raise ValueError(
                    f"Video duration ({int(duration)}s) exceeds the {MAX_DURATION_SEC}s limit."
                )

            if is_cancelled and is_cancelled():
                raise RuntimeError("Transcription cancelled by user.")

            info = ydl.extract_info(watch_url, download=True)
            prepared = Path(ydl.prepare_filename(info))
            if not prepared.exists():
                candidates = list(output_dir.glob(f"{job_id}.*"))
                if not candidates:
                    raise RuntimeError("yt-dlp finished without producing an audio file.")
                prepared = candidates[0]
            return prepared, float(duration) if duration is not None else None
    except ValueError:
        raise
    except Exception as exc:
        message = str(exc)
        if "Private video" in message or "Sign in" in message or "age" in message.lower():
            raise RuntimeError(
                "YouTube restricted audio download for this video. Upload a transcript or local audio file instead."
            ) from exc
        raise RuntimeError(f"Failed to download YouTube audio: {message}") from exc

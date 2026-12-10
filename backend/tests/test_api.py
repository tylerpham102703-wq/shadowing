from pathlib import Path
from fastapi.testclient import TestClient

from app import job_manager as jm_module
from app.cache import CachedTranscript, save_cached_transcript
from app.main import app
from app.schemas import RawCueSchema, WordTokenSchema

client = TestClient(app)


def test_health_endpoint_reports_capabilities():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["engine"] == "faster-whisper"
    assert "small" in data["availableModels"]
    assert isinstance(data["ytDlpAvailable"], bool)
    assert isinstance(data["ffmpegAvailable"], bool)


def test_transcribe_uses_cache_and_returns_completed_cues(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(jm_module, "load_cached_transcript", lambda vid, m, lang: CachedTranscript(
        videoId=vid,
        model=m,
        language=lang,
        detectedLanguage="en",
        durationSec=12.5,
        cues=[
            RawCueSchema(
                id="whisper-1",
                startMs=500,
                endMs=2500,
                text="Testing Whisper cache.",
                words=[
                    WordTokenSchema(text="Testing", startMs=500, endMs=1000),
                    WordTokenSchema(text="Whisper", startMs=1000, endMs=1600),
                    WordTokenSchema(text="cache.", startMs=1600, endMs=2500),
                ],
            )
        ],
    ))

    start_resp = client.post(
        "/api/transcribe",
        json={"videoId": "M7lc1UVf-VE", "model": "small"},
    )
    assert start_resp.status_code == 202
    start_data = start_resp.json()
    assert start_data["cached"] is True
    assert start_data["status"] == "completed"

    job_resp = client.get(f"/api/jobs/{start_data['jobId']}")
    assert job_resp.status_code == 200
    job_data = job_resp.json()
    assert job_data["status"] == "completed"
    assert job_data["detectedLanguage"] == "en"
    assert len(job_data["cues"]) == 1
    assert job_data["cues"][0]["words"][0]["text"] == "Testing"


def test_transcribe_runs_download_and_whisper_pipeline(tmp_path: Path, monkeypatch):
    dummy_audio = tmp_path / "dummy.m4a"
    dummy_audio.write_bytes(b"fake audio bytes")

    monkeypatch.setattr(jm_module, "TEMP_DIR", tmp_path)
    monkeypatch.setattr(jm_module, "load_cached_transcript", lambda *args, **kwargs: None)
    monkeypatch.setattr(
        jm_module,
        "download_youtube_audio",
        lambda video_id, output_dir, job_id, **kwargs: (dummy_audio, 18.0),
    )
    monkeypatch.setattr(
        jm_module,
        "transcribe_audio_file",
        lambda path, model, lang, **kwargs: (
            [RawCueSchema(id="whisper-1", startMs=100, endMs=1800, text="Live pipeline works.")],
            "en",
            18.0,
        ),
    )
    saved_entries = []
    monkeypatch.setattr(
        jm_module,
        "save_cached_transcript",
        lambda entry, language_key: saved_entries.append(entry),
    )

    manager = jm_module.TranscriptionJobManager(max_workers=1)
    monkeypatch.setattr("app.main.job_manager", manager)

    start_resp = client.post(
        "/api/transcribe",
        json={"videoId": "dQw4w9WgXcQ", "model": "tiny", "language": "en"},
    )
    assert start_resp.status_code == 202
    job_id = start_resp.json()["jobId"]

    # Wait briefly for worker thread to finish
    import time

    final_data = None
    for _ in range(40):
        res = client.get(f"/api/jobs/{job_id}").json()
        if res["status"] in ("completed", "failed"):
            final_data = res
            break
        time.sleep(0.05)

    assert final_data is not None
    assert final_data["status"] == "completed"
    assert final_data["cues"][0]["text"] == "Live pipeline works."
    assert len(saved_entries) == 1
    assert not dummy_audio.exists()  # cleaned up in finally block


def test_transcribe_rejects_invalid_video_id():
    resp = client.post("/api/transcribe", json={"videoId": "invalid-id", "model": "small"})
    assert resp.status_code == 422


def test_get_and_cancel_missing_job_returns_404():
    assert client.get("/api/jobs/nonexistent").status_code == 404
    assert client.delete("/api/jobs/nonexistent").status_code == 404

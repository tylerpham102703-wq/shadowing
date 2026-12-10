from types import SimpleNamespace
import pytest
from pydantic import ValidationError

from app.schemas import TranscribeRequest
from app.whisper_engine import normalize_segments_to_cues


def test_transcribe_request_validates_video_id_strictly():
    req = TranscribeRequest(videoId="M7lc1UVf-VE", model="small", language="EN")
    assert req.videoId == "M7lc1UVf-VE"
    assert req.language == "en"

    with pytest.raises(ValidationError):
        TranscribeRequest(videoId="bad;rm -rf /")

    with pytest.raises(ValidationError):
        TranscribeRequest(videoId="https://youtube.com/watch?v=M7lc1UVf-VE")


def test_normalize_segments_to_cues_sanitizes_words_and_filters_hallucinations():
    segments = [
        SimpleNamespace(
            start=1.0,
            end=3.4,
            text="  Hello world.  ",
            no_speech_prob=0.05,
            avg_logprob=-0.2,
            words=[
                SimpleNamespace(word=" Hello", start=1.0, end=1.0),  # 0ms word
                SimpleNamespace(word="  ", start=1.2, end=1.3),
                SimpleNamespace(word=" world.", start=1.4, end=3.8),  # exceeds seg.end
            ],
        ),
        SimpleNamespace(
            start=4.0,
            end=6.0,
            text="Thank you for watching",
            no_speech_prob=0.92,
            avg_logprob=-1.5,
            words=None,
        ),
    ]

    cues = normalize_segments_to_cues(segments)
    assert len(cues) == 1
    assert cues[0].id == "whisper-1"
    assert cues[0].startMs == 1000
    assert cues[0].endMs == 3400
    assert cues[0].text == "Hello world."
    assert cues[0].words is not None
    assert len(cues[0].words) == 2
    assert cues[0].words[0].text == "Hello"
    assert cues[0].words[0].endMs == 1030
    assert cues[0].words[1].text == "world."
    assert cues[0].words[1].endMs == 3400

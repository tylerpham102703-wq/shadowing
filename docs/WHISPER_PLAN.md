# Whisper Auto-Transcription Integration Plan

> **Purpose:** Detailed architecture and implementation plan for adding **automatic Whisper transcription with timestamps** to **Shadowing Studio**, in addition to the existing manual transcript upload/paste workflow (`.srt`, `.vtt`, `.txt`, `.json`).
>
> **Status:** `[Implemented — Phases W1–W3 + Local Media Upload]`
> **Target Integration Point:** `ImportModal` → Whisper Backend Service → `RawCue[]` (with `WordToken[]`) → Existing `segmentCuesIntoSentences()` Pipeline
> **Last Updated:** 2026-12-10

---

## Table of Contents

1. [Goals & User Experience](#1-goals--user-experience)
2. [Why a Companion Transcription Service Is Needed](#2-why-a-companion-transcription-service-is-needed)
3. [Whisper Engine Options & Recommended Stack](#3-whisper-engine-options--recommended-stack)
4. [End-to-End Architecture & Data Flow](#4-end-to-end-architecture--data-flow)
5. [Backend Service Design & API Contract](#5-backend-service-design--api-contract)
6. [Whisper Output Normalization & Segmenter Integration](#6-whisper-output-normalization--segmenter-integration)
7. [Frontend UI / UX Changes](#7-frontend-ui--ux-changes)
8. [Security, Reliability & Edge Cases](#8-security-reliability--edge-cases)
9. [Phased Implementation Roadmap](#9-phased-implementation-roadmap)
10. [Implementation Reference (Fill As Developed)](#10-implementation-reference-fill-as-developed)
11. [Testing & Verification Plan](#11-testing--verification-plan)

---

## 1. Goals & User Experience

Currently, users must supply both a YouTube link and an external transcript file (`.srt`, `.vtt`, `.txt`, or `.json`). With Whisper integration:

1. **Zero-transcript workflow:** A user can paste **only a YouTube video link**, click **Transcribe with Whisper**, and automatically receive punctuated, sentence-segmented text with accurate timestamps.
2. **Existing file workflow preserved:** Users can still upload or paste their own `.srt`/`.vtt`/`.txt`/`.json` transcript anytime (for instant loading, offline static hosting, or custom subtitles).
3. **Higher timestamp precision:** Using Whisper word-level timestamps (`word_timestamps=True`), every `SentenceItem` gets exact spoken `startMs` and `endMs` boundaries—improving both **Click-to-Play** and **Stop at each sentence** accuracy.
4. **Local-first & cost-free default:** Primary engine runs locally via `faster-whisper` (no API fees, works offline once audio is fetched), with an optional cloud OpenAI Whisper adapter if desired later.

---

## 2. Why a Companion Transcription Service Is Needed

A pure browser SPA cannot directly download YouTube audio streams or run medium/large Whisper models reliably across devices because:

- **CORS & Stream Signing:** YouTube media streams reject cross-origin browser `fetch` requests and require signature/player extraction handled by tools such as `yt-dlp`.
- **Audio Extraction:** Converting streams to 16 kHz mono WAV requires `ffmpeg`.
- **Compute & Memory:** Running accurate multilingual Whisper models (`small` / `medium` / `large-v3`) in browser JS/WASM is slow and memory-constrained for 10–60 minute videos.

**Architectural Consequence:** Add an optional companion backend service (e.g., `backend/` running on `http://localhost:8000` in dev, proxied by Vite `/api` -> `http://localhost:8000`). The frontend checks `/api/health`; if the backend is offline, the manual transcript upload tab continues working without errors.

---

## 3. Whisper Engine Options & Recommended Stack

| Option | Engine | Pros | Cons | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **A (Default)** | **Python FastAPI + `yt-dlp` + `faster-whisper`** | 4x faster than stock OpenAI `whisper` (CTranslate2), `int8` CPU & `float16` GPU support, built-in Silero VAD (`vad_filter=True`), native word-level timestamps, zero API cost | Requires Python 3.10+ and `ffmpeg` installed locally | **Recommended primary engine** |
| **B (Optional Cloud)** | **OpenAI Transcriptions API** (`whisper-1` / `verbose_json`) | Zero local CPU/GPU load, fast turnaround | Requires API key & per-minute billing; 25 MB file cap requires `ffmpeg` audio chunking | Optional pluggable provider in Phase W3 |
| **C (Fallback Audio Upload)** | **User-uploaded audio/video file** (`.mp3`, `.wav`, `.m4a`, `.mp4`) sent to Whisper | Works even if YouTube blocks `yt-dlp` download or video is private/local | Requires user to have the media file | Good secondary input inside Whisper tab |

### Recommended Backend Dependencies (`backend/requirements.txt`)
- `fastapi` + `uvicorn[standard]` — Async HTTP server & SSE/polling endpoints
- `faster-whisper` — CTranslate2 Whisper inference with `word_timestamps=True`
- `yt-dlp` — Audio-only extraction from YouTube video IDs
- `pydantic` — Strict request/response validation
- System prerequisite: `ffmpeg` on `PATH`

---

## 4. End-to-End Architecture & Data Flow

```text
+-------------------------------------------------------------------------+
| Frontend (Vite + React)                                                 |
|                                                                         |
|  ImportModal:                                                           |
|   [Tab 1: Auto-Transcribe (Whisper)]   [Tab 2: Upload / Paste File]     |
|     - YouTube URL -> extractYouTubeVideoId()                            |
|     - Model: tiny | base | small | medium | large-v3                    |
|     - Language: auto | en | ja | vi | ...                               |
|                |                                     |                  |
|                v                                     v                  |
|     POST /api/transcribe                   parseRawTranscript()         |
|     Poll GET /api/jobs/:jobId                        |                  |
|                |                                     |                  |
|                +-----------------+-------------------+                  |
|                                  |                                      |
|                                  v                                      |
|                     RawCue[] (with WordToken[])                         |
|                                  |                                      |
|                                  v                                      |
|                 segmentCuesIntoSentences(cues, options)                 |
|                                  |                                      |
|                                  v                                      |
|              ShadowingProject -> VideoPane + TranscriptPane             |
+-------------------------------------------------------------------------+
                                   ^
                                   | JSON over HTTP (/api/*)
                                   v
+-------------------------------------------------------------------------+
| Companion Whisper Service (FastAPI — backend/)                          |
|                                                                         |
|  1. Validate videoId (^[A-Za-z0-9_-]{11}$) & check disk cache           |
|  2. Job Worker (Thread/Process Pool, max 1-2 concurrent jobs):          |
|     a. yt-dlp downloads best audio -> temp/<jobId>.m4a                  |
|     b. ffmpeg converts to 16kHz mono WAV (or faster-whisper decodes)    |
|     c. faster-whisper transcribes with word_timestamps=True & VAD       |
|     d. Map segments + words -> RawCue[] JSON                            |
|     e. Save to cache/<videoId>_<model>_<lang>.json & delete temp audio  |
+-------------------------------------------------------------------------+
```

### Planned Directory Additions
```text
shadowing/
├── docs/
│   └── WHISPER_PLAN.md              # This plan document
├── backend/                         # [Planned - Phase W1]
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                  # FastAPI routes (/api/health, /api/transcribe, /api/jobs/:id)
│   │   ├── config.py                # Model defaults, cache dir, max video duration
│   │   ├── schemas.py               # Pydantic models matching RawCue & WordToken
│   │   ├── youtube_audio.py         # Safe yt-dlp wrapper (arg array, no shell=True)
│   │   ├── whisper_engine.py        # faster-whisper model loader & inference
│   │   ├── job_manager.py           # Async job queue, status tracking, cancellation
│   │   └── cache.py                 # Disk cache by videoId + model + language
│   └── tests/
│       ├── test_whisper_mapping.py
│       └── test_api.py
└── src/
    ├── lib/whisperClient.ts         # [Planned - Phase W3] Typed API client + polling
    └── components/ImportModal.tsx   # [Planned - Phase W3] Dual-tab import UI
```

---

## 5. Backend Service Design & API Contract

### 5.1 `GET /api/health`
Returns backend readiness so the frontend knows whether Whisper transcription is available:
```json
{
  "ok": true,
  "engine": "faster-whisper",
  "ffmpegAvailable": true,
  "ytDlpAvailable": true,
  "availableModels": ["tiny", "base", "small", "medium", "large-v3"],
  "defaultModel": "small"
}
```

### 5.2 `POST /api/transcribe`
Starts an asynchronous transcription job (or returns immediately if cached).

**Request Body:**
```json
{
  "videoId": "M7lc1UVf-VE",
  "model": "small",
  "language": null,
  "forceRefresh": false
}
```
- `videoId`: Strictly validated against `^[A-Za-z0-9_-]{11}$` (never pass arbitrary URLs directly to CLI).
- `model`: `"tiny" | "base" | "small" | "medium" | "large-v3"` (default `"small"` — best balance of accuracy, punctuation, and CPU speed).
- `language`: Optional ISO-639-1 code (`"en"`, `"ja"`, `"es"`, `"vi"`, etc.); `null` triggers Whisper auto-detection.

**Response (`202 Accepted` or `200 OK` on cache hit):**
```json
{
  "jobId": "job_9f2c1a",
  "status": "queued",
  "cached": false
}
```

### 5.3 `GET /api/jobs/{jobId}`
Polled by the frontend every `1000ms` (or upgraded to Server-Sent Events `GET /api/jobs/{jobId}/events`):
```json
{
  "jobId": "job_9f2c1a",
  "status": "transcribing",
  "stageMessage": "Transcribing audio with Whisper (small)...",
  "progressPct": 58,
  "detectedLanguage": "en",
  "durationSec": 184.5,
  "cues": null,
  "error": null
}
```
When `status === "completed"`, `cues` contains an array matching the frontend's `RawCue[]` type:
```json
[
  {
    "id": "whisper-1",
    "startMs": 1020,
    "endMs": 4850,
    "text": "Welcome to the YouTube IFrame API demonstration.",
    "words": [
      { "text": "Welcome", "startMs": 1020, "endMs": 1410 },
      { "text": "to", "startMs": 1410, "endMs": 1560 }
    ]
  }
]
```

### 5.4 `DELETE /api/jobs/{jobId}`
Cancels a queued or in-progress job and cleans up temporary audio files.

---

## 6. Whisper Output Normalization & Segmenter Integration

Our existing `src/lib/segmenter.ts` (`segmentCuesIntoSentences`) already accepts `RawCue[]` with optional `words?: WordToken[]`. To ensure Whisper segments produce clean sentences:

1. **Word Token Sanitization (Backend):**
   - Whisper tokens often include leading whitespace (`" world."`); `.strip()` each token's text.
   - Skip empty tokens and enforce `endMs >= startMs + 30` so zero-duration Whisper tokens don't collapse.
   - Clamp each word's `[startMs, endMs]` inside its parent segment bounds.
2. **Silence & Hallucination Filtering:**
   - Enable `vad_filter=True` in `faster-whisper` (`vad_parameters={"min_silence_duration_ms": 500}`) to eliminate common Whisper hallucinations during music/silence (e.g., repeated `"Thank you for watching"`).
   - Enable `condition_on_previous_text=True` carefully (or disable on repetitive loops) and filter segments with `no_speech_prob > 0.75` when `avg_logprob < -1.0`.
3. **Frontend Re-use:**
   - Pass the returned `cues` straight into `segmentCuesIntoSentences(cues, options)`!
   - Update `ShadowingProject.sourceFormat` type in `src/types/transcript.ts` to `'srt' | 'vtt' | 'txt' | 'json' | 'whisper'` and optionally store `rawCues?: RawCue[]` (or `whisperMeta?: { model, language }`) so users can see how the transcript was generated and re-segment without re-running Whisper.

---

## 7. Frontend UI / UX Changes

### 7.1 `ImportModal.tsx` Dual-Mode Flow
Replace the single transcript-required form with a two-tab selector while keeping the YouTube URL input shared at the top:

```text
+---------------------------------------------------------------+
| Load YouTube Video & Transcript                               |
|                                                               |
| YouTube Video URL or ID: [ https://www.youtube.com/watch?... ]|
| Session Title (optional): [ ...                             ] |
|                                                               |
| +-----------------------------+-----------------------------+ |
| | (•) Auto-Transcribe (Whisper)| ( ) Upload / Paste File    | |
| +-----------------------------+-----------------------------+ |
| | Model: [ small (Recommended) v ]  Language: [ Auto v ]    | |
| | Backend status: ● Connected (faster-whisper ready)        | |
| |                                                           | |
| | [===========-------] 58% — Transcribing audio... [Cancel] | |
| +-----------------------------------------------------------+ |
|                                                               |
| [x] Strip [Music] tags    Pause split threshold: [850ms v]    |
|                                      [Cancel]  [Transcribe]   |
+---------------------------------------------------------------+
```

- **Fallback behavior when backend is offline:** Show a clear status pill (`Whisper backend offline — start backend or use Upload / Paste File tab`) so users never hit a confusing network error.
- **Validation rule update:**
  - In **Upload / Paste File** tab: require both a valid YouTube URL and transcript content (current behavior).
  - In **Auto-Transcribe (Whisper)** tab: require **only** a valid YouTube URL!

### 7.2 Vite Dev Proxy (`vite.config.ts`)
Configure Vite's `server.proxy` so `/api` routes cleanly to `http://localhost:8000` during local development without CORS configuration issues.

---

## 8. Security, Reliability & Edge Cases

1. **No Command Injection:** Never pass user-entered URLs directly into a shell string. Extract the 11-character `videoId`, validate `^[A-Za-z0-9_-]{11}$`, build `https://www.youtube.com/watch?v={videoId}`, and invoke `yt-dlp` via `subprocess.run([...], shell=False)`.
2. **Resource & Duration Guardrails:**
   - Reject or warn on videos exceeding configurable `MAX_DURATION_SEC` (e.g. `3600` seconds / 60 minutes) before downloading/transcribing.
   - Limit worker concurrency (`ThreadPoolExecutor(max_workers=1)`) so simultaneous clicks don't spawn multiple Whisper models and exhaust RAM.
   - Cache the loaded `WhisperModel` instance in memory (keyed by model name) to avoid reloading weights on every request.
3. **Temp File Cleanup:** Always delete temporary downloaded audio files in a `try/finally` block once transcription finishes, fails, or is cancelled.
4. **YouTube Download Failures:** Handle age-restricted, private, or bot-blocked videos cleanly and suggest switching to the **Upload / Paste File** tab (or uploading a local audio file if Phase W3 adds audio upload).
5. **Model Download UX:** On first run of a Whisper model (e.g. `small` ~500 MB), report a clear `"Downloading Whisper model (first-time setup)..."` stage message so the UI does not look frozen.

---

## 9. Phased Implementation Roadmap

### Phase W1 — Whisper Backend Core `[Planned]`
- [ ] Create `backend/` Python package with `requirements.txt` (`fastapi`, `uvicorn`, `faster-whisper`, `yt-dlp`, `pydantic`)
- [ ] Implement `youtube_audio.py` (`yt-dlp` audio download + metadata duration check)
- [ ] Implement `whisper_engine.py` (`faster-whisper` singleton loader + `RawCue` / `WordToken` normalization + VAD)
- [ ] Add Python unit tests for `WordToken` normalization and `videoId` validation

### Phase W2 — Async Job Queue, Progress & Caching `[Planned]`
- [ ] Implement `job_manager.py` (queued/downloading/transcribing/completed/failed states, progress percentage, cancellation)
- [ ] Implement `cache.py` (`videoId + model + language` JSON caching)
- [ ] Expose FastAPI routes (`/api/health`, `/api/transcribe`, `/api/jobs/{jobId}`, `DELETE /api/jobs/{jobId}`)
- [ ] Add FastAPI `TestClient` integration tests with mocked `yt-dlp` and `faster-whisper`

### Phase W3 — Frontend Integration & Dual-Mode `ImportModal` `[Planned]`
- [ ] Add `'whisper'` to `TranscriptFormat` in `src/types/transcript.ts`
- [ ] Configure `/api` proxy in `vite.config.ts`
- [ ] Build `src/lib/whisperClient.ts` (health check, start job, poll status, cancel job)
- [ ] Update `src/components/ImportModal.tsx` with **Auto-Transcribe (Whisper)** and **Upload / Paste File** tabs + live progress UI
- [ ] Add Vitest + Testing Library tests for `ImportModal` Whisper tab (mocked `whisperClient`, offline backend fallback, cancellation)

### Phase W4 — Optional Enhancements & End-to-End QA `[Planned]`
- [ ] Optional: Support uploading a local audio/video file (`.mp3`, `.wav`, `.mp4`) directly to Whisper when YouTube download is blocked
- [ ] Optional: Support OpenAI Whisper API provider toggle via environment variable `OPENAI_API_KEY`
- [ ] End-to-end verification with a live YouTube video (auto-transcribe -> sentence segmentation -> click-to-play -> auto-stop -> edit -> export)
- [ ] Update `README.md` and `DOCUMENTATION.md` with backend setup instructions

---

## 10. Implementation Reference (Fill As Developed)

> Fill in exact file paths, environment variables, and model benchmarks as Phases W1–W4 are built.

- **Backend Start Command:** `[To Be Filled — e.g. uvicorn app.main:app --reload --port 8000]`
- **Environment Variables:** `[To Be Filled — e.g. WHISPER_DEVICE=cpu|cuda, WHISPER_COMPUTE_TYPE=int8, WHISPER_CACHE_DIR=...]`
- **Measured Transcription Speed:** `[To Be Filled]`

---

## 11. Testing & Verification Plan

### Automated Tests (Planned)
- **Backend (`pytest`):**
  - `videoId` validation rejects malformed URLs/shell metacharacters
  - `whisper_engine.py` converts Whisper segments + words into valid `RawCue[]` with monotonic `startMs < endMs`
  - `job_manager.py` handles completion, failure cleanup, cache hits, and cancellation
- **Frontend (`vitest`):**
  - `ImportModal` allows submitting with **only** a YouTube URL when Whisper tab is selected
  - Progress bar updates across `queued -> downloading -> transcribing -> completed` and passes resulting `cues` into `segmentCuesIntoSentences()`
  - Offline `/api/health` gracefully directs the user to the Upload/Paste File tab

### Manual End-to-End Checks (Planned)
- [ ] Transcribe a 2–3 minute English YouTube video with `small` model and verify punctuation + word-aligned sentence timestamps
- [ ] Transcribe a non-English video (e.g., Japanese or Vietnamese) with auto-language detection
- [ ] Confirm Stop-at-each-sentence pauses accurately at Whisper-generated sentence boundaries

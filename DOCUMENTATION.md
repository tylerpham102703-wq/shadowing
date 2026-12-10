# Shadowing App — Living Documentation & Development Plan

> **How to use this document:** This is the living source of truth for the **YouTube Shadowing** application. Sections marked `[Planned]` or `[To Be Filled]` should be updated as each phase is designed, implemented, and verified.
>
> **Repository:** `https://github.com/tylerpham102703-wq/shadowing.git`
> **Project Status:** Implemented (Phases 1–5 Complete)
> **Last Updated:** 2026-12-10

---

## Table of Contents

1. [Project Overview & Goals](#1-project-overview--goals)
2. [Core Functional Requirements](#2-core-functional-requirements)
3. [Proposed Tech Stack & Rationale](#3-proposed-tech-stack--rationale)
4. [System Architecture & Data Flow](#4-system-architecture--data-flow)
5. [Data Models & Storage Schema](#5-data-models--storage-schema)
6. [Transcript Processing & Sentence Segmentation Spec](#6-transcript-processing--sentence-segmentation-spec)
7. [UI / UX Layout & Interaction Design](#7-ui--ux-layout--interaction-design)
8. [YouTube Playback & Auto-Stop State Machine](#8-youtube-playback--auto-stop-state-machine)
9. [Phased Implementation Roadmap](#9-phased-implementation-roadmap)
10. [Implementation Reference (Fill As Developed)](#10-implementation-reference-fill-as-developed)
11. [Architecture Decision Log (ADR)](#11-architecture-decision-log-adr)
12. [Testing & Verification Checklist](#12-testing--verification-checklist)
13. [Development & Progress Log](#13-development--progress-log)

---

## 1. Project Overview & Goals

**Shadowing** is a language-learning web application built for **shadowing practice** with YouTube videos. A learner supplies a YouTube video link and a timestamped transcription file; the app intelligently reconstructs full, meaningful sentences with accurate start/end timestamps and presents a synchronized split-screen workspace:

- **Left Pane:** Embedded YouTube video player with playback controls.
- **Right Pane:** Interactive sentence-by-sentence transcript with timestamps and practice controls (click-to-seek, inline sentence & timestamp editing, hide/reveal sentences, and stop-at-each-sentence vs. continuous playback).

### Design Principles
- **Client-first & fast:** Parsing, sentence segmentation, editing, and persistence work locally in the browser with zero required backend setup in v1.
- **Timestamp fidelity:** Splitting/merging raw caption cues into meaningful sentences must preserve accurate timing so clicking or auto-stopping on a sentence lands cleanly on the spoken audio.
- **Learner-focused ergonomics:** Minimal friction between listening, repeating, hiding text to test comprehension, and fixing imperfect auto-generated captions.

---

## 2. Core Functional Requirements

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| FR-1 | Accept a YouTube video URL (`youtube.com/watch?v=`, `youtu.be/`, `shorts/`, `embed/`) and validate/extract the video ID | P0 | `[Done]` |
| FR-2 | Accept a timestamped transcription file upload (`.srt`, `.vtt`, `.txt`, `.json`) or pasted transcript text | P0 | `[Done]` |
| FR-3 | Split raw transcription cues into meaningful sentences with accurate `startMs` and `endMs` timestamps | P0 | `[Done]` |
| FR-4 | Render split-pane layout: YouTube video on the **left**, sentence transcription with timestamps on the **right** | P0 | `[Done]` |
| FR-5 | **Click-to-play:** Clicking any sentence seeks the video to that sentence's start timestamp and plays | P0 | `[Done]` |
| FR-6 | **Edit sentences & timestamps:** Edit sentence text, start time, and end time (plus merge/split sentences) | P0 | `[Done]` |
| FR-7 | **Hide sentences:** Toggle visibility of individual sentences and/or all sentence text (blind shadowing mode) | P0 | `[Done]` |
| FR-8 | **Playback mode toggle:** Switch between **Stop at each sentence** (auto-pause at sentence end) and **Continuous play** | P0 | `[Done]` |
| FR-9 | Highlight currently playing sentence in real time and auto-scroll transcript panel | P1 | `[Done]` |
| FR-10 | Persist workspace projects locally (`localStorage`) and export edited transcripts (`.srt` / `.vtt` / `.json`) | P1 | `[Done]` |
| FR-11 | Keyboard shortcuts for shadowing flow (Play/Pause, Replay sentence, Next/Prev sentence, Toggle hide) | P2 | `[Done]` |

---

## 3. Proposed Tech Stack & Rationale

> **Status:** `[Confirmed & Implemented]`

| Layer | Implemented Choice | Rationale |
| :--- | :--- | :--- |
| **Framework** | React 19 + TypeScript 5 + Vite 6 | Fast HMR, strict typing for timestamp math and state machines, static build deployable anywhere |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) + Lucide Icons | Rapid responsive split-pane UI and clean, accessible control bars |
| **Video Integration** | YouTube IFrame Player API | Official embed API supporting `seekTo`, `getCurrentTime`, `playVideo`, `pauseVideo`, and `setPlaybackRate` |
| **Transcript Parsing** | Custom TypeScript parsers (`.srt`, `.vtt`, `.txt`, `.json`) | Full control over YouTube VTT rolling-cue deduplication, inline word timestamps, and sentence boundary heuristics |
| **State & Persistence** | React state + `localStorage` | Lightweight reactive state with automatic draft saving and sample demo project |
| **Testing** | Vitest + React Testing Library + jsdom | Fast unit & component tests for parsers, sentence segmentation, timestamp math, and UI controls |

---

## 4. System Architecture & Data Flow

```text
+-----------------------+      +-----------------------------------+
|  YouTube URL Input    | ---> |  URL Parser -> Video ID           |
+-----------------------+      +-----------------------------------+
                                                 |
+-----------------------+      +-----------------------------------+
|  Transcript File      | ---> |  Format Detector & Raw Parser     |
|  (.srt/.vtt/.txt/.json)      |  (SRT / VTT / Timestamped TXT)    |
+-----------------------+      +-----------------------------------+
                                                 |
                                                 v
                               +-----------------------------------+
                               |  Normalizer & Deduplicator        |
                               |  (clean tags, rolling VTT cues)   |
                               +-----------------------------------+
                                                 |
                                                 v
                               +-----------------------------------+
                               |  Sentence Segmentation Engine     |
                               |  (punctuation + pause heuristics  |
                               |   + proportional time mapping)    |
                               +-----------------------------------+
                                                 |
                                                 v
+------------------------------------------------------------------+
|                        Workspace State Store                     |
|  - videoId, playerState, currentTimeMs                           |
|  - sentences: SentenceItem[] (text, startMs, endMs, hidden)      |
|  - playbackMode: 'continuous' | 'stop-per-sentence'              |
|  - globalHideText: boolean                                       |
+------------------------------------------------------------------+
          |                                           |
          v                                           v
+-------------------------+             +--------------------------+
|  Left Pane:             | <---------> |  Right Pane:             |
|  YouTubePlayer          |  sync loop  |  TranscriptPanel         |
|  (IFrame API wrapper)   |  (~50ms)    |  - Toolbar & Toggles     |
|                         |             |  - SentenceList / Row    |
|                         |             |  - Inline Editor         |
+-------------------------+             +--------------------------+
```

### Implemented Directory Structure

```text
shadowing/
├── DOCUMENTATION.md                 # Living plan & technical documentation (this file)
├── README.md                        # Quick-start overview & scripts
├── index.html                       # Vite entry HTML
├── package.json                     # Dependencies & npm scripts
├── tsconfig.json                    # Strict TypeScript config
├── vite.config.ts                   # Vite + Tailwind v4 + Vitest config
├── docs/
│   └── WHISPER_PLAN.md              # Detailed plan for Whisper auto-transcription (Phase W1–W4)
├── src/
│   ├── index.css                    # Tailwind CSS entry
│   ├── main.tsx                     # React 19 root mount
│   ├── App.tsx                      # Split-pane workspace, header, shortcuts, project state
│   ├── types/
│   │   └── transcript.ts            # Core interfaces (SentenceItem, RawCue, ShadowingProject)
│   ├── lib/
│   │   ├── youtube.ts               # YouTube URL validation & video ID extraction
│   │   ├── time.ts                  # ms <-> HH:MM:SS.mmm formatting & timestamp parsing
│   │   ├── parsers/
│   │   │   ├── index.ts             # Format auto-detection & dispatch
│   │   │   ├── srt.ts               # SubRip (.srt) parser
│   │   │   ├── vtt.ts               # WebVTT (.vtt) rolling-cue & inline word timing parser
│   │   │   ├── txt.ts               # Timestamped plain-text parser
│   │   │   └── json.ts              # Whisper / timedtext JSON parser
│   │   ├── segmenter.ts             # Sentence boundary engine & proportional time mapping
│   │   ├── playback.ts              # Active sentence lookup & end-boundary detection
│   │   ├── sentenceMutations.ts     # Pure edit, split, merge, add, delete helpers
│   │   ├── exporters.ts             # Export edited sentences to .srt, .vtt, .json
│   │   ├── storage.ts               # localStorage persistence
│   │   └── sampleProject.ts         # Built-in demo video & multi-cue transcript
│   ├── hooks/
│   │   ├── useYouTubePlayer.ts      # YouTube IFrame Player API loader & controller
│   │   └── usePlaybackSync.ts       # 50ms playback sync & auto-stop state machine
│   └── components/
│       ├── VideoPane.tsx            # Left pane: YouTube embed + transport & speed controls
│       ├── TranscriptPane.tsx       # Right pane: scrollable sentence list + auto-scroll
│       ├── TranscriptControls.tsx   # Stop/Continuous toggle, Hide all, Search, Add, Reset
│       ├── SentenceRow.tsx          # Click-to-play row, hide/peek, inline edit/split/merge
│       └── ImportModal.tsx          # YouTube link + transcript file/paste modal
└── tests/
    ├── setup.ts                     # Testing Library jest-dom setup
    ├── youtube.test.ts              # URL extraction tests
    ├── time.test.ts                 # Timestamp parsing & formatting tests
    ├── parsers.test.ts              # SRT, VTT, TXT, JSON parser tests
    ├── segmenter.test.ts            # Segmentation & exporter tests
    ├── playback.test.ts             # Sync boundary & mutation tests
    └── transcriptPane.test.tsx      # UI tests for click, edit, hide, stop/continuous
```

---

## 5. Data Models & Storage Schema

> Update exact TypeScript interfaces once implemented in `src/types/`.

### Core Entities (Planned)

```ts
export type PlaybackMode = 'continuous' | 'stop-per-sentence';

export interface WordToken {
  text: string;
  startMs: number;
  endMs: number;
}

export interface RawCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  words?: WordToken[];
}

export interface SentenceItem {
  id: string;
  index: number;
  text: string;
  startMs: number;
  endMs: number;
  hidden: boolean;       // Per-sentence visibility toggle
  isEdited: boolean;     // Tracks manual edits vs. original parsed output
}

export interface ShadowingProject {
  id: string;
  title: string;
  youtubeUrl: string;
  videoId: string;
  sourceFormat: 'srt' | 'vtt' | 'txt' | 'json';
  sentences: SentenceItem[];
  originalSentences: SentenceItem[]; // Retained for "Reset edits"
  settings: {
    playbackMode: PlaybackMode;
    hideAllText: boolean;
    autoScroll: boolean;
    playbackRate: number;
  };
  updatedAt: string;
}
```

### Persistence Notes
- **Storage keys:** `shadowing.projects.v1` (array of `ShadowingProject`) and `shadowing.activeProjectId.v1` (string) in `window.localStorage` (`src/lib/storage.ts`).
- **Fallback / Demo behavior:** When storage is empty or corrupted, `loadSavedProjects()` initializes a built-in demo project (`createSampleProject()`).

---

## 6. Transcript Processing & Sentence Segmentation Spec

Raw transcripts rarely align 1:1 with complete sentences. Subtitles often break mid-phrase across cues, contain multiple sentences in a single cue, or (in YouTube auto-generated `.vtt`) repeat lines across rolling cues.

### Processing Pipeline

1. **Format Detection & Raw Parsing**
   - **`.srt`**: Parse index, `HH:MM:SS,mmm --> HH:MM:SS,mmm`, and multi-line cue text.
   - **`.vtt`**: Strip `WEBVTT` header/metadata, parse `HH:MM:SS.mmm` (or `MM:SS.mmm`) cue ranges, strip `<c>` / `<b>` / `<i>` tags, and extract inline word-level `<HH:MM:SS.mmm>` timing tags when present.
   - **`.txt`**: Support common timestamped transcript formats (`[00:12] text`, `00:12:34 text`, `(01:23) text`). When `endMs` is absent, infer `endMs` from the next cue's `startMs` (or estimate via character/word duration for the final line).
   - **`.json`**: Support standard segment arrays (`{ start, end, text }` or `{ startMs, endMs, text }`, including Whisper-style JSON).

2. **Normalization & Deduplication**
   - Collapse internal newlines/extra whitespace within cues.
   - Deduplicate rolling/overlapping cues commonly produced by YouTube auto-captions (where cue $N+1$ repeats the tail of cue $N$).
   - Filter empty cues; optionally strip or flag non-speech markers (`[Music]`, `[Applause]`) via an import toggle.

3. **Token Stream Construction**
   - Build an ordered stream of timed spans/words across all cues.
   - Where word-level timestamps exist (e.g., enhanced VTT or Whisper JSON), use exact word `startMs`/`endMs`.
   - Where only cue-level timestamps exist, map character offsets inside a cue to time proportionally:
     $$\text{t}(\text{charOffset}) = \text{startMs} + \frac{\text{charOffset}}{\text{cueLength}} \times (\text{endMs} - \text{startMs})$$
   - **Why:** If one raw cue contains `"That's amazing. Now let's move on."`, proportional mapping gives Sentence 1 (`"That's amazing."`) an accurate `endMs` and Sentence 2 (`"Now let's move on."`) a clean `startMs` in the middle of the cue rather than overlapping the whole cue.

4. **Sentence Boundary Detection**
   - **Primary (Punctuated Text):**
     - Split on sentence-ending punctuation (`.`, `!`, `?`, `...`, `。`, `！`, `？`) followed by whitespace or cue end (including closing quotes/parentheses like `."` or `?)`).
     - Protect false boundaries: common abbreviations (`Mr.`, `Mrs.`, `Dr.`, `Prof.`, `U.S.`, `e.g.`, `i.e.`, `etc.`, `vs.`), decimal numbers (`3.14`), and URLs/emails.
   - **Fallback (Unpunctuated / Auto-Generated Transcripts):**
     - If punctuation density is below a threshold (e.g., `< 1` terminal punctuation mark per 40 words), apply **pause-based segmentation**: split when the silence gap between adjacent cues exceeds a configurable threshold (e.g., `700ms–1000ms`), bounded by min/max sentence duration/word limits so chunks remain practical for shadowing.
   - **Post-Processing Cleanup:**
     - Ensure `startMs < endMs` (enforce minimum duration, e.g., `300ms`, if zero-length).
     - Prevent overlapping end/start collisions if needed (`sentence[i].endMs <= sentence[i+1].startMs` or allow configurable padding).

### Edge Cases to Test (Fill Results in Section 12)
- Multi-cue single sentence (sentence spans 3+ subtitle blocks).
- Multi-sentence single cue (2+ sentences inside one timestamp block).
- Rolling YouTube `.vtt` with duplicate overlapping lines.
- Unpunctuated Whisper/YouTube transcript.
- Abbreviations (`Dr. Smith went to the U.S. in 2024.`) and decimals (`$4.50`).

---

## 7. UI / UX Layout & Interaction Design

### Desktop Split-Pane Layout
```text
+-----------------------------------------------------------------------------------+
| Header: App Title | YouTube URL Input | Upload Transcript | Project Selector/Export |
+-----------------------------------------+-----------------------------------------+
|                                         | Transcription Controls Bar:             |
|                                         | [Stop at Each Sentence v / Continuous]  |
|        YouTube Video Player             | [Hide All Text] [Auto-Scroll] [Search]  |
|           (16:9 Responsive)             +-----------------------------------------+
|                                         | 1. [00:04.2 - 00:08.1] [Edit] [Hide]    |
|                                         |    "Welcome back to the channel."       |
|  Quick Transport Controls:              +-----------------------------------------+
|  [Play/Pause] [Replay Sentence]         | 2. [00:08.3 - 00:13.6] [Edit] [Hide]    |
|  [Prev] [Next] [Speed: 1.0x]            |    "Today we are breaking down..."      |
|                                         +-----------------------------------------+
|  Active Sentence Banner / Progress      | 3. [00:14.0 - 00:18.5] [Edit] [Show]    |
|                                         |    [ Sentence hidden — click to peek ]  |
+-----------------------------------------+-----------------------------------------+
```

### Required Control Behaviors

1. **Click Sentence to Play**
   - Clicking a sentence card (outside edit/action buttons) seeks the YouTube player to `sentence.startMs / 1000` and triggers `playVideo()`.
   - Updates `activeSentenceId` immediately for crisp UI feedback.

2. **Edit Sentences & Timestamps**
   - Clicking `Edit` on a sentence switches that row into inline edit mode:
     - Editable text area for the sentence text.
     - Start timestamp and End timestamp inputs (`MM:SS.mmm` or `HH:MM:SS.mmm`) with validation (`0 <= startMs < endMs`).
     - Helper buttons: **"Set Start to Current Video Time"** and **"Set End to Current Video Time"** so users can fine-tune boundaries while listening.
     - Structural edits: **Split sentence** (at cursor/time), **Merge with next**, **Delete sentence**, **Insert new sentence**.
   - Changes save to project state and local storage immediately upon confirming (`Save` / `Enter` or `Cancel` to discard).

3. **Hide Sentences**
   - **Per-sentence Hide toggle:** Hides/masks that specific sentence's text while keeping its timestamp and row controls visible (shows a subtle placeholder such as `"Hidden — click Show or hover/peek"`).
   - **Global Hide All toggle ("Blind Shadowing Mode"):** Masks all sentence texts across the transcript at once so the learner can listen and shadow purely by ear, with optional quick-peek on a single sentence without losing the global setting.

4. **Stop at Each Sentence vs. Keep Playing**
   - Clear segmented toggle or switch in the Transcription toolbar:
     - **Continuous Play:** Video plays straight through from sentence to sentence; active highlight tracks progress.
     - **Stop at Each Sentence:** Video pauses automatically when playback reaches the active sentence's `endMs`.

---

## 8. YouTube Playback & Auto-Stop State Machine

Because the YouTube IFrame Player API does not provide native per-segment stop callbacks, the sync hook must manage playback reliably without race conditions.

### Sync Loop Design
- Poll `player.getCurrentTime()` at `~50ms` intervals (or `requestAnimationFrame` throttled) **only while `playerState === PLAYING`**.
- Convert `currentTime` to milliseconds (`nowMs = currentTime * 1000`).

### Auto-Stop Rules (`playbackMode === 'stop-per-sentence'`)
1. Track `targetSentenceId` (set when the user clicks a sentence, uses Prev/Next/Replay, or resumes playback inside a sentence).
2. While `PLAYING`:
   - Look up `targetSentence`.
   - If `nowMs >= targetSentence.endMs - STOP_TOLERANCE_MS` (e.g., `40ms` lookahead to compensate for IFrame polling latency):
     - Call `player.pauseVideo()`.
     - Mark `stoppedAtSentenceId = targetSentence.id` so it doesn't immediately re-trigger if the user nudges playback.
3. **Edge Cases to Handle:**
   - **User clicks a new sentence while playing:** Immediately update `targetSentenceId`, clear `stoppedAtSentenceId`, call `seekTo(newSentence.startMs / 1000, true)`, and play.
   - **User manually scrubs the YouTube progress bar:** Detect jump outside `[targetSentence.startMs - 250, targetSentence.endMs + 250]`, re-resolve `targetSentenceId` from `nowMs`, and update active highlight.
   - **User clicks Play after an auto-stop:** If playback is at the end of `stoppedAtSentenceId`, offer deterministic behavior: either advance to the next sentence (`nextSentence.startMs`) or resume from current time (document chosen behavior in ADR once implemented).
   - **Gap between sentences:** Handle silence gaps gracefully so the active sentence doesn't flicker to `null` before `endMs` is checked.

---

## 9. Phased Implementation Roadmap

### Phase 0 — Project Setup & Planning `[Done]`
- [x] Create `c:\Personal\shadowing` workspace folder
- [x] Create living documentation & plan (`DOCUMENTATION.md`, `README.md`)
- [x] Initialize git repository, connect remote, and push initial commit

### Phase 1 — App Scaffolding & YouTube Embed `[Done]`
- [x] Initialize Vite + React + TypeScript + Tailwind CSS project (and Vitest)
- [x] Build YouTube URL parser & validator (`src/lib/youtube.ts`) + unit tests
- [x] Build YouTube IFrame API loader & `VideoPane` component
- [x] Implement responsive two-column split layout (video left, transcript right)
- [x] Fill Section 10 with scaffolded file inventory & setup commands

### Phase 2 — Transcript Parsing & Sentence Segmentation `[Done]`
- [x] Implement time formatting/parsing utilities (`HH:MM:SS.mmm` <-> `ms`) + unit tests
- [x] Implement parsers for `.srt`, `.vtt` (including rolling cues & inline timestamps), `.txt`, `.json`
- [x] Implement sentence segmentation engine (punctuation rules + abbreviation guards + pause-gap fallback + proportional timestamp interpolation)
- [x] Add transcript file upload + paste modal/input flow
- [x] Write comprehensive unit tests with real-world messy `.srt`/`.vtt` fixtures

### Phase 3 — Core Transcription Controls `[Done]`
- [x] **Click-to-play:** Clicking any sentence seeks YouTube player and starts playback
- [x] **Playback sync:** Real-time active sentence highlighting + auto-scroll toggle
- [x] **Stop-at-each-sentence mode:** Implement auto-pause state machine + Continuous toggle
- [x] **Hide sentences:** Per-sentence hide/reveal + global Blind Shadowing toggle (plus per-row Peek)
- [x] **Edit mode:** Inline text & timestamp editing with validation + "Now" (snap to current video time) buttons + Merge/Split/Delete/Add sentence actions

### Phase 4 — Persistence, Export & Shadowing Ergonomics `[Done]`
- [x] Auto-save projects and edits to `localStorage` + Reset to original transcript
- [x] Export edited transcript to `.srt`, `.vtt`, and `.json`
- [x] Add playback speed selector (`0.5x`–`1.5x`), Replay sentence, Prev/Next sentence, and keyboard shortcuts
- [x] Polish empty states, error banners (invalid YouTube ID, unembeddable video, malformed transcript), and responsive layout

### Phase 5 — QA, Testing & Verification `[Done (Automated) / Pending Manual Browser Check]`
- [x] Complete unit & component tests for parsers, segmenter, playback sync, and all 4 core transcription controls (24 tests passing)
- [ ] Cross-browser manual verification (Chrome, Edge, Firefox) with live YouTube videos
- [x] Update `README.md` and `DOCUMENTATION.md` with setup commands, architecture reference, and test results

---

## 10. Implementation Reference (Fill As Developed)

### 10.1 Environment & Commands
- **Package Manager:** `npm` (`11.20.0`, Node `v26.13.1`)
- **Install:** `npm install`
- **Dev Server:** `npm run dev`
- **Typecheck:** `npm run typecheck` (`tsc --noEmit`)
- **Build:** `npm run build` (`tsc -b && vite build`)
- **Test:** `npm test` (`vitest run`)

### 10.2 Implemented Modules & Responsibilities
| Module Path | Purpose | Key Exports | Phase Added |
| :--- | :--- | :--- | :--- |
| `src/types/transcript.ts` | Shared TypeScript interfaces | `PlaybackMode`, `RawCue`, `SentenceItem`, `ShadowingProject` | Phase 1 |
| `src/lib/youtube.ts` | YouTube URL/ID parsing | `extractYouTubeVideoId`, `buildYouTubeWatchUrl` | Phase 1 |
| `src/lib/time.ts` | Timestamp parsing & formatting | `parseTimestamp`, `formatDisplayTime`, `formatEditableTimestamp`, `formatSubtitleTimestamp` | Phase 2 |
| `src/lib/parsers/*` | Multi-format cue parsing & auto-detection | `detectTranscriptFormat`, `parseRawTranscript`, `parseSrt`, `parseVtt`, `parseTimestampedText`, `parseJsonTranscript` | Phase 2 |
| `src/lib/segmenter.ts` | Sentence splitting & proportional timing | `segmentCuesIntoSentences` | Phase 2 |
| `src/lib/playback.ts` | Time-to-sentence lookup & end-stop check | `findSentenceAtTime`, `hasReachedSentenceEnd` | Phase 3 |
| `src/lib/sentenceMutations.ts` | Immutable edit/split/merge/add/delete helpers | `updateSentence`, `splitSentenceAtMidpoint`, `mergeWithNextSentence`, `deleteSentenceById`, `addSentenceAfter` | Phase 3 |
| `src/lib/exporters.ts` | Export edited transcripts | `exportToSrt`, `exportToVtt`, `exportToJson` | Phase 4 |
| `src/lib/storage.ts` | `localStorage` persistence | `loadSavedProjects`, `saveProjects`, `loadActiveProjectId`, `saveActiveProjectId` | Phase 4 |
| `src/lib/sampleProject.ts` | Default demo session | `createSampleProject` | Phase 4 |
| `src/hooks/useYouTubePlayer.ts` | YouTube IFrame API wrapper | `useYouTubePlayer`, `YouTubePlayerState` | Phase 1 |
| `src/hooks/usePlaybackSync.ts` | 50ms playback sync & auto-stop loop | `usePlaybackSync` | Phase 3 |
| `src/components/VideoPane.tsx` | Left video panel & transport controls | `VideoPane` | Phase 1 |
| `src/components/TranscriptPane.tsx` | Right sentence list & auto-scroll | `TranscriptPane` | Phase 3 |
| `src/components/TranscriptControls.tsx` | Mode switch, hide-all, search, add, reset | `TranscriptControls` | Phase 3 |
| `src/components/SentenceRow.tsx` | Sentence row, hide/peek, inline editor | `SentenceRow` | Phase 3 |
| `src/components/ImportModal.tsx` | YouTube URL & transcript upload modal | `ImportModal` | Phase 2 |
| `src/App.tsx` | Main workspace state & keyboard shortcuts | `App` | Phase 1–4 |

### 10.3 Component Hierarchy & State Flow
- `App` owns `projects[]` and `activeProjectId`, persisted automatically to `localStorage`.
- `useYouTubePlayer` mounts the YouTube IFrame player into `VideoPane` (`lg:col-span-6`, sticky on desktop).
- `usePlaybackSync` polls `getCurrentTimeMs()` every `50ms` while `PLAYING`:
  - In `stop-per-sentence` mode, calls `pause()` when `nowMs >= targetSentence.endMs - 45ms` and records `stoppedAtSentenceId`.
  - In `continuous` mode (or when manually scrubbed outside the target sentence), updates `activeSentenceId` dynamically via `findSentenceAtTime()`.
- `TranscriptPane` renders `TranscriptControls` and `SentenceRow` items (`lg:col-span-6`), routing clicks to `sync.playSentence` and edits/hide/split/merge mutations back to `App`.

### 10.4 Known Limitations & Edge Cases
- **YouTube IFrame polling resolution:** `getCurrentTime()` is polled every `50ms`, so auto-stop precision is typically within ~50–100ms depending on browser tab throttling and playback speed.
- **Unembeddable videos:** Videos whose owners disable third-party embedding (YouTube error codes `101` / `150`) show a clear error banner in `VideoPane`.
- **Unpunctuated transcripts:** Auto-generated transcripts lacking punctuation rely on pause-gap (`>= 850ms` default) and max-word (`20`) heuristics; users can adjust boundaries inline with Split/Merge/Edit.

---

## 11. Architecture Decision Log (ADR)

| ID | Date | Decision | Alternatives Considered | Rationale & Trade-offs |
| :--- | :--- | :--- | :--- | :--- |
| ADR-001 | 2026-12-10 | Client-side first architecture (React + TS + Vite) | Full-stack app with backend transcription fetcher | Keeps v1 zero-backend and easy to host; user provides YouTube link + transcript file directly |
| ADR-002 | 2026-12-10 | Tailwind CSS v4 + React `useState` + `localStorage` | CSS Modules / Zustand / IndexedDB | Minimal bundle size (`~87 kB` gzipped JS) and zero extra state boilerplate for v1 |
| ADR-003 | 2026-12-10 | Pressing Play (`Space` / button) after an auto-stop advances to the next sentence | Stay paused at end or auto-replay current sentence | Smooth shadowing flow: Play advances to the next phrase while `R` / `Replay` immediately repeats the current sentence |

---

## 12. Testing & Verification Checklist

### Automated Unit & Component Tests (`npm test` — Verified 2026-12-10)
- [x] YouTube URL extraction (`tests/youtube.test.ts` — 4/4 passed)
- [x] Timestamp parsing & formatting (`tests/time.test.ts` — 3/3 passed)
- [x] `.srt`, `.vtt`, `.txt`, `.json` parsers (`tests/parsers.test.ts` — 4/4 passed)
- [x] Sentence splitter & exporters (`tests/segmenter.test.ts` — 5/5 passed)
- [x] Playback boundary & sentence mutation helpers (`tests/playback.test.ts` — 4/4 passed)
- [x] `TranscriptPane` click-to-play, inline edit + validation, per-row/global hide, and Stop/Keep playing toggles (`tests/transcriptPane.test.tsx` — 4/4 passed)
- [x] `npm run typecheck` and `npm run build` passed cleanly

### Manual / UI Verification (Pending Live Browser Run)
- [ ] Verify live YouTube IFrame playback and 50ms auto-stop accuracy in Chrome/Edge/Firefox with a real video
- [ ] Verify mobile responsive stacking

---

## 13. Development & Progress Log

### 2026-12-10 — Project Initialization (Phase 0)
- **Completed:** Created `c:\Personal\shadowing`, established living documentation and detailed architecture/implementation plan in `DOCUMENTATION.md`, added `README.md` and `.gitignore`.

### 2026-12-10 — Full v1 Implementation & Test Verification (Phases 1–5)
- **Completed:**
  - Scaffolded Vite 6 + React 19 + TypeScript + Tailwind CSS v4 + Vitest (`package.json`, `vite.config.ts`, `tsconfig.json`).
  - Built YouTube URL parser (`src/lib/youtube.ts`), IFrame API hook (`src/hooks/useYouTubePlayer.ts`), and left-pane `VideoPane` with speed, replay, prev/next, and transport controls.
  - Built `.srt`, `.vtt` (with rolling-line deduplication & inline word timings), `.txt`, and `.json` parsers (`src/lib/parsers/*`) plus sentence segmentation with proportional timestamp mapping and pause-gap fallback (`src/lib/segmenter.ts`).
  - Built 50ms sync & auto-stop state machine (`src/hooks/usePlaybackSync.ts`, `src/lib/playback.ts`) and right-pane `TranscriptPane` / `TranscriptControls` / `SentenceRow` supporting click-to-play, inline text & timestamp editing (`Now`, Split, Merge, Add, Delete), per-sentence & global hide/peek, and Stop-at-each-sentence vs. Continuous playback.
  - Added `localStorage` project persistence, `.srt`/`.vtt`/`.json` export, built-in sample project, `ImportModal`, and keyboard shortcuts (`Space`, `R`, `↑`/`↓`, `H`).
  - Verified `npm run typecheck`, `npm test` (6 files, 24 tests passed), and `npm run build`.
- **Next:** Complete GitHub authentication for `tylerpham102703-wq` and push `main` to origin; run manual live-video verification via `npm run dev`.

### 2026-12-10 — Whisper Auto-Transcription Plan & Implementation
- **Completed:** Created [docs/WHISPER_PLAN.md](./docs/WHISPER_PLAN.md) and implemented Phases W1–W3 + local audio upload:
  - Backend (`backend/app/`): FastAPI service (`/api/health`, `/api/transcribe`, `/api/transcribe/upload`, `/api/jobs/{job_id}`), `yt-dlp` audio extraction (`youtube_audio.py`), `faster-whisper` word-timestamp transcription + VAD (`whisper_engine.py`), sequential job queue + cleanup (`job_manager.py`), and JSON disk cache (`cache.py`).
  - Frontend: Vite `/api` proxy (`vite.config.ts`), `src/lib/whisperClient.ts`, and dual-tab `ImportModal.tsx` (**Auto-Transcribe (Whisper)** + **Upload / Paste File**).
- **Next:** Run live YouTube video benchmark with `npm run dev:whisper` + `npm run dev` to verify end-to-end Whisper transcription speed.

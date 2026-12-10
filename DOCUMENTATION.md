# Shadowing App — Living Documentation & Development Plan

> **How to use this document:** This is the living source of truth for the **YouTube Shadowing** application. Sections marked `[Planned]` or `[To Be Filled]` should be updated as each phase is designed, implemented, and verified.
>
> **Repository:** `https://github.com/tylerpham102703-wq/shadowing.git`
> **Project Status:** Planning (Phase 0)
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
| FR-1 | Accept a YouTube video URL (`youtube.com/watch?v=`, `youtu.be/`, `shorts/`, `embed/`) and validate/extract the video ID | P0 | `[Planned]` |
| FR-2 | Accept a timestamped transcription file upload (`.srt`, `.vtt`, `.txt`, `.json`) or pasted transcript text | P0 | `[Planned]` |
| FR-3 | Split raw transcription cues into meaningful sentences with accurate `startMs` and `endMs` timestamps | P0 | `[Planned]` |
| FR-4 | Render split-pane layout: YouTube video on the **left**, sentence transcription with timestamps on the **right** | P0 | `[Planned]` |
| FR-5 | **Click-to-play:** Clicking any sentence seeks the video to that sentence's start timestamp and plays | P0 | `[Planned]` |
| FR-6 | **Edit sentences & timestamps:** Edit sentence text, start time, and end time (plus merge/split sentences) | P0 | `[Planned]` |
| FR-7 | **Hide sentences:** Toggle visibility of individual sentences and/or all sentence text (blind shadowing mode) | P0 | `[Planned]` |
| FR-8 | **Playback mode toggle:** Switch between **Stop at each sentence** (auto-pause at sentence end) and **Continuous play** | P0 | `[Planned]` |
| FR-9 | Highlight currently playing sentence in real time and auto-scroll transcript panel | P1 | `[Planned]` |
| FR-10 | Persist workspace projects locally (`localStorage` / `IndexedDB`) and export edited transcripts (`.srt` / `.vtt` / `.json`) | P1 | `[Planned]` |
| FR-11 | Keyboard shortcuts for shadowing flow (Play/Pause, Replay sentence, Next/Prev sentence, Toggle hide) | P2 | `[Planned]` |

---

## 3. Proposed Tech Stack & Rationale

> **Status:** `[Proposed — confirm before Phase 1 scaffolding]`

| Layer | Proposed Choice | Rationale |
| :--- | :--- | :--- |
| **Framework** | React + TypeScript + Vite | Fast HMR, strict typing for timestamp math and state machines, static build deployable anywhere |
| **Styling** | Tailwind CSS (or CSS Modules) + Lucide Icons | Rapid responsive split-pane UI and clean, accessible control bars |
| **Video Integration** | YouTube IFrame Player API | Official embed API supporting `seekTo`, `getCurrentTime`, `playVideo`, `pauseVideo`, and `setPlaybackRate` |
| **Transcript Parsing** | Custom TypeScript parsers (`.srt`, `.vtt`, `.txt`, `.json`) | Full control over YouTube VTT rolling-cue deduplication, inline word timestamps, and sentence boundary heuristics |
| **State & Persistence** | React Context / Zustand + `localStorage` / `IndexedDB` | Lightweight reactive state with automatic draft saving |
| **Testing** | Vitest + React Testing Library | Fast unit tests for parsers, sentence segmentation, timestamp formatting, and auto-stop logic |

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

### Planned Directory Structure
> Update this tree with actual files and descriptions as modules are created.

```text
shadowing/
├── DOCUMENTATION.md          # Living plan & technical documentation (this file)
├── README.md                 # Quick-start overview
├── docs/                     # Supplemental docs, sample transcripts, screenshots
├── src/                      # [Planned - Phase 1]
│   ├── types/                # Data models (Transcript, SentenceItem, PlaybackMode)
│   ├── lib/
│   │   ├── youtube.ts        # URL validation & video ID extraction
│   │   ├── parsers/          # SRT, VTT, TXT, JSON raw cue parsers
│   │   ├── segmenter.ts      # Sentence splitting & timestamp mapping engine
│   │   ├── time.ts           # ms <-> HH:MM:SS.mmm formatting & validation
│   │   └── exporters.ts      # Export edited sentences back to SRT / VTT / JSON
│   ├── hooks/
│   │   ├── useYouTubePlayer.ts
│   │   └── usePlaybackSync.ts
│   ├── components/
│   │   ├── ImportModal.tsx / SetupBar.tsx
│   │   ├── VideoPane.tsx
│   │   ├── TranscriptPane.tsx
│   │   ├── TranscriptControls.tsx
│   │   └── SentenceRow.tsx
│   ├── store/                # Project state & persistence
│   └── App.tsx
└── tests/                    # [Planned - Phase 1+]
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

### Persistence Notes (To Be Filled)
- Storage key convention: `[To Be Filled]`
- Migration / versioning strategy: `[To Be Filled]`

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

### Phase 0 — Project Setup & Planning `[In Progress]`
- [x] Create `c:\Personal\shadowing` workspace folder
- [x] Create living documentation & plan (`DOCUMENTATION.md`, `README.md`)
- [ ] Initialize git repository, connect remote, and push initial commit *(repo initialized & committed locally; awaiting GitHub authentication for `tylerpham102703-wq`)*

### Phase 1 — App Scaffolding & YouTube Embed `[Planned]`
- [ ] Initialize Vite + React + TypeScript + Tailwind CSS project (and Vitest)
- [ ] Build YouTube URL parser & validator (`src/lib/youtube.ts`) + unit tests
- [ ] Build YouTube IFrame API loader & `VideoPane` component
- [ ] Implement responsive two-column split layout (video left, transcript right)
- [ ] Fill Section 10 with scaffolded file inventory & setup commands

### Phase 2 — Transcript Parsing & Sentence Segmentation `[Planned]`
- [ ] Implement time formatting/parsing utilities (`HH:MM:SS.mmm` <-> `ms`) + unit tests
- [ ] Implement parsers for `.srt`, `.vtt` (including rolling cues & inline timestamps), `.txt`, `.json`
- [ ] Implement sentence segmentation engine (punctuation rules + abbreviation guards + pause-gap fallback + proportional timestamp interpolation)
- [ ] Add transcript file upload + paste modal/input flow
- [ ] Write comprehensive unit tests with real-world messy `.srt`/`.vtt` fixtures

### Phase 3 — Core Transcription Controls `[Planned]`
- [ ] **Click-to-play:** Clicking any sentence seeks YouTube player and starts playback
- [ ] **Playback sync:** Real-time active sentence highlighting + auto-scroll toggle
- [ ] **Stop-at-each-sentence mode:** Implement auto-pause state machine + Continuous toggle
- [ ] **Hide sentences:** Per-sentence hide/reveal + global Blind Shadowing toggle
- [ ] **Edit mode:** Inline text & timestamp editing with validation + "Snap to current time" buttons + Merge/Split sentence actions

### Phase 4 — Persistence, Export & Shadowing Ergonomics `[Planned]`
- [ ] Auto-save projects and edits to `localStorage` / `IndexedDB` + Reset to original transcript
- [ ] Export edited transcript to `.srt`, `.vtt`, and `.json`
- [ ] Add playback speed selector (`0.5x`, `0.75x`, `0.9x`, `1.0x`, `1.25x`), Replay sentence, Prev/Next sentence, and keyboard shortcuts
- [ ] Polish empty states, error banners (invalid YouTube ID, unembeddable video, malformed transcript), and mobile layout

### Phase 5 — QA, Testing & Deployment `[Planned]`
- [ ] Complete integration/component tests for all 4 core transcription controls
- [ ] Cross-browser verification (Chrome, Edge, Firefox) with real YouTube videos
- [ ] Update `README.md` and `DOCUMENTATION.md` with final screenshots, usage guide, and deployment notes

---

## 10. Implementation Reference (Fill As Developed)

> **Instructions:** Fill in the exact implemented details below during each phase so any contributor (or future session) knows exactly how the codebase works without guessing.

### 10.1 Environment & Commands
- **Package Manager:** `[To Be Filled]`
- **Install:** `[To Be Filled]`
- **Dev Server:** `[To Be Filled]`
- **Build:** `[To Be Filled]`
- **Test:** `[To Be Filled]`

### 10.2 Implemented Modules & Responsibilities
| Module Path | Purpose | Key Exports | Phase Added |
| :--- | :--- | :--- | :--- |
| `[To Be Filled]` | | | |

### 10.3 Component Hierarchy & State Flow
`[To Be Filled during Phase 1–3]`

### 10.4 Known Limitations & Edge Cases
`[To Be Filled as discovered during development]`

---

## 11. Architecture Decision Log (ADR)

| ID | Date | Decision | Alternatives Considered | Rationale & Trade-offs |
| :--- | :--- | :--- | :--- | :--- |
| ADR-001 | 2026-12-10 | Client-side first architecture (proposed React + TS + Vite) | Full-stack app with backend transcription fetcher | Keeps v1 zero-backend and easy to host; user provides YouTube link + transcript file directly |
| ADR-002 | 2026-12-10 | `[Placeholder]` Confirm exact UI/state libraries & CSS approach | Tailwind vs. CSS Modules | `[To Be Filled in Phase 1]` |
| ADR-003 | 2026-12-10 | `[Placeholder]` Post-auto-stop Play button behavior (advance vs. replay) | Auto-advance on Play vs. explicit Next | `[To Be Filled in Phase 3]` |

---

## 12. Testing & Verification Checklist

> Record exact test commands, fixture coverage, and pass/fail results as features are built.

### Unit Tests (Planned)
- [ ] YouTube URL extraction (standard, shortlink, shorts, embed, invalid URLs)
- [ ] Timestamp parsing & formatting (`00:01:02.345` <-> `62345`)
- [ ] `.srt` parser (multi-line cues, Windows CRLF, malformed blocks)
- [ ] `.vtt` parser (rolling duplicate lines, `<c>` tags, inline `<00:00:00.000>` word cues)
- [ ] Sentence splitter (abbreviations, multi-cue merge, multi-sentence split, unpunctuated pause fallback)

### Manual / UI Verification (Planned)
- [ ] Video renders on left, segmented sentences with timestamps render on right
- [ ] Clicking a sentence jumps to its exact start timestamp and plays
- [ ] Editing sentence text and timestamps persists and updates seek/stop behavior
- [ ] Hiding single sentence and hiding all sentences works without breaking click-to-play
- [ ] Switching between "Stop at each sentence" and "Continuous" pauses accurately at sentence end

---

## 13. Development & Progress Log

> Append a short entry whenever a milestone or significant change is completed.

### 2026-12-10 — Project Initialization (Phase 0)
- **Completed:** Created `c:\Personal\shadowing`, established living documentation and detailed architecture/implementation plan in `DOCUMENTATION.md`, added `README.md` and `.gitignore`.
- **Next:** Confirm tech stack choices (Phase 1), scaffold the Vite + React + TypeScript application, and implement YouTube link parsing + IFrame embed.

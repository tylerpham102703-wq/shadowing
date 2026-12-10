# Shadowing — YouTube Sentence Shadowing App

A language-learning web app for practicing **shadowing** with YouTube videos and timestamped transcripts.

## Features

- **YouTube + Transcript Input:** Load any YouTube video URL alongside a timestamped transcription file (`.srt`, `.vtt`, `.txt`, `.json`) or pasted text, plus a built-in demo session.
- **Smart Sentence Segmentation:** Merges multi-cue sentences, splits multi-sentence cues with proportional timestamps, deduplicates rolling YouTube `.vtt` captions, and falls back to pause-gap splitting for unpunctuated transcripts.
- **Split-Pane Workspace:** Embedded YouTube video player on the left, interactive sentence list with timestamps on the right.
- **Practice Controls:**
  - **Click-to-Play:** Click any sentence to jump straight to that moment and play.
  - **Edit Mode:** Edit sentence text and start/end timestamps (`Now` button to snap to current video time), plus Split, Merge, Add, Delete, and Reset.
  - **Hide Sentences:** Hide individual sentences or toggle **Hide all text** (with per-row **Peek**) to practice listening without reading.
  - **Playback Mode:** Switch between **Stop at each sentence** and **Keep playing** (continuous), plus playback speed (`0.5x`–`1.5x`) and keyboard shortcuts (`Space`, `R`, `↑`/`↓`, `H`).
- **Persistence & Export:** Auto-saves sessions to `localStorage` and exports edited transcripts to `.srt`, `.vtt`, or `.json`.

## Quick Start

```powershell
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start local Vite dev server
- `npm run typecheck` — Run TypeScript type checking
- `npm test` — Run Vitest unit & component tests
- `npm run build` — Build production bundle into `dist/`

## Documentation

See [`DOCUMENTATION.md`](./DOCUMENTATION.md) for the full architecture, data models, living implementation reference, ADRs, and test log.

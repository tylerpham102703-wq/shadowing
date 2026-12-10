import {
  AlertTriangle,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { RefObject } from 'react';
import { YouTubePlayerState } from '../hooks/useYouTubePlayer';
import { formatDisplayTime } from '../lib/time';
import type { PlaybackMode, SentenceItem } from '../types/transcript';

const SPEED_OPTIONS = [0.5, 0.75, 0.9, 1, 1.15, 1.25, 1.5];

interface VideoPaneProps {
  containerRef: RefObject<HTMLDivElement | null>;
  isReady: boolean;
  playerState: YouTubePlayerState;
  currentTimeMs: number;
  durationMs: number;
  error: string | null;
  playbackRate: number;
  playbackMode: PlaybackMode;
  activeSentence: SentenceItem | null;
  hideAllText: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  onTogglePlayPause: () => void;
  onReplaySentence: () => void;
  onPrevSentence: () => void;
  onNextSentence: () => void;
  onPlaybackRateChange: (rate: number) => void;
}

export function VideoPane({
  containerRef,
  isReady,
  playerState,
  currentTimeMs,
  durationMs,
  error,
  playbackRate,
  playbackMode,
  activeSentence,
  hideAllText,
  canGoPrev,
  canGoNext,
  onTogglePlayPause,
  onReplaySentence,
  onPrevSentence,
  onNextSentence,
  onPlaybackRateChange,
}: VideoPaneProps) {
  const isPlaying = playerState === YouTubePlayerState.PLAYING;
  const activeHidden = activeSentence ? activeSentence.hidden || hideAllText : false;

  return (
    <section
      aria-label="YouTube video player"
      className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black ring-1 ring-slate-800">
        <div ref={containerRef} className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />

        {!isReady && !error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70 text-sm text-slate-300">
            Loading YouTube player…
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400" />
            <p className="text-sm font-medium text-amber-200">{error}</p>
          </div>
        )}
      </div>

      {/* Transport & Shadowing Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevSentence}
            disabled={!canGoPrev}
            title="Previous sentence (Up / Left)"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SkipBack className="h-3.5 w-3.5" />
            Prev
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            disabled={!isReady}
            title="Play / Pause (Space)"
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={onReplaySentence}
            disabled={!activeSentence}
            title="Replay active sentence (R)"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay
          </button>

          <button
            type="button"
            onClick={onNextSentence}
            disabled={!canGoNext}
            title="Next sentence (Down / Right)"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-slate-400">
            {formatDisplayTime(currentTimeMs)}
            {durationMs > 0 ? ` / ${formatDisplayTime(durationMs)}` : ''}
          </span>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Gauge className="h-3.5 w-3.5 text-slate-400" />
            <span className="sr-only">Playback speed</span>
            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
              className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {SPEED_OPTIONS.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Active Sentence Preview Banner */}
      <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wide text-slate-400">
          <span>
            {activeSentence
              ? `Active Sentence #${activeSentence.index + 1}`
              : 'No Active Sentence'}
          </span>
          <span
            className={
              playbackMode === 'stop-per-sentence'
                ? 'font-semibold text-amber-300'
                : 'text-emerald-300'
            }
          >
            {playbackMode === 'stop-per-sentence'
              ? 'Stop after each sentence'
              : 'Continuous play'}
          </span>
        </div>

        {activeSentence ? (
          <p className="text-sm leading-relaxed text-slate-100">
            {activeHidden ? (
              <span className="italic text-slate-500">
                Sentence hidden for shadowing practice
              </span>
            ) : (
              activeSentence.text
            )}
          </p>
        ) : (
          <p className="text-xs text-slate-500">
            Click any sentence on the right or press Play to start shadowing.
          </p>
        )}
      </div>
    </section>
  );
}

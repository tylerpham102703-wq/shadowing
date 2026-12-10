import {
  Eye,
  EyeOff,
  ListVideo,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { PlaybackMode } from '../types/transcript';

interface TranscriptControlsProps {
  playbackMode: PlaybackMode;
  hideAllText: boolean;
  autoScroll: boolean;
  searchQuery: string;
  totalCount: number;
  hiddenCount: number;
  hasEdits: boolean;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  onToggleHideAll: () => void;
  onShowAllSentences: () => void;
  onToggleAutoScroll: () => void;
  onSearchChange: (query: string) => void;
  onAddSentence: () => void;
  onResetEdits: () => void;
}

export function TranscriptControls({
  playbackMode,
  hideAllText,
  autoScroll,
  searchQuery,
  totalCount,
  hiddenCount,
  hasEdits,
  onPlaybackModeChange,
  onToggleHideAll,
  onShowAllSentences,
  onToggleAutoScroll,
  onSearchChange,
  onAddSentence,
  onResetEdits,
}: TranscriptControlsProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-800 bg-slate-900/90 p-3.5">
      {/* Top Row: Stop-at-each-sentence vs Continuous Mode + Global Hide */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Sentence playback mode"
          className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5"
        >
          <button
            type="button"
            onClick={() => onPlaybackModeChange('stop-per-sentence')}
            aria-pressed={playbackMode === 'stop-per-sentence'}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              playbackMode === 'stop-per-sentence'
                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PauseCircle className="h-3.5 w-3.5" />
            Stop at each sentence
          </button>
          <button
            type="button"
            onClick={() => onPlaybackModeChange('continuous')}
            aria-pressed={playbackMode === 'continuous'}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              playbackMode === 'continuous'
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PlayCircle className="h-3.5 w-3.5" />
            Keep playing
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleHideAll}
            aria-pressed={hideAllText}
            title="Hide or reveal all sentence text (H)"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              hideAllText
                ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {hideAllText ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                Reveal all text
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide all text
              </>
            )}
          </button>

          {!hideAllText && hiddenCount > 0 && (
            <button
              type="button"
              onClick={onShowAllSentences}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
            >
              Unhide {hiddenCount}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAutoScroll}
            aria-pressed={autoScroll}
            title="Toggle auto-scrolling to active sentence"
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              autoScroll
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                : 'border-slate-700 bg-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ListVideo className="h-3.5 w-3.5" />
            Auto-scroll
          </button>
        </div>
      </div>

      {/* Bottom Row: Search, Add sentence, Reset edits, Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter sentences..."
            aria-label="Filter sentences"
            className="w-full rounded-md border border-slate-700/80 bg-slate-950/70 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {totalCount} {totalCount === 1 ? 'sentence' : 'sentences'}
          </span>

          <button
            type="button"
            onClick={onAddSentence}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>

          {hasEdits && (
            <button
              type="button"
              onClick={onResetEdits}
              title="Revert transcript to original segmented sentences"
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3 w-3" />
              Reset edits
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

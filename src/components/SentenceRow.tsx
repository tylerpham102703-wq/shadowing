import {
  Check,
  Clock,
  Combine,
  Eye,
  EyeOff,
  Pencil,
  Play,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatDisplayTime,
  formatEditableTimestamp,
  parseTimestamp,
} from '../lib/time';
import type { SentenceItem } from '../types/transcript';

interface SentenceRowProps {
  sentence: SentenceItem;
  isActive: boolean;
  isStoppedHere: boolean;
  hideAllText: boolean;
  canMergeNext: boolean;
  currentVideoTimeMs: number;
  rowRef?: (el: HTMLDivElement | null) => void;
  onPlay: (sentence: SentenceItem) => void;
  onToggleHidden: (id: string) => void;
  onSaveEdit: (
    id: string,
    updates: { text: string; startMs: number; endMs: number }
  ) => void;
  onSplit: (id: string) => void;
  onMergeNext: (id: string) => void;
  onDelete: (id: string) => void;
}

export function SentenceRow({
  sentence,
  isActive,
  isStoppedHere,
  hideAllText,
  canMergeNext,
  currentVideoTimeMs,
  rowRef,
  onPlay,
  onToggleHidden,
  onSaveEdit,
  onSplit,
  onMergeNext,
  onDelete,
}: SentenceRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(sentence.text);
  const [draftStart, setDraftStart] = useState(formatEditableTimestamp(sentence.startMs));
  const [draftEnd, setDraftEnd] = useState(formatEditableTimestamp(sentence.endMs));
  const [editError, setEditError] = useState<string | null>(null);
  const [isPeeking, setIsPeeking] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setDraftText(sentence.text);
      setDraftStart(formatEditableTimestamp(sentence.startMs));
      setDraftEnd(formatEditableTimestamp(sentence.endMs));
    }
  }, [sentence.text, sentence.startMs, sentence.endMs, isEditing]);

  const isHidden = (sentence.hidden || hideAllText) && !isPeeking;

  const startEdit = () => {
    setDraftText(sentence.text);
    setDraftStart(formatEditableTimestamp(sentence.startMs));
    setDraftEnd(formatEditableTimestamp(sentence.endMs));
    setEditError(null);
    setIsEditing(true);
  };

  const handleSave = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setEditError('Sentence text cannot be empty.');
      return;
    }

    const startMs = parseTimestamp(draftStart);
    const endMs = parseTimestamp(draftEnd);
    if (startMs === null || endMs === null) {
      setEditError('Use valid timestamps like 01:23.450 or 00:01:23.450.');
      return;
    }
    if (endMs <= startMs) {
      setEditError('End timestamp must be greater than start timestamp.');
      return;
    }

    onSaveEdit(sentence.id, { text: trimmed, startMs, endMs });
    setEditError(null);
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div
        ref={rowRef}
        className="rounded-lg border border-indigo-500/60 bg-slate-900 p-3 shadow-md"
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-indigo-300">
            Editing Sentence #{sentence.index + 1}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSplit(sentence.id)}
              title="Split into two sentences"
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              <Scissors className="h-3 w-3" />
              Split
            </button>
            {canMergeNext && (
              <button
                type="button"
                onClick={() => {
                  onMergeNext(sentence.id);
                  setIsEditing(false);
                }}
                title="Merge with next sentence"
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                <Combine className="h-3 w-3" />
                Merge next
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(sentence.id)}
              title="Delete sentence"
              className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" />
              Delete
            </button>
          </div>
        </div>

        <textarea
          aria-label="Sentence text"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          rows={2}
          className="mb-2.5 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
        />

        <div className="mb-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-slate-400" htmlFor={`start-${sentence.id}`}>
              Start
            </label>
            <input
              id={`start-${sentence.id}`}
              aria-label="Start timestamp"
              type="text"
              value={draftStart}
              onChange={(e) => setDraftStart(e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setDraftStart(formatEditableTimestamp(currentVideoTimeMs))}
              title="Set start to current video time"
              className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
            >
              <Clock className="h-3 w-3" />
              Now
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-xs text-slate-400" htmlFor={`end-${sentence.id}`}>
              End
            </label>
            <input
              id={`end-${sentence.id}`}
              aria-label="End timestamp"
              type="text"
              value={draftEnd}
              onChange={(e) => setDraftEnd(e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setDraftEnd(formatEditableTimestamp(currentVideoTimeMs))}
              title="Set end to current video time"
              className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
            >
              <Clock className="h-3 w-3" />
              Now
            </button>
          </div>
        </div>

        {editError && (
          <p className="mb-2 text-xs text-rose-400" role="alert">
            {editError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setIsEditing(false);
              setEditError(null);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Check className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rowRef}
      data-active={isActive ? 'true' : 'false'}
      className={`group rounded-lg border transition ${
        isActive
          ? isStoppedHere
            ? 'border-amber-400/70 bg-amber-500/10 ring-1 ring-amber-400/30'
            : 'border-indigo-400/70 bg-indigo-500/15 ring-1 ring-indigo-400/30'
          : 'border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-800/60'
      }`}
    >
      <div className="flex items-start gap-2.5 p-3">
        <button
          type="button"
          onClick={() => onPlay(sentence)}
          className="flex flex-1 flex-col items-start gap-1.5 text-left focus:outline-none"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              <Play className="h-2.5 w-2.5 text-indigo-400" />
              {formatDisplayTime(sentence.startMs)} – {formatDisplayTime(sentence.endMs)}
            </span>
            <span className="text-[11px] text-slate-500">#{sentence.index + 1}</span>
            {sentence.isEdited && (
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                Edited
              </span>
            )}
            {isActive && isStoppedHere && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                Paused at end
              </span>
            )}
          </div>

          {isHidden ? (
            <p className="select-none rounded bg-slate-950/60 px-2.5 py-1.5 text-xs italic text-slate-500">
              Sentence hidden — click to listen, or use Show / Peek to reveal
            </p>
          ) : (
            <p className="text-sm leading-relaxed text-slate-100">{sentence.text}</p>
          )}
        </button>

        {/* Row Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {hideAllText && !sentence.hidden && (
            <button
              type="button"
              onClick={() => setIsPeeking((prev) => !prev)}
              title={isPeeking ? 'Hide peek' : 'Peek at this sentence'}
              className="rounded border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
            >
              {isPeeking ? 'Mask' : 'Peek'}
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleHidden(sentence.id)}
            aria-label={sentence.hidden ? 'Show sentence' : 'Hide sentence'}
            title={sentence.hidden ? 'Show sentence' : 'Hide sentence'}
            className={`rounded border p-1.5 transition ${
              sentence.hidden
                ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                : 'border-slate-700/80 bg-slate-800/80 text-slate-400 hover:text-slate-100'
            }`}
          >
            {sentence.hidden ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={startEdit}
            aria-label="Edit sentence"
            title="Edit sentence & timestamps"
            className="rounded border border-slate-700/80 bg-slate-800/80 p-1.5 text-slate-400 transition hover:bg-slate-700 hover:text-slate-100"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

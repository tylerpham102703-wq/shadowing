import { useEffect, useMemo, useRef, useState } from 'react';
import { SentenceRow } from './SentenceRow';
import { TranscriptControls } from './TranscriptControls';
import type { PlaybackMode, SentenceItem } from '../types/transcript';

interface TranscriptPaneProps {
  sentences: SentenceItem[];
  activeSentenceId: string | null;
  stoppedAtSentenceId: string | null;
  playbackMode: PlaybackMode;
  hideAllText: boolean;
  autoScroll: boolean;
  currentVideoTimeMs: number;
  hasEdits: boolean;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  onToggleHideAll: () => void;
  onShowAllSentences: () => void;
  onToggleAutoScroll: () => void;
  onPlaySentence: (sentence: SentenceItem) => void;
  onToggleSentenceHidden: (id: string) => void;
  onSaveSentenceEdit: (
    id: string,
    updates: { text: string; startMs: number; endMs: number }
  ) => void;
  onSplitSentence: (id: string) => void;
  onMergeSentenceNext: (id: string) => void;
  onDeleteSentence: (id: string) => void;
  onAddSentence: () => void;
  onResetEdits: () => void;
}

export function TranscriptPane({
  sentences,
  activeSentenceId,
  stoppedAtSentenceId,
  playbackMode,
  hideAllText,
  autoScroll,
  currentVideoTimeMs,
  hasEdits,
  onPlaybackModeChange,
  onToggleHideAll,
  onShowAllSentences,
  onToggleAutoScroll,
  onPlaySentence,
  onToggleSentenceHidden,
  onSaveSentenceEdit,
  onSplitSentence,
  onMergeSentenceNext,
  onDeleteSentence,
  onAddSentence,
  onResetEdits,
}: TranscriptPaneProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const hiddenCount = useMemo(
    () => sentences.filter((s) => s.hidden).length,
    [sentences]
  );

  const filteredSentences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sentences;
    return sentences.filter((s) => s.text.toLowerCase().includes(q));
  }, [searchQuery, sentences]);

  useEffect(() => {
    if (!autoScroll || !activeSentenceId) return;
    const node = rowRefs.current.get(activeSentenceId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeSentenceId, autoScroll]);

  return (
    <section
      aria-label="Sentence transcription"
      className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 shadow-lg"
    >
      <TranscriptControls
        playbackMode={playbackMode}
        hideAllText={hideAllText}
        autoScroll={autoScroll}
        searchQuery={searchQuery}
        totalCount={sentences.length}
        hiddenCount={hiddenCount}
        hasEdits={hasEdits}
        onPlaybackModeChange={onPlaybackModeChange}
        onToggleHideAll={onToggleHideAll}
        onShowAllSentences={onShowAllSentences}
        onToggleAutoScroll={onToggleAutoScroll}
        onSearchChange={setSearchQuery}
        onAddSentence={onAddSentence}
        onResetEdits={onResetEdits}
      />

      <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
        {filteredSentences.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 text-center text-sm text-slate-400">
            {sentences.length === 0
              ? 'No sentences loaded yet. Import a YouTube video and transcript above.'
              : 'No sentences match your search filter.'}
          </div>
        ) : (
          filteredSentences.map((sentence, idx) => (
            <SentenceRow
              key={sentence.id}
              sentence={sentence}
              isActive={sentence.id === activeSentenceId}
              isStoppedHere={sentence.id === stoppedAtSentenceId}
              hideAllText={hideAllText}
              canMergeNext={idx < filteredSentences.length - 1 && !searchQuery.trim()}
              currentVideoTimeMs={currentVideoTimeMs}
              rowRef={(el) => {
                if (el) rowRefs.current.set(sentence.id, el);
                else rowRefs.current.delete(sentence.id);
              }}
              onPlay={onPlaySentence}
              onToggleHidden={onToggleSentenceHidden}
              onSaveEdit={onSaveSentenceEdit}
              onSplit={onSplitSentence}
              onMergeNext={onMergeSentenceNext}
              onDelete={onDeleteSentence}
            />
          ))
        )}
      </div>
    </section>
  );
}

import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { TranscriptPane } from '../src/components/TranscriptPane';
import type { PlaybackMode, SentenceItem } from '../src/types/transcript';

const INITIAL_SENTENCES: SentenceItem[] = [
  {
    id: 'sent-1',
    index: 0,
    text: 'Welcome back to the channel.',
    startMs: 1000,
    endMs: 3500,
    hidden: false,
    isEdited: false,
  },
  {
    id: 'sent-2',
    index: 1,
    text: 'Let us practice shadowing today.',
    startMs: 4000,
    endMs: 7000,
    hidden: false,
    isEdited: false,
  },
];

function Harness({
  onPlaySentence,
}: {
  onPlaySentence: (s: SentenceItem) => void;
}) {
  const [sentences, setSentences] = useState(INITIAL_SENTENCES);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('stop-per-sentence');
  const [hideAllText, setHideAllText] = useState(false);

  return (
    <TranscriptPane
      sentences={sentences}
      activeSentenceId="sent-1"
      stoppedAtSentenceId={null}
      playbackMode={playbackMode}
      hideAllText={hideAllText}
      autoScroll={true}
      currentVideoTimeMs={2200}
      hasEdits={false}
      onPlaybackModeChange={setPlaybackMode}
      onToggleHideAll={() => setHideAllText((v) => !v)}
      onShowAllSentences={() =>
        setSentences((prev) => prev.map((s) => ({ ...s, hidden: false })))
      }
      onToggleAutoScroll={() => {}}
      onPlaySentence={onPlaySentence}
      onToggleSentenceHidden={(id) =>
        setSentences((prev) =>
          prev.map((s) => (s.id === id ? { ...s, hidden: !s.hidden } : s))
        )
      }
      onSaveSentenceEdit={(id, updates) =>
        setSentences((prev) =>
          prev.map((s) =>
            s.id === id ? { ...s, ...updates, isEdited: true } : s
          )
        )
      }
      onSplitSentence={() => {}}
      onMergeSentenceNext={() => {}}
      onDeleteSentence={() => {}}
      onAddSentence={() => {}}
      onResetEdits={() => {}}
    />
  );
}

describe('TranscriptPane core controls', () => {
  it('calls onPlaySentence when a sentence is clicked', () => {
    const onPlay = vi.fn();
    render(<Harness onPlaySentence={onPlay} />);

    fireEvent.click(screen.getByText('Let us practice shadowing today.'));
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPlay.mock.calls[0][0].id).toBe('sent-2');
  });

  it('edits sentence text and timestamps with validation', () => {
    render(<Harness onPlaySentence={vi.fn()} />);

    const editButtons = screen.getAllByRole('button', { name: 'Edit sentence' });
    fireEvent.click(editButtons[0]);

    const textArea = screen.getByLabelText('Sentence text');
    const startInput = screen.getByLabelText('Start timestamp');
    const endInput = screen.getByLabelText('End timestamp');

    fireEvent.change(textArea, { target: { value: 'Updated opening line.' } });
    fireEvent.change(startInput, { target: { value: '00:05.000' } });
    fireEvent.change(endInput, { target: { value: '00:02.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'End timestamp must be greater than start timestamp.'
    );

    fireEvent.change(endInput, { target: { value: '00:08.500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Updated opening line.')).toBeInTheDocument();
  });

  it('supports hiding individual sentences and hiding all text', () => {
    render(<Harness onPlaySentence={vi.fn()} />);

    const hideButtons = screen.getAllByRole('button', { name: 'Hide sentence' });
    fireEvent.click(hideButtons[0]);
    expect(screen.queryByText('Welcome back to the channel.')).not.toBeInTheDocument();
    expect(screen.getByText('Let us practice shadowing today.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide all text' }));
    expect(screen.queryByText('Let us practice shadowing today.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reveal all text' }));
    expect(screen.getByText('Let us practice shadowing today.')).toBeInTheDocument();
  });

  it('switches between Stop at each sentence and Keep playing', () => {
    render(<Harness onPlaySentence={vi.fn()} />);

    const stopBtn = screen.getByRole('button', { name: 'Stop at each sentence' });
    const keepPlayingBtn = screen.getByRole('button', { name: 'Keep playing' });

    expect(stopBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(keepPlayingBtn);
    expect(keepPlayingBtn).toHaveAttribute('aria-pressed', 'true');
    expect(stopBtn).toHaveAttribute('aria-pressed', 'false');
  });
});

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlaybackSync } from '../src/hooks/usePlaybackSync';
import { YouTubePlayerState } from '../src/hooks/useYouTubePlayer';
import type { PlaybackMode, SentenceItem } from '../src/types/transcript';

const SENTENCES: SentenceItem[] = [
  {
    id: 's1',
    index: 0,
    text: 'First sentence.',
    startMs: 1000,
    endMs: 3000,
    hidden: false,
    isEdited: false,
  },
  {
    id: 's2',
    index: 1,
    text: 'Second sentence.',
    startMs: 3200,
    endMs: 6000,
    hidden: false,
    isEdited: false,
  },
];

describe('usePlaybackSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('seeks and plays when playSentence is called', () => {
    const seekToMs = vi.fn();
    const play = vi.fn();
    const pause = vi.fn();

    const { result } = renderHook(() =>
      usePlaybackSync({
        sentences: SENTENCES,
        playbackMode: 'stop-per-sentence',
        playerState: YouTubePlayerState.PAUSED,
        getCurrentTimeMs: () => 0,
        seekToMs,
        play,
        pause,
      })
    );

    act(() => {
      result.current.playSentence(SENTENCES[1]);
    });

    expect(result.current.activeSentenceId).toBe('s2');
    expect(seekToMs).toHaveBeenCalledWith(3200, true);
  });

  it('auto-pauses at sentence end in stop-per-sentence mode and advances on Play', () => {
    let mockNowMs = 1500;
    const seekToMs = vi.fn();
    const play = vi.fn();
    const pause = vi.fn();

    const { result, rerender } = renderHook(
      ({
        playerState,
        playbackMode,
      }: {
        playerState: YouTubePlayerState;
        playbackMode: PlaybackMode;
      }) =>
        usePlaybackSync({
          sentences: SENTENCES,
          playbackMode,
          playerState,
          getCurrentTimeMs: () => mockNowMs,
          seekToMs,
          play,
          pause,
        }),
      {
        initialProps: {
          playerState: YouTubePlayerState.PLAYING,
          playbackMode: 'stop-per-sentence' as PlaybackMode,
        },
      }
    );

    // Advance beyond s1.endMs (3000ms)
    mockNowMs = 2970;
    act(() => {
      vi.advanceTimersByTime(60);
    });

    expect(pause).toHaveBeenCalledTimes(1);
    expect(result.current.stoppedAtSentenceId).toBe('s1');

    // Simulate player transitioning to PAUSED, then user presses Play to advance to s2
    rerender({
      playerState: YouTubePlayerState.PAUSED,
      playbackMode: 'stop-per-sentence',
    });

    act(() => {
      result.current.togglePlayPause();
    });

    expect(seekToMs).toHaveBeenCalledWith(3200, true);
    expect(result.current.activeSentenceId).toBe('s2');
  });

  it('keeps playing without pausing and tracks active sentence in continuous mode', () => {
    let mockNowMs = 1500;
    const pause = vi.fn();

    const { result } = renderHook(() =>
      usePlaybackSync({
        sentences: SENTENCES,
        playbackMode: 'continuous',
        playerState: YouTubePlayerState.PLAYING,
        getCurrentTimeMs: () => mockNowMs,
        seekToMs: vi.fn(),
        play: vi.fn(),
        pause,
      })
    );

    mockNowMs = 4200;
    act(() => {
      vi.advanceTimersByTime(60);
    });

    expect(pause).not.toHaveBeenCalled();
    expect(result.current.activeSentenceId).toBe('s2');
  });
});

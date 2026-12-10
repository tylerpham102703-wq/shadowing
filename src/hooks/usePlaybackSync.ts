import { useCallback, useEffect, useRef, useState } from 'react';
import { YouTubePlayerState } from './useYouTubePlayer';
import { findSentenceAtTime, hasReachedSentenceEnd } from '../lib/playback';
import type { PlaybackMode, SentenceItem } from '../types/transcript';

interface UsePlaybackSyncOptions {
  sentences: SentenceItem[];
  playbackMode: PlaybackMode;
  playerState: YouTubePlayerState;
  getCurrentTimeMs: () => number;
  seekToMs: (ms: number, autoPlay?: boolean) => void;
  play: () => void;
  pause: () => void;
}

export function usePlaybackSync({
  sentences,
  playbackMode,
  playerState,
  getCurrentTimeMs,
  seekToMs,
  play,
  pause,
}: UsePlaybackSyncOptions) {
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [activeSentenceId, setActiveSentenceId] = useState<string | null>(
    sentences[0]?.id ?? null
  );
  const [stoppedAtSentenceId, setStoppedAtSentenceId] = useState<string | null>(null);

  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;

  const playbackModeRef = useRef(playbackMode);
  playbackModeRef.current = playbackMode;

  const activeSentenceIdRef = useRef(activeSentenceId);
  activeSentenceIdRef.current = activeSentenceId;

  const stoppedAtSentenceIdRef = useRef(stoppedAtSentenceId);
  stoppedAtSentenceIdRef.current = stoppedAtSentenceId;

  // Guard briefly after an explicit seek so stale player time doesn't revert active sentence.
  const ignoreSeekUntilRef = useRef<number>(0);

  // Reset active sentence when transcript list changes completely (e.g. new project)
  useEffect(() => {
    if (sentences.length === 0) {
      setActiveSentenceId(null);
      setStoppedAtSentenceId(null);
      return;
    }
    if (!sentences.some((s) => s.id === activeSentenceIdRef.current)) {
      setActiveSentenceId(sentences[0].id);
      setStoppedAtSentenceId(null);
    }
  }, [sentences]);

  const playSentence = useCallback(
    (sentence: SentenceItem) => {
      ignoreSeekUntilRef.current = Date.now() + 350;
      setStoppedAtSentenceId(null);
      stoppedAtSentenceIdRef.current = null;
      setActiveSentenceId(sentence.id);
      activeSentenceIdRef.current = sentence.id;
      setCurrentTimeMs(sentence.startMs);
      seekToMs(sentence.startMs, true);
    },
    [seekToMs]
  );

  const togglePlayPause = useCallback(() => {
    if (playerState === YouTubePlayerState.PLAYING) {
      pause();
      return;
    }

    const list = sentencesRef.current;
    // If paused because of stop-per-sentence, advance to the next sentence cleanly.
    if (
      playbackModeRef.current === 'stop-per-sentence' &&
      stoppedAtSentenceIdRef.current
    ) {
      const idx = list.findIndex((s) => s.id === stoppedAtSentenceIdRef.current);
      const next = idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
      if (next) {
        playSentence(next);
        return;
      }
      // At the end of the last sentence, replay it if clicked again
      const current = idx >= 0 ? list[idx] : list[0];
      if (current) {
        playSentence(current);
        return;
      }
    }

    setStoppedAtSentenceId(null);
    stoppedAtSentenceIdRef.current = null;
    play();
  }, [pause, play, playSentence, playerState]);

  const replayActiveSentence = useCallback(() => {
    const list = sentencesRef.current;
    const target =
      list.find((s) => s.id === activeSentenceIdRef.current) ?? list[0];
    if (target) {
      playSentence(target);
    }
  }, [playSentence]);

  const goToAdjacentSentence = useCallback(
    (delta: -1 | 1) => {
      const list = sentencesRef.current;
      if (list.length === 0) return;

      const currentIdx = list.findIndex((s) => s.id === activeSentenceIdRef.current);
      const baseIdx = currentIdx === -1 ? 0 : currentIdx;
      const nextIdx = Math.max(0, Math.min(list.length - 1, baseIdx + delta));
      playSentence(list[nextIdx]);
    },
    [playSentence]
  );

  useEffect(() => {
    if (playerState !== YouTubePlayerState.PLAYING) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const nowMs = getCurrentTimeMs();
      setCurrentTimeMs(nowMs);

      if (Date.now() < ignoreSeekUntilRef.current) {
        return;
      }

      const list = sentencesRef.current;
      if (list.length === 0) return;

      const mode = playbackModeRef.current;
      const target = list.find((s) => s.id === activeSentenceIdRef.current) ?? null;

      if (mode === 'stop-per-sentence' && target) {
        // Detect if user manually scrubbed far away from the targeted sentence
        const scrubbedOutside =
          nowMs < target.startMs - 300 || nowMs > target.endMs + 400;

        if (!scrubbedOutside) {
          if (
            stoppedAtSentenceIdRef.current !== target.id &&
            hasReachedSentenceEnd(nowMs, target)
          ) {
            stoppedAtSentenceIdRef.current = target.id;
            setStoppedAtSentenceId(target.id);
            pause();
          }
          return;
        }
      }

      const matched = findSentenceAtTime(list, nowMs);
      if (matched && matched.id !== activeSentenceIdRef.current) {
        activeSentenceIdRef.current = matched.id;
        setActiveSentenceId(matched.id);
        setStoppedAtSentenceId(null);
        stoppedAtSentenceIdRef.current = null;
      }
    }, 50);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [getCurrentTimeMs, pause, playerState]);

  const activeSentence =
    sentences.find((s) => s.id === activeSentenceId) ?? null;

  return {
    currentTimeMs,
    activeSentenceId,
    activeSentence,
    stoppedAtSentenceId,
    playSentence,
    togglePlayPause,
    replayActiveSentence,
    goToAdjacentSentence,
  };
}

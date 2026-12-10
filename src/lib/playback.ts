import type { SentenceItem } from '../types/transcript';

export const STOP_TOLERANCE_MS = 45;

/**
 * Finds the sentence corresponding to a given playback timestamp in milliseconds.
 * Prefers an exact `[startMs, endMs)` match; if playback is in a short gap between
 * sentences, returns the most recent sentence that has already started (within 1500ms),
 * or null if before the first sentence.
 */
export function findSentenceAtTime(
  sentences: SentenceItem[],
  timeMs: number
): SentenceItem | null {
  if (sentences.length === 0) return null;

  for (const sentence of sentences) {
    if (timeMs >= sentence.startMs && timeMs < sentence.endMs) {
      return sentence;
    }
  }

  let latestStarted: SentenceItem | null = null;
  for (const sentence of sentences) {
    if (sentence.startMs <= timeMs) {
      latestStarted = sentence;
    } else {
      break;
    }
  }

  if (latestStarted && timeMs - latestStarted.endMs <= 1500) {
    return latestStarted;
  }

  return null;
}

/**
 * Determines whether playback has reached or passed the target sentence end boundary.
 */
export function hasReachedSentenceEnd(
  nowMs: number,
  sentence: SentenceItem,
  toleranceMs = STOP_TOLERANCE_MS
): boolean {
  return nowMs >= Math.max(sentence.startMs + 80, sentence.endMs - toleranceMs);
}

import { describe, expect, it } from 'vitest';
import { findSentenceAtTime, hasReachedSentenceEnd } from '../src/lib/playback';
import {
  addSentenceAfter,
  deleteSentenceById,
  mergeWithNextSentence,
  splitSentenceAtMidpoint,
  updateSentence,
} from '../src/lib/sentenceMutations';
import type { SentenceItem } from '../src/types/transcript';

const SAMPLE: SentenceItem[] = [
  {
    id: 's1',
    index: 0,
    text: 'First sentence here.',
    startMs: 1000,
    endMs: 3000,
    hidden: false,
    isEdited: false,
  },
  {
    id: 's2',
    index: 1,
    text: 'Second sentence follows.',
    startMs: 3500,
    endMs: 6000,
    hidden: false,
    isEdited: false,
  },
];

describe('playback helpers', () => {
  it('matches active sentence by timestamp and tolerance', () => {
    expect(findSentenceAtTime(SAMPLE, 500)).toBeNull();
    expect(findSentenceAtTime(SAMPLE, 1500)?.id).toBe('s1');
    expect(findSentenceAtTime(SAMPLE, 3200)?.id).toBe('s1'); // short gap
    expect(findSentenceAtTime(SAMPLE, 4000)?.id).toBe('s2');
  });

  it('triggers auto-stop right before sentence endMs', () => {
    expect(hasReachedSentenceEnd(2500, SAMPLE[0])).toBe(false);
    expect(hasReachedSentenceEnd(2960, SAMPLE[0])).toBe(true);
    expect(hasReachedSentenceEnd(3010, SAMPLE[0])).toBe(true);
  });
});

describe('sentence mutations', () => {
  it('updates text and timestamps and re-sorts chronologically', () => {
    const updated = updateSentence(SAMPLE, 's2', {
      text: 'Moved earlier.',
      startMs: 200,
      endMs: 900,
    });
    expect(updated[0].id).toBe('s2');
    expect(updated[0].index).toBe(0);
    expect(updated[0].isEdited).toBe(true);
  });

  it('splits, merges, adds, and deletes sentences cleanly', () => {
    const split = splitSentenceAtMidpoint(SAMPLE, 's1');
    expect(split).toHaveLength(3);
    expect(split[0].endMs).toBe(split[1].startMs);

    const merged = mergeWithNextSentence(SAMPLE, 's1');
    expect(merged).toHaveLength(1);
    expect(merged[0].text).toBe('First sentence here. Second sentence follows.');
    expect(merged[0].endMs).toBe(6000);

    const added = addSentenceAfter(SAMPLE, 7000);
    expect(added.sentences).toHaveLength(3);

    const deleted = deleteSentenceById(SAMPLE, 's1');
    expect(deleted).toHaveLength(1);
    expect(deleted[0].index).toBe(0);
  });
});

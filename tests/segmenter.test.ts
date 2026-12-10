import { describe, expect, it } from 'vitest';
import { exportToJson, exportToSrt, exportToVtt } from '../src/lib/exporters';
import { segmentCuesIntoSentences } from '../src/lib/segmenter';
import type { RawCue } from '../src/types/transcript';

describe('segmentCuesIntoSentences', () => {
  it('merges multi-cue sentences and splits multi-sentence cues with proportional timestamps', () => {
    const cues: RawCue[] = [
      { id: '1', startMs: 1000, endMs: 3000, text: 'Welcome back to' },
      { id: '2', startMs: 3100, endMs: 7100, text: 'our channel. Today we learn!' },
    ];

    const sentences = segmentCuesIntoSentences(cues);
    expect(sentences).toHaveLength(2);
    expect(sentences[0].text).toBe('Welcome back to our channel.');
    expect(sentences[0].startMs).toBe(1000);
    expect(sentences[0].endMs).toBeLessThan(6000);

    expect(sentences[1].text).toBe('Today we learn!');
    expect(sentences[1].startMs).toBeGreaterThanOrEqual(sentences[0].endMs);
    expect(sentences[1].endMs).toBe(7100);
  });

  it('respects abbreviations and decimals without false sentence splits', () => {
    const cues: RawCue[] = [
      {
        id: '1',
        startMs: 0,
        endMs: 5000,
        text: 'Dr. Smith spent $3.50 in the U.S. yesterday. That was quick!',
      },
    ];

    const sentences = segmentCuesIntoSentences(cues);
    expect(sentences).toHaveLength(2);
    expect(sentences[0].text).toBe('Dr. Smith spent $3.50 in the U.S. yesterday.');
    expect(sentences[1].text).toBe('That was quick!');
  });

  it('falls back to pause-gap splitting on unpunctuated auto-captions', () => {
    const cues: RawCue[] = [
      { id: '1', startMs: 0, endMs: 2000, text: 'hello everyone welcome back' },
      { id: '2', startMs: 2100, endMs: 3500, text: 'to the lesson' },
      { id: '3', startMs: 5000, endMs: 7000, text: 'now let us start' },
    ];

    const sentences = segmentCuesIntoSentences(cues, { pauseSplitThresholdMs: 800 });
    expect(sentences).toHaveLength(2);
    expect(sentences[0].text).toBe('hello everyone welcome back to the lesson');
    expect(sentences[1].text).toBe('now let us start');
  });

  it('strips non-speech markers like [Music] and deduplicates rolling overlaps', () => {
    const cues: RawCue[] = [
      { id: '1', startMs: 0, endMs: 1500, text: '[Music]' },
      { id: '2', startMs: 1600, endMs: 3600, text: 'Let us talk about' },
      { id: '3', startMs: 3650, endMs: 5500, text: 'talk about shadowing practice.' },
    ];

    const sentences = segmentCuesIntoSentences(cues);
    expect(sentences).toHaveLength(1);
    expect(sentences[0].text).toBe('Let us talk about shadowing practice.');
  });

  it('exports sentences cleanly to SRT, VTT, and JSON', () => {
    const sentences = segmentCuesIntoSentences([
      { id: '1', startMs: 1000, endMs: 3000, text: 'First sentence.' },
    ]);
    expect(exportToSrt(sentences)).toContain('00:00:01,000 --> 00:00:03,000');
    expect(exportToVtt(sentences)).toContain('WEBVTT');
    expect(JSON.parse(exportToJson(sentences))[0].text).toBe('First sentence.');
  });
});

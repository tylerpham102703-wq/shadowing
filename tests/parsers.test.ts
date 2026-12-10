import { describe, expect, it } from 'vitest';
import { detectTranscriptFormat, parseRawTranscript } from '../src/lib/parsers';

describe('transcript parsers', () => {
  it('parses SRT with multi-line cues and HTML tags', () => {
    const srt = `1
00:00:01,000 --> 00:00:03,500
<i>Hello</i> everyone,
welcome back.

2
00:00:04,000 --> 00:00:06,200
Let's begin!`;

    const result = parseRawTranscript(srt, 'lesson.srt');
    expect(result.format).toBe('srt');
    expect(result.cues).toHaveLength(2);
    expect(result.cues[0]).toMatchObject({
      startMs: 1000,
      endMs: 3500,
      text: 'Hello everyone, welcome back.',
    });
  });

  it('parses YouTube VTT with rolling captions and inline word timings', () => {
    const vtt = `WEBVTT
Kind: captions
Language: en

00:00:01.000 --> 00:00:03.000
Hello<00:00:01.400><c> world.</c>

00:00:03.050 --> 00:00:05.500
Hello world.
How<00:00:03.500><c> are</c><00:00:03.900><c> you?</c>`;

    const result = parseRawTranscript(vtt);
    expect(result.format).toBe('vtt');
    expect(result.cues).toHaveLength(2);
    expect(result.cues[0].words?.length).toBeGreaterThanOrEqual(2);
    expect(result.cues[1].text).toBe('How are you?');
  });

  it('parses timestamped TXT lines and infers end times', () => {
    const txt = `[00:01] First line here.
[00:05] Second line here.`;
    const result = parseRawTranscript(txt, 'notes.txt');
    expect(result.format).toBe('txt');
    expect(result.cues).toHaveLength(2);
    expect(result.cues[0]).toMatchObject({ startMs: 1000, endMs: 5000 });
    expect(result.cues[1].endMs).toBeGreaterThan(5000);
  });

  it('parses JSON segment transcripts', () => {
    const json = JSON.stringify({
      segments: [
        { start: 0.5, end: 2.5, text: 'First sentence.' },
        { start: 3.0, end: 5.0, text: 'Second sentence.' },
      ],
    });
    expect(detectTranscriptFormat(json)).toBe('json');
    const result = parseRawTranscript(json);
    expect(result.cues).toHaveLength(2);
    expect(result.cues[0].startMs).toBe(500);
    expect(result.cues[1].endMs).toBe(5000);
  });
});

import { describe, expect, it } from 'vitest';
import {
  formatDisplayTime,
  formatEditableTimestamp,
  formatSubtitleTimestamp,
  parseTimestamp,
} from '../src/lib/time';

describe('time utilities', () => {
  it('parses HH:MM:SS.mmm, MM:SS.mmm, SRT commas, and raw seconds', () => {
    expect(parseTimestamp('00:01:02.345')).toBe(62345);
    expect(parseTimestamp('00:01:02,345')).toBe(62345);
    expect(parseTimestamp('01:02.5')).toBe(62500);
    expect(parseTimestamp('02:30')).toBe(150000);
    expect(parseTimestamp('15.25')).toBe(15250);
  });

  it('rejects invalid timestamps', () => {
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp('01:75')).toBeNull();
    expect(parseTimestamp('-5')).toBeNull();
    expect(parseTimestamp('abc')).toBeNull();
  });

  it('formats display, editable, and subtitle timestamps', () => {
    expect(formatDisplayTime(62345)).toBe('01:02.3');
    expect(formatDisplayTime(3661900)).toBe('1:01:01.9');
    expect(formatEditableTimestamp(62345)).toBe('01:02.345');
    expect(formatSubtitleTimestamp(62345, ',')).toBe('00:01:02,345');
    expect(formatSubtitleTimestamp(62345, '.')).toBe('00:01:02.345');
  });
});

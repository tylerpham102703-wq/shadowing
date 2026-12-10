import { parseTimestamp } from '../time';
import type { RawCue } from '../../types/transcript';

function stripTags(text: string): string {
  return text
    .replace(/\{\\[^}]+\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses SubRip (.srt) subtitle content into raw timed cues.
 */
export function parseSrt(content: string): RawCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  const blocks = normalized.split(/\n{2,}/);
  const cues: RawCue[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const lines = blocks[i]
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0) continue;

    const timingLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingLineIndex === -1) continue;

    const timingLine = lines[timingLineIndex];
    const [rawStart, rawEndPart] = timingLine.split('-->');
    if (!rawStart || !rawEndPart) continue;

    const rawEnd = rawEndPart.trim().split(/\s+/)[0];
    const startMs = parseTimestamp(rawStart.trim());
    const endMs = parseTimestamp(rawEnd);
    if (startMs === null || endMs === null) continue;

    const textLines = lines.slice(timingLineIndex + 1);
    const text = stripTags(textLines.join(' '));
    if (!text) continue;

    cues.push({
      id: `srt-${cues.length + 1}`,
      startMs,
      endMs: Math.max(endMs, startMs + 200),
      text,
    });
  }

  return cues;
}

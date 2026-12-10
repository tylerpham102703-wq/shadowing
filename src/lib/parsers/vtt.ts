import { parseTimestamp } from '../time';
import type { RawCue, WordToken } from '../../types/transcript';

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripVttTags(text: string): string {
  return decodeHtmlEntities(text.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts word-level timing tokens from YouTube VTT inline tags like
 * `Hello<00:00:01.200><c> world</c><00:00:01.600><c> today</c>`.
 */
function extractInlineVttWords(
  rawText: string,
  cueStartMs: number,
  cueEndMs: number
): WordToken[] | undefined {
  const timestampTagRegex = /<(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})>/g;
  if (!timestampTagRegex.test(rawText)) {
    return undefined;
  }

  timestampTagRegex.lastIndex = 0;
  const pieces: { text: string; startMs: number }[] = [];
  let currentTimeMs = cueStartMs;
  let lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = timestampTagRegex.exec(rawText)) !== null) {
    const segment = stripVttTags(rawText.slice(lastIndex, match.index));
    if (segment) {
      pieces.push({ text: segment, startMs: currentTimeMs });
    }
    const parsedTime = parseTimestamp(match[1]);
    if (parsedTime !== null) {
      currentTimeMs = parsedTime;
    }
    lastIndex = timestampTagRegex.lastIndex;
  }

  const trailing = stripVttTags(rawText.slice(lastIndex));
  if (trailing) {
    pieces.push({ text: trailing, startMs: currentTimeMs });
  }

  if (pieces.length === 0) {
    return undefined;
  }

  const words: WordToken[] = [];
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i];
    const nextStart = i + 1 < pieces.length ? pieces[i + 1].startMs : cueEndMs;
    const pieceStart = Math.max(cueStartMs, piece.startMs);
    const pieceEnd = Math.max(pieceStart + 50, nextStart);
    const subWords = piece.text.split(/\s+/).filter(Boolean);
    const totalChars = subWords.reduce((acc, w) => acc + w.length, 0) || 1;
    let charOffset = 0;

    for (const word of subWords) {
      const wStart =
        pieceStart + Math.round((charOffset / totalChars) * (pieceEnd - pieceStart));
      charOffset += word.length;
      const wEnd =
        pieceStart + Math.round((charOffset / totalChars) * (pieceEnd - pieceStart));
      words.push({
        text: word,
        startMs: wStart,
        endMs: Math.max(wStart + 40, wEnd),
      });
    }
  }

  return words.length > 0 ? words : undefined;
}

/**
 * Parses WebVTT (.vtt) content, including YouTube auto-generated rolling cues and inline timestamps.
 */
export function parseVtt(content: string): RawCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  const blocks = normalized.split(/\n{2,}/);
  const cues: RawCue[] = [];
  let prevLines: string[] = [];

  for (const block of blocks) {
    const rawLines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (rawLines.length === 0) continue;
    const first = rawLines[0];
    if (
      first.startsWith('WEBVTT') ||
      first.startsWith('NOTE') ||
      first.startsWith('STYLE') ||
      first.startsWith('REGION')
    ) {
      continue;
    }

    const timingLineIndex = rawLines.findIndex((line) => line.includes('-->'));
    if (timingLineIndex === -1) continue;

    const timingLine = rawLines[timingLineIndex];
    const [rawStart, rawEndPart] = timingLine.split('-->');
    if (!rawStart || !rawEndPart) continue;

    const rawEnd = rawEndPart.trim().split(/\s+/)[0];
    const startMs = parseTimestamp(rawStart.trim());
    const endMs = parseTimestamp(rawEnd);
    if (startMs === null || endMs === null) continue;

    const contentLines = rawLines.slice(timingLineIndex + 1);
    if (contentLines.length === 0) continue;

    // Deduplicate YouTube rolling captions where the first line of the new cue
    // duplicates the trailing line(s) of the previous cue.
    const cleanContentLines = contentLines.map((line) => stripVttTags(line)).filter(Boolean);
    if (cleanContentLines.length === 0) continue;

    let sliceStart = 0;
    if (
      prevLines.length > 0 &&
      cleanContentLines.length > 1 &&
      cleanContentLines[0].toLowerCase() === prevLines[prevLines.length - 1].toLowerCase()
    ) {
      sliceStart = 1;
    }

    const effectiveRawLines = contentLines.slice(sliceStart);
    const effectiveCleanLines = cleanContentLines.slice(sliceStart);
    prevLines = cleanContentLines;

    const joinedClean = effectiveCleanLines.join(' ').trim();
    if (!joinedClean) continue;

    // Skip ultra-short duplicate rolling snapshots that match the previous cue's text.
    const prevCue = cues[cues.length - 1];
    if (
      prevCue &&
      prevCue.text.toLowerCase() === joinedClean.toLowerCase() &&
      startMs <= prevCue.endMs + 100
    ) {
      prevCue.endMs = Math.max(prevCue.endMs, endMs);
      continue;
    }

    const effectiveEndMs = Math.max(endMs, startMs + 120);
    const words = extractInlineVttWords(
      effectiveRawLines.join(' '),
      startMs,
      effectiveEndMs
    );

    cues.push({
      id: `vtt-${cues.length + 1}`,
      startMs,
      endMs: effectiveEndMs,
      text: joinedClean,
      words,
    });
  }

  return cues;
}

import { parseTimestamp } from '../time';
import type { RawCue } from '../../types/transcript';

const INLINE_RANGE_REGEX =
  /^[\[(]?(\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*(?:-|–|->|-->|to)\s*(\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)[\])]?\s*[:\-–]?\s*(.+)$/;

const INLINE_START_REGEX =
  /^[\[(]?(\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)[\])]?\s*[:\-–]?\s*(.+)$/;

const TIMESTAMP_ONLY_REGEX =
  /^[\[(]?(\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)[\])]?$/;

function estimateDurationMs(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1500, words * 420);
}

/**
 * Parses plain-text timestamped transcripts (`[00:12] Hello`, `0:12\nHello`, `00:12 - 00:15 Hello`).
 */
export function parseTimestampedText(content: string): RawCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  const lines = normalized.split('\n').map((l) => l.trim());
  const draftCues: { startMs: number; explicitEndMs: number | null; textParts: string[] }[] = [];

  for (const line of lines) {
    if (!line) continue;

    const rangeMatch = line.match(INLINE_RANGE_REGEX);
    if (rangeMatch) {
      const startMs = parseTimestamp(rangeMatch[1]);
      const endMs = parseTimestamp(rangeMatch[2]);
      const text = rangeMatch[3].trim();
      if (startMs !== null && text) {
        draftCues.push({
          startMs,
          explicitEndMs: endMs !== null && endMs > startMs ? endMs : null,
          textParts: [text],
        });
        continue;
      }
    }

    const startOnlyMatch = line.match(INLINE_START_REGEX);
    if (startOnlyMatch) {
      const startMs = parseTimestamp(startOnlyMatch[1]);
      const text = startOnlyMatch[2].trim();
      if (startMs !== null && text) {
        draftCues.push({
          startMs,
          explicitEndMs: null,
          textParts: [text],
        });
        continue;
      }
    }

    const timestampOnlyMatch = line.match(TIMESTAMP_ONLY_REGEX);
    if (timestampOnlyMatch) {
      const startMs = parseTimestamp(timestampOnlyMatch[1]);
      if (startMs !== null) {
        draftCues.push({
          startMs,
          explicitEndMs: null,
          textParts: [],
        });
        continue;
      }
    }

    // Continuation text line attached to the previous timestamp entry
    if (draftCues.length > 0) {
      draftCues[draftCues.length - 1].textParts.push(line);
    }
  }

  const nonEmpty = draftCues
    .map((entry) => ({
      ...entry,
      text: entry.textParts.join(' ').replace(/\s+/g, ' ').trim(),
    }))
    .filter((entry) => entry.text.length > 0);

  return nonEmpty.map((entry, idx) => {
    const next = nonEmpty[idx + 1];
    const inferredEnd = next
      ? Math.max(entry.startMs + 300, next.startMs)
      : entry.startMs + estimateDurationMs(entry.text);

    return {
      id: `txt-${idx + 1}`,
      startMs: entry.startMs,
      endMs: entry.explicitEndMs ?? inferredEnd,
      text: entry.text,
    };
  });
}

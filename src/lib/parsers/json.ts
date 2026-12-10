import type { RawCue, WordToken } from '../../types/transcript';

interface JsonWordLike {
  word?: unknown;
  text?: unknown;
  start?: unknown;
  end?: unknown;
  startMs?: unknown;
  endMs?: unknown;
}

interface JsonSegmentLike {
  text?: unknown;
  utf8?: unknown;
  start?: unknown;
  end?: unknown;
  startMs?: unknown;
  endMs?: unknown;
  tStartMs?: unknown;
  dDurationMs?: unknown;
  duration?: unknown;
  dur?: unknown;
  words?: unknown;
  segs?: unknown;
}

function toMs(secValue: unknown, msValue: unknown): number | null {
  if (typeof msValue === 'number' && Number.isFinite(msValue)) {
    return Math.max(0, Math.round(msValue));
  }
  if (typeof secValue === 'number' && Number.isFinite(secValue)) {
    return Math.max(0, Math.round(secValue * 1000));
  }
  if (typeof secValue === 'string' && secValue.trim() !== '' && Number.isFinite(Number(secValue))) {
    return Math.max(0, Math.round(Number(secValue) * 1000));
  }
  return null;
}

function parseJsonWords(rawWords: unknown): WordToken[] | undefined {
  if (!Array.isArray(rawWords)) return undefined;
  const words: WordToken[] = [];
  for (const item of rawWords) {
    if (!item || typeof item !== 'object') continue;
    const w = item as JsonWordLike;
    const text = String(w.word ?? w.text ?? '').trim();
    const startMs = toMs(w.start, w.startMs);
    const endMs = toMs(w.end, w.endMs);
    if (text && startMs !== null) {
      words.push({
        text,
        startMs,
        endMs: endMs !== null ? Math.max(startMs + 40, endMs) : startMs + 250,
      });
    }
  }
  return words.length > 0 ? words : undefined;
}

/**
 * Parses JSON transcript arrays (`[{ start, end, text }]`, Whisper JSON, or YouTube timedtext JSON).
 */
export function parseJsonTranscript(content: string): RawCue[] {
  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON transcript file.');
  }

  let items: unknown[] = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.segments)) items = obj.segments;
    else if (Array.isArray(obj.cues)) items = obj.cues;
    else if (Array.isArray(obj.events)) items = obj.events;
    else if (Array.isArray(obj.transcript)) items = obj.transcript;
  }

  const cues: RawCue[] = [];
  for (const entry of items) {
    if (!entry || typeof entry !== 'object') continue;
    const seg = entry as JsonSegmentLike;

    let text = '';
    if (typeof seg.text === 'string') {
      text = seg.text;
    } else if (Array.isArray(seg.segs)) {
      text = seg.segs
        .map((s) => (s && typeof s === 'object' ? String((s as JsonSegmentLike).utf8 ?? '') : ''))
        .join('');
    }
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const startMs = toMs(seg.start, seg.startMs ?? seg.tStartMs);
    if (startMs === null) continue;

    let endMs = toMs(seg.end, seg.endMs);
    if (endMs === null) {
      const durMs = toMs(seg.duration ?? seg.dur, seg.dDurationMs);
      endMs = durMs !== null ? startMs + durMs : startMs + 2000;
    }

    cues.push({
      id: `json-${cues.length + 1}`,
      startMs,
      endMs: Math.max(endMs, startMs + 150),
      text,
      words: parseJsonWords(seg.words),
    });
  }

  return cues;
}

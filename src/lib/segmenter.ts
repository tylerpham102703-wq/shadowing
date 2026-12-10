import type { ParseOptions, RawCue, SentenceItem, WordToken } from '../types/transcript';

const NON_SPEECH_REGEX = /\[(?:music|applause|laughter|cheering|silence|inaudible|sound)[^\]]*\]|\((?:music|applause|laughter|cheering|silence|inaudible)\)/gi;

const ABBREVIATIONS = new Set([
  'mr.',
  'mrs.',
  'ms.',
  'dr.',
  'prof.',
  'sr.',
  'jr.',
  'st.',
  'vs.',
  'etc.',
  'e.g.',
  'i.e.',
  'u.s.',
  'u.k.',
  'a.m.',
  'p.m.',
  'no.',
  'fig.',
  'vol.',
  'inc.',
  'ltd.',
  'approx.',
  'dept.',
]);

const ACRONYM_REGEX = /^(?:[A-Za-z]\.){2,}$/;

/**
 * Splits a token on embedded CJK terminal punctuation (e.g. `こんにちは。元気？`)
 * while preserving proportional timing, or returns the token unchanged.
 */
function splitEmbeddedTerminalBoundaries(token: WordToken): WordToken[] {
  const parts = token.text.match(/[^。！？.!?]+[。！？.!?]*["'”’)\]]*|.+$/g);
  if (!parts || parts.length <= 1) {
    // Handle case where English text has no space after period, like "Hello.World" (skip URLs/decimals)
    return [token];
  }

  // Only split if parts actually break on CJK punctuation to avoid breaking URLs/decimals
  const hasCjkBoundary = /[。！？]/.test(token.text);
  if (!hasCjkBoundary) {
    return [token];
  }

  const totalLen = parts.reduce((sum, p) => sum + p.length, 0) || 1;
  const dur = Math.max(40, token.endMs - token.startMs);
  let offset = 0;

  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const startMs = token.startMs + Math.round((offset / totalLen) * dur);
      offset += part.length;
      const endMs = token.startMs + Math.round((offset / totalLen) * dur);
      return {
        text: part,
        startMs,
        endMs: Math.max(startMs + 30, endMs),
      };
    });
}

function cleanCueText(text: string, stripNonSpeech: boolean): string {
  let cleaned = text.replace(/\s+/g, ' ').trim();
  if (stripNonSpeech) {
    cleaned = cleaned.replace(NON_SPEECH_REGEX, '').replace(/\s+/g, ' ').trim();
  }
  return cleaned;
}

function cueToTokens(cue: RawCue): WordToken[] {
  if (cue.words && cue.words.length > 0) {
    return cue.words.flatMap((w) =>
      splitEmbeddedTerminalBoundaries({
        text: w.text.trim(),
        startMs: Math.max(cue.startMs, w.startMs),
        endMs: Math.max(w.startMs + 30, Math.min(cue.endMs, w.endMs)),
      })
    );
  }

  const rawWords = cue.text.split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const totalChars = rawWords.reduce((sum, w) => sum + w.length, 0) || 1;
  const duration = Math.max(200, cue.endMs - cue.startMs);
  let charOffset = 0;
  const tokens: WordToken[] = [];

  for (const word of rawWords) {
    const startMs = cue.startMs + Math.round((charOffset / totalChars) * duration);
    charOffset += word.length;
    const endMs = cue.startMs + Math.round((charOffset / totalChars) * duration);
    const token: WordToken = {
      text: word,
      startMs,
      endMs: Math.max(startMs + 30, endMs),
    };
    tokens.push(...splitEmbeddedTerminalBoundaries(token));
  }

  return tokens;
}

function removeRollingOverlap(prevTokens: WordToken[], currTokens: WordToken[]): WordToken[] {
  if (prevTokens.length < 2 || currTokens.length < 2) {
    return currTokens;
  }

  const maxOverlap = Math.min(8, prevTokens.length, currTokens.length);
  for (let k = maxOverlap; k >= 2; k -= 1) {
    let matches = true;
    for (let i = 0; i < k; i += 1) {
      const prevWord = prevTokens[prevTokens.length - k + i].text.toLowerCase();
      const currWord = currTokens[i].text.toLowerCase();
      if (prevWord !== currWord) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return currTokens.slice(k);
    }
  }

  return currTokens;
}

function isSentenceEndingToken(tokenText: string, nextTokenText?: string): boolean {
  const core = tokenText.replace(/["'”’)\]]+$/, '');
  if (!core) return false;

  if (/[。！？!?]$/.test(core)) {
    return true;
  }

  if (core.endsWith('...') || core.endsWith('…')) {
    if (!nextTokenText) return true;
    // Split on ellipsis when the next token begins with a capital letter or quote.
    return /^[A-Z"“'(\[]/.test(nextTokenText);
  }

  if (!core.endsWith('.')) {
    return false;
  }

  const lower = core.toLowerCase();
  if (ABBREVIATIONS.has(lower)) {
    return false;
  }
  if (ACRONYM_REGEX.test(core)) {
    return false;
  }
  // Decimal or version number like 3.14. or v1.2 (note: "in 2024." has no dot before 2024)
  if (/\d\.\d+\.?$/.test(core)) {
    return false;
  }
  // Common domain/URL pattern like example.com.
  if (/[a-z0-9-]+\.[a-z]{2,}\.?$/i.test(core) && !/[!?]$/.test(core)) {
    // Only treat as URL if there's an internal dot before the trailing dot
    const withoutTrailing = core.slice(0, -1);
    if (withoutTrailing.includes('.')) {
      return false;
    }
  }

  return true;
}

function formatSentenceText(tokens: WordToken[]): string {
  return tokens
    .map((t) => t.text)
    .join(' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converts raw timed caption cues into meaningful sentences with accurate start/end timestamps.
 */
export function segmentCuesIntoSentences(
  rawCues: RawCue[],
  options: ParseOptions = {}
): SentenceItem[] {
  const {
    stripNonSpeechMarkers = true,
    pauseSplitThresholdMs = 850,
    maxUnpunctuatedWords = 20,
  } = options;

  const sortedCues = [...rawCues]
    .map((cue) => ({
      ...cue,
      text: cleanCueText(cue.text, stripNonSpeechMarkers),
      startMs: Math.max(0, Math.round(cue.startMs)),
      endMs: Math.max(Math.round(cue.startMs) + 200, Math.round(cue.endMs)),
    }))
    .filter((cue) => cue.text.length > 0)
    .sort((a, b) => a.startMs - b.startMs);

  if (sortedCues.length === 0) {
    return [];
  }

  // Build deduplicated word token stream
  const allTokens: WordToken[] = [];
  let prevCueEnd = 0;
  let prevCueTokens: WordToken[] = [];

  for (const cue of sortedCues) {
    let tokens = cueToTokens(cue);
    if (tokens.length === 0) continue;

    if (cue.startMs <= prevCueEnd + 200) {
      tokens = removeRollingOverlap(prevCueTokens, tokens);
    }

    if (tokens.length > 0) {
      allTokens.push(...tokens);
      prevCueTokens = tokens;
      prevCueEnd = cue.endMs;
    }
  }

  if (allTokens.length === 0) {
    return [];
  }

  // Detect whether transcript has normal sentence punctuation
  const terminalCount = allTokens.filter((t, i) =>
    isSentenceEndingToken(t.text, allTokens[i + 1]?.text)
  ).length;
  const isUnpunctuated = terminalCount === 0 || allTokens.length / terminalCount > 38;

  const sentences: SentenceItem[] = [];
  let buffer: WordToken[] = [];

  const flushBuffer = () => {
    if (buffer.length === 0) return;
    const text = formatSentenceText(buffer);
    if (!text) {
      buffer = [];
      return;
    }
    const startMs = buffer[0].startMs;
    const endMs = Math.max(startMs + 250, buffer[buffer.length - 1].endMs);
    sentences.push({
      id: `sent-${sentences.length + 1}`,
      index: sentences.length,
      text,
      startMs,
      endMs,
      hidden: false,
      isEdited: false,
    });
    buffer = [];
  };

  for (let i = 0; i < allTokens.length; i += 1) {
    const token = allTokens[i];
    const nextToken = allTokens[i + 1];
    buffer.push(token);

    const endsSentenceByPunctuation = isSentenceEndingToken(token.text, nextToken?.text);
    const gapMs = nextToken ? nextToken.startMs - token.endMs : 0;

    if (endsSentenceByPunctuation) {
      flushBuffer();
      continue;
    }

    // Even in punctuated text, split on very large pauses (e.g., speaker pauses between headings)
    if (nextToken && gapMs >= Math.max(1400, pauseSplitThresholdMs * 1.5) && buffer.length >= 2) {
      flushBuffer();
      continue;
    }

    if (isUnpunctuated && nextToken) {
      const pauseHit = gapMs >= pauseSplitThresholdMs && buffer.length >= 3;
      const commaPauseHit = /[,;]$/.test(token.text) && buffer.length >= 8;
      const maxLengthHit = buffer.length >= maxUnpunctuatedWords;
      if (pauseHit || commaPauseHit || maxLengthHit) {
        flushBuffer();
      }
    }
  }

  flushBuffer();

  // Keep consecutive sentence boundaries monotonic without overlapping the next sentence's start
  for (let i = 0; i < sentences.length - 1; i += 1) {
    const curr = sentences[i];
    const next = sentences[i + 1];
    if (curr.endMs > next.startMs && next.startMs > curr.startMs + 200) {
      curr.endMs = next.startMs;
    }
  }

  return sentences;
}

import { parseJsonTranscript } from './json';
import { parseSrt } from './srt';
import { parseTimestampedText } from './txt';
import { parseVtt } from './vtt';
import type { RawCue, TranscriptFormat } from '../../types/transcript';

/**
 * Detects transcript format using filename extension first, then content sniffing.
 */
export function detectTranscriptFormat(
  content: string,
  filename?: string
): TranscriptFormat {
  const ext = filename?.split('.').pop()?.toLowerCase();
  if (ext === 'srt' || ext === 'vtt' || ext === 'txt' || ext === 'json') {
    return ext;
  }

  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (trimmed.startsWith('WEBVTT')) {
    return 'vtt';
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'json';
  }
  if (/\d{1,2}:\d{2}:\d{2},\d{3}\s*-->/.test(trimmed)) {
    return 'srt';
  }
  if (/\d{1,2}:\d{2}(?::\d{2})?\.\d{3}\s*-->/.test(trimmed)) {
    return 'vtt';
  }
  return 'txt';
}

/**
 * Parses a transcript string into normalized RawCues based on detected or explicit format.
 */
export function parseRawTranscript(
  content: string,
  filename?: string,
  explicitFormat?: TranscriptFormat
): { format: TranscriptFormat; cues: RawCue[] } {
  const format = explicitFormat ?? detectTranscriptFormat(content, filename);

  switch (format) {
    case 'srt':
      return { format, cues: parseSrt(content) };
    case 'vtt':
      return { format, cues: parseVtt(content) };
    case 'json':
      return { format, cues: parseJsonTranscript(content) };
    case 'txt':
    default:
      return { format: 'txt', cues: parseTimestampedText(content) };
  }
}

import { formatSubtitleTimestamp } from './time';
import type { SentenceItem } from '../types/transcript';

export function exportToSrt(sentences: SentenceItem[]): string {
  return sentences
    .map((sentence, idx) => {
      const start = formatSubtitleTimestamp(sentence.startMs, ',');
      const end = formatSubtitleTimestamp(sentence.endMs, ',');
      return `${idx + 1}\n${start} --> ${end}\n${sentence.text}`;
    })
    .join('\n\n');
}

export function exportToVtt(sentences: SentenceItem[]): string {
  const body = sentences
    .map((sentence) => {
      const start = formatSubtitleTimestamp(sentence.startMs, '.');
      const end = formatSubtitleTimestamp(sentence.endMs, '.');
      return `${start} --> ${end}\n${sentence.text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function exportToJson(sentences: SentenceItem[]): string {
  return JSON.stringify(
    sentences.map((s) => ({
      index: s.index + 1,
      startMs: s.startMs,
      endMs: s.endMs,
      text: s.text,
    })),
    null,
    2
  );
}

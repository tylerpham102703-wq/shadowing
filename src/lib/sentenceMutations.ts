import type { SentenceItem } from '../types/transcript';

function reindex(sentences: SentenceItem[]): SentenceItem[] {
  return sentences.map((sentence, idx) => ({
    ...sentence,
    index: idx,
  }));
}

export function updateSentence(
  sentences: SentenceItem[],
  id: string,
  updates: { text: string; startMs: number; endMs: number }
): SentenceItem[] {
  const updated = sentences.map((s) =>
    s.id === id
      ? {
          ...s,
          text: updates.text,
          startMs: updates.startMs,
          endMs: updates.endMs,
          isEdited: true,
        }
      : s
  );
  updated.sort((a, b) => a.startMs - b.startMs);
  return reindex(updated);
}

export function splitSentenceAtMidpoint(
  sentences: SentenceItem[],
  id: string
): SentenceItem[] {
  const idx = sentences.findIndex((s) => s.id === id);
  if (idx === -1) return sentences;

  const target = sentences[idx];
  const words = target.text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) {
    return sentences;
  }

  const splitWordIdx = Math.ceil(words.length / 2);
  const firstText = words.slice(0, splitWordIdx).join(' ');
  const secondText = words.slice(splitWordIdx).join(' ');

  const totalLen = firstText.length + secondText.length || 1;
  const duration = Math.max(400, target.endMs - target.startMs);
  const midMs = target.startMs + Math.round((firstText.length / totalLen) * duration);

  const first: SentenceItem = {
    ...target,
    text: firstText,
    endMs: Math.max(target.startMs + 200, midMs),
    isEdited: true,
  };
  const second: SentenceItem = {
    id: `${target.id}-split-${Date.now().toString(36)}`,
    index: idx + 1,
    text: secondText,
    startMs: first.endMs,
    endMs: Math.max(first.endMs + 200, target.endMs),
    hidden: target.hidden,
    isEdited: true,
  };

  const next = [
    ...sentences.slice(0, idx),
    first,
    second,
    ...sentences.slice(idx + 1),
  ];
  return reindex(next);
}

export function mergeWithNextSentence(
  sentences: SentenceItem[],
  id: string
): SentenceItem[] {
  const idx = sentences.findIndex((s) => s.id === id);
  if (idx === -1 || idx >= sentences.length - 1) return sentences;

  const curr = sentences[idx];
  const next = sentences[idx + 1];

  const merged: SentenceItem = {
    ...curr,
    text: `${curr.text.trim()} ${next.text.trim()}`.trim(),
    startMs: Math.min(curr.startMs, next.startMs),
    endMs: Math.max(curr.endMs, next.endMs),
    hidden: curr.hidden && next.hidden,
    isEdited: true,
  };

  const result = [
    ...sentences.slice(0, idx),
    merged,
    ...sentences.slice(idx + 2),
  ];
  return reindex(result);
}

export function deleteSentenceById(
  sentences: SentenceItem[],
  id: string
): SentenceItem[] {
  return reindex(sentences.filter((s) => s.id !== id));
}

export function addSentenceAfter(
  sentences: SentenceItem[],
  currentTimeMs: number
): { sentences: SentenceItem[]; newId: string } {
  const startMs = Math.max(0, Math.round(currentTimeMs));
  const endMs = startMs + 3000;
  const newId = `sent-custom-${Date.now().toString(36)}`;
  const newItem: SentenceItem = {
    id: newId,
    index: sentences.length,
    text: 'New sentence',
    startMs,
    endMs,
    hidden: false,
    isEdited: true,
  };

  const combined = [...sentences, newItem].sort((a, b) => a.startMs - b.startMs);
  return {
    sentences: reindex(combined),
    newId,
  };
}

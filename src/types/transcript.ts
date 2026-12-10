export type PlaybackMode = 'continuous' | 'stop-per-sentence';

export type TranscriptFormat = 'srt' | 'vtt' | 'txt' | 'json';

export interface WordToken {
  text: string;
  startMs: number;
  endMs: number;
}

export interface RawCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  words?: WordToken[];
}

export interface SentenceItem {
  id: string;
  index: number;
  text: string;
  startMs: number;
  endMs: number;
  hidden: boolean;
  isEdited: boolean;
}

export interface ProjectSettings {
  playbackMode: PlaybackMode;
  hideAllText: boolean;
  autoScroll: boolean;
  playbackRate: number;
}

export interface ShadowingProject {
  id: string;
  title: string;
  youtubeUrl: string;
  videoId: string;
  sourceFormat: TranscriptFormat;
  sentences: SentenceItem[];
  originalSentences: SentenceItem[];
  settings: ProjectSettings;
  updatedAt: string;
}

export interface ParseOptions {
  stripNonSpeechMarkers?: boolean;
  pauseSplitThresholdMs?: number;
  maxUnpunctuatedWords?: number;
}

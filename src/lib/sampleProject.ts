import { parseRawTranscript } from './parsers';
import { segmentCuesIntoSentences } from './segmenter';
import type { ShadowingProject } from '../types/transcript';

export const SAMPLE_YOUTUBE_URL = 'https://www.youtube.com/watch?v=M7lc1UVf-VE';

export const SAMPLE_SRT_CONTENT = `1
00:00:01,000 --> 00:00:03,800
Welcome to the YouTube IFrame

2
00:00:03,850 --> 00:00:06,400
API demonstration. Today we'll explore

3
00:00:06,450 --> 00:00:10,200
how embedded players work! You can click any sentence

4
00:00:10,250 --> 00:00:13,500
to jump directly to that moment.

5
00:00:14,100 --> 00:00:18,400
Try toggling "Stop at each sentence" to practice shadowing one phrase at a time.
`;

export function createSampleProject(): ShadowingProject {
  const { format, cues } = parseRawTranscript(SAMPLE_SRT_CONTENT, 'sample.srt');
  const sentences = segmentCuesIntoSentences(cues);

  return {
    id: 'sample-project',
    title: 'Sample Demo — YouTube IFrame API',
    youtubeUrl: SAMPLE_YOUTUBE_URL,
    videoId: 'M7lc1UVf-VE',
    sourceFormat: format,
    sentences,
    originalSentences: sentences.map((s) => ({ ...s })),
    settings: {
      playbackMode: 'stop-per-sentence',
      hideAllText: false,
      autoScroll: true,
      playbackRate: 1,
    },
    updatedAt: new Date().toISOString(),
  };
}

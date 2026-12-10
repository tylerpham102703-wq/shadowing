import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkWhisperHealth,
  runWhisperTranscription,
} from '../src/lib/whisperClient';

describe('whisperClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns null when health endpoint is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'));
    await expect(checkWhisperHealth()).resolves.toBeNull();
  });

  it('polls until Whisper job completes and returns cues', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ jobId: 'job_1', status: 'queued', cached: false }),
          { status: 202 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            jobId: 'job_1',
            status: 'completed',
            stageMessage: 'Transcribed 1 timed segments.',
            progressPct: 100,
            detectedLanguage: 'en',
            cues: [
              {
                id: 'whisper-1',
                startMs: 0,
                endMs: 2000,
                text: 'Hello Whisper.',
              },
            ],
          }),
          { status: 200 }
        )
      );

    const progressUpdates: number[] = [];
    const result = await runWhisperTranscription({
      videoId: 'M7lc1UVf-VE',
      model: 'small',
      language: null,
      onProgress: (status) => progressUpdates.push(status.progressPct),
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(progressUpdates).toEqual([100]);
    expect(result.cues?.[0].text).toBe('Hello Whisper.');
  });
});

import type { RawCue, WhisperModelName } from '../types/transcript';

export interface WhisperHealth {
  ok: boolean;
  engine: string;
  ffmpegAvailable: boolean;
  ytDlpAvailable: boolean;
  availableModels: WhisperModelName[];
  defaultModel: WhisperModelName;
}

export type WhisperJobState =
  | 'queued'
  | 'downloading'
  | 'transcribing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface WhisperJobStatus {
  jobId: string;
  status: WhisperJobState;
  stageMessage: string;
  progressPct: number;
  detectedLanguage?: string | null;
  durationSec?: number | null;
  cues?: RawCue[] | null;
  error?: string | null;
}

interface StartResponse {
  jobId: string;
  status: WhisperJobState;
  cached: boolean;
}

async function parseErrorDetail(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: string };
    return data.detail || fallback;
  } catch {
    return fallback;
  }
}

export async function checkWhisperHealth(): Promise<WhisperHealth | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as WhisperHealth;
  } catch {
    return null;
  }
}

export async function startYouTubeTranscription(params: {
  videoId: string;
  model: WhisperModelName;
  language: string | null;
  forceRefresh?: boolean;
}): Promise<StartResponse> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to start Whisper transcription.'));
  }
  return (await res.json()) as StartResponse;
}

export async function startAudioUploadTranscription(params: {
  file: File;
  model: WhisperModelName;
  language: string | null;
}): Promise<StartResponse> {
  const form = new FormData();
  form.append('file', params.file);
  form.append('model', params.model);
  if (params.language) {
    form.append('language', params.language);
  }

  const res = await fetch('/api/transcribe/upload', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to upload media for transcription.'));
  }
  return (await res.json()) as StartResponse;
}

export async function getTranscriptionJob(jobId: string): Promise<WhisperJobStatus> {
  const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to fetch transcription status.'));
  }
  return (await res.json()) as WhisperJobStatus;
}

export async function cancelTranscriptionJob(jobId: string): Promise<void> {
  try {
    await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
  } catch {
    // Ignore cancellation network errors.
  }
}

export async function runWhisperTranscription(params: {
  videoId: string;
  model: WhisperModelName;
  language: string | null;
  audioFile?: File | null;
  signal?: AbortSignal;
  onProgress?: (status: WhisperJobStatus) => void;
}): Promise<WhisperJobStatus> {
  const start = params.audioFile
    ? await startAudioUploadTranscription({
        file: params.audioFile,
        model: params.model,
        language: params.language,
      })
    : await startYouTubeTranscription({
        videoId: params.videoId,
        model: params.model,
        language: params.language,
      });

  const jobId = start.jobId;

  const pollOnce = async (): Promise<WhisperJobStatus> => {
    if (params.signal?.aborted) {
      await cancelTranscriptionJob(jobId);
      throw new Error('Transcription cancelled.');
    }

    const status = await getTranscriptionJob(jobId);
    params.onProgress?.(status);

    if (status.status === 'completed') {
      return status;
    }
    if (status.status === 'failed') {
      throw new Error(status.error || 'Whisper transcription failed.');
    }
    if (status.status === 'cancelled') {
      throw new Error('Transcription cancelled.');
    }

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 900);
      params.signal?.addEventListener(
        'abort',
        () => {
          window.clearTimeout(timer);
          reject(new Error('Transcription cancelled.'));
        },
        { once: true }
      );
    }).catch(async (err) => {
      await cancelTranscriptionJob(jobId);
      throw err;
    });

    return pollOnce();
  };

  return pollOnce();
}

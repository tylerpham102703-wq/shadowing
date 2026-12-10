import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportModal } from '../src/components/ImportModal';
import * as whisperClient from '../src/lib/whisperClient';

vi.mock('../src/lib/whisperClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/whisperClient')>();
  return {
    ...actual,
    checkWhisperHealth: vi.fn(),
    runWhisperTranscription: vi.fn(),
  };
});

describe('ImportModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(whisperClient.checkWhisperHealth).mockResolvedValue({
      ok: true,
      engine: 'faster-whisper',
      ffmpegAvailable: true,
      ytDlpAvailable: true,
      availableModels: ['tiny', 'base', 'small', 'medium', 'large-v3'],
      defaultModel: 'small',
    });
  });

  it('validates inputs and parses a YouTube link plus pasted SRT transcript in File mode', async () => {
    const onCreateProject = vi.fn();
    const onClose = vi.fn();

    render(
      <ImportModal
        isOpen={true}
        onClose={onClose}
        onCreateProject={onCreateProject}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Upload \/ Paste File/i }));

    fireEvent.change(screen.getByLabelText(/YouTube Video URL or ID/i), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    expect(screen.getByText('Detected video ID: dQw4w9WgXcQ')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Transcription File or Text/i), {
      target: {
        value: `1
00:00:01,000 --> 00:00:03,000
Hello there.

2
00:00:03,500 --> 00:00:06,000
How are you doing today?`,
      },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Process & Start Shadowing/i })
    );

    await waitFor(() => expect(onCreateProject).toHaveBeenCalledTimes(1));
    const created = onCreateProject.mock.calls[0][0];
    expect(created.videoId).toBe('dQw4w9WgXcQ');
    expect(created.sourceFormat).toBe('srt');
    expect(created.sentences).toHaveLength(2);
    expect(created.sentences[0].text).toBe('Hello there.');
    expect(created.sentences[1].text).toBe('How are you doing today?');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('transcribes with Whisper using only a YouTube URL when backend is ready', async () => {
    vi.mocked(whisperClient.runWhisperTranscription).mockImplementation(
      async ({ onProgress }) => {
        onProgress?.({
          jobId: 'job_123',
          status: 'transcribing',
          stageMessage: 'Transcribing audio with Whisper (small)...',
          progressPct: 60,
        });
        return {
          jobId: 'job_123',
          status: 'completed',
          stageMessage: 'Transcribed 1 timed segments.',
          progressPct: 100,
          detectedLanguage: 'en',
          durationSec: 12,
          cues: [
            {
              id: 'whisper-1',
              startMs: 500,
              endMs: 4500,
              text: 'Welcome to Whisper. Let us shadow!',
              words: [
                { text: 'Welcome', startMs: 500, endMs: 1100 },
                { text: 'to', startMs: 1100, endMs: 1300 },
                { text: 'Whisper.', startMs: 1300, endMs: 2200 },
                { text: 'Let', startMs: 2400, endMs: 2700 },
                { text: 'us', startMs: 2700, endMs: 3000 },
                { text: 'shadow!', startMs: 3000, endMs: 4500 },
              ],
            },
          ],
        };
      }
    );

    const onCreateProject = vi.fn();
    const onClose = vi.fn();

    render(
      <ImportModal
        isOpen={true}
        onClose={onClose}
        onCreateProject={onCreateProject}
      />
    );

    await waitFor(() =>
      expect(screen.getByText(/Whisper service connected/i)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByLabelText(/YouTube Video URL or ID/i), {
      target: { value: 'https://www.youtube.com/watch?v=M7lc1UVf-VE' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Transcribe with Whisper/i })
    );

    await waitFor(() => expect(onCreateProject).toHaveBeenCalledTimes(1));
    const created = onCreateProject.mock.calls[0][0];
    expect(created.videoId).toBe('M7lc1UVf-VE');
    expect(created.sourceFormat).toBe('whisper');
    expect(created.whisperMeta).toEqual({
      model: 'small',
      detectedLanguage: 'en',
    });
    expect(created.sentences).toHaveLength(2);
    expect(created.sentences[0].text).toBe('Welcome to Whisper.');
    expect(created.sentences[1].text).toBe('Let us shadow!');
    expect(created.sentences[1].startMs).toBe(2400);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows offline guidance when Whisper backend is unavailable', async () => {
    vi.mocked(whisperClient.checkWhisperHealth).mockResolvedValue(null);

    render(
      <ImportModal isOpen={true} onClose={vi.fn()} onCreateProject={vi.fn()} />
    );

    await waitFor(() =>
      expect(screen.getByText(/Whisper backend offline/i)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByLabelText(/YouTube Video URL or ID/i), {
      target: { value: 'M7lc1UVf-VE' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Transcribe with Whisper/i })
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/Whisper backend is offline/i);
  });

  it('shows validation error on invalid YouTube URL', async () => {
    render(
      <ImportModal isOpen={true} onClose={vi.fn()} onCreateProject={vi.fn()} />
    );

    await waitFor(() =>
      expect(screen.getByText(/Whisper service connected/i)).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('tab', { name: /Upload \/ Paste File/i }));

    fireEvent.change(screen.getByLabelText(/YouTube Video URL or ID/i), {
      target: { value: 'https://example.com/not-youtube' },
    });
    fireEvent.change(screen.getByLabelText(/Transcription File or Text/i), {
      target: { value: '[00:01] Test line.' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Process & Start Shadowing/i })
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please enter a valid YouTube video URL'
    );
  });
});

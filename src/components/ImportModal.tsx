import {
  CheckCircle2,
  FileAudio,
  FileText,
  Loader2,
  Mic,
  Upload,
  WifiOff,
  X,
  Youtube,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { parseRawTranscript } from '../lib/parsers';
import { segmentCuesIntoSentences } from '../lib/segmenter';
import {
  checkWhisperHealth,
  runWhisperTranscription,
  type WhisperHealth,
  type WhisperJobStatus,
} from '../lib/whisperClient';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from '../lib/youtube';
import type { ShadowingProject, WhisperModelName } from '../types/transcript';

type ImportMode = 'whisper' | 'file';

const MODEL_OPTIONS: { value: WhisperModelName; label: string }[] = [
  { value: 'tiny', label: 'tiny (fastest, ~75 MB)' },
  { value: 'base', label: 'base (fast, ~145 MB)' },
  { value: 'small', label: 'small (recommended, ~465 MB)' },
  { value: 'medium', label: 'medium (high accuracy, ~1.5 GB)' },
  { value: 'large-v3', label: 'large-v3 (best accuracy, ~3 GB)' },
];

const LANGUAGE_OPTIONS: { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto-detect language' },
  { value: 'en', label: 'English (en)' },
  { value: 'ja', label: 'Japanese (ja)' },
  { value: 'zh', label: 'Chinese (zh)' },
  { value: 'ko', label: 'Korean (ko)' },
  { value: 'es', label: 'Spanish (es)' },
  { value: 'fr', label: 'French (fr)' },
  { value: 'de', label: 'German (de)' },
  { value: 'vi', label: 'Vietnamese (vi)' },
];

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateProject: (project: ShadowingProject) => void;
}

export function ImportModal({
  isOpen,
  onClose,
  onCreateProject,
}: ImportModalProps) {
  const [mode, setMode] = useState<ImportMode>('whisper');
  const [title, setTitle] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');

  // File / paste transcript state
  const [transcriptText, setTranscriptText] = useState('');
  const [filename, setFilename] = useState<string | undefined>(undefined);

  // Whisper state
  const [whisperHealth, setWhisperHealth] = useState<WhisperHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [whisperModel, setWhisperModel] = useState<WhisperModelName>('small');
  const [whisperLanguage, setWhisperLanguage] = useState<string>('auto');
  const [localAudioFile, setLocalAudioFile] = useState<File | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [jobProgress, setJobProgress] = useState<WhisperJobStatus | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Segmentation options
  const [stripNonSpeechMarkers, setStripNonSpeechMarkers] = useState(true);
  const [pauseSplitThresholdMs, setPauseSplitThresholdMs] = useState(850);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCheckingHealth(true);
    checkWhisperHealth()
      .then((health) => {
        if (!active) return;
        setWhisperHealth(health);
        if (health?.defaultModel) {
          setWhisperModel(health.defaultModel);
        }
      })
      .finally(() => {
        if (active) setCheckingHealth(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const detectedVideoId = extractYouTubeVideoId(youtubeUrl);

  const handleClose = () => {
    if (isTranscribing) {
      abortControllerRef.current?.abort();
    }
    setError(null);
    onClose();
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFilename(file.name);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const content = await file.text();
    setTranscriptText(content);
  };

  const handleAudioFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setLocalAudioFile(file);
    setError(null);
    if (file && !title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const resetAndClose = () => {
    setTitle('');
    setYoutubeUrl('');
    setTranscriptText('');
    setFilename(undefined);
    setLocalAudioFile(null);
    setJobProgress(null);
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!detectedVideoId) {
      setError('Please enter a valid YouTube video URL or 11-character video ID.');
      return;
    }

    if (mode === 'file') {
      if (!transcriptText.trim()) {
        setError('Please upload or paste a timestamped transcription file.');
        return;
      }

      try {
        const { format, cues } = parseRawTranscript(transcriptText, filename);
        if (cues.length === 0) {
          setError(
            'Could not find any timed entries in that transcript. Supported formats: .srt, .vtt, timestamped .txt, or .json.'
          );
          return;
        }

        const sentences = segmentCuesIntoSentences(cues, {
          stripNonSpeechMarkers,
          pauseSplitThresholdMs,
        });

        if (sentences.length === 0) {
          setError('No spoken sentences remained after parsing the transcript.');
          return;
        }

        const project: ShadowingProject = {
          id: `proj-${Date.now().toString(36)}`,
          title: title.trim() || `YouTube (${detectedVideoId})`,
          youtubeUrl: buildYouTubeWatchUrl(detectedVideoId),
          videoId: detectedVideoId,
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

        onCreateProject(project);
        resetAndClose();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to process transcript file.'
        );
      }
      return;
    }

    // Whisper auto-transcription mode
    if (!whisperHealth?.ok) {
      setError(
        'Whisper backend is offline. Start it with "npm run dev:whisper" or switch to the "Upload / Paste File" tab.'
      );
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsTranscribing(true);
    setJobProgress({
      jobId: 'pending',
      status: 'queued',
      stageMessage: 'Starting Whisper transcription...',
      progressPct: 3,
    });

    try {
      const completed = await runWhisperTranscription({
        videoId: detectedVideoId,
        model: whisperModel,
        language: whisperLanguage === 'auto' ? null : whisperLanguage,
        audioFile: localAudioFile,
        signal: controller.signal,
        onProgress: (status) => setJobProgress(status),
      });

      const cues = completed.cues ?? [];
      if (cues.length === 0) {
        setError('Whisper did not detect any spoken segments in this video.');
        return;
      }

      const sentences = segmentCuesIntoSentences(cues, {
        stripNonSpeechMarkers,
        pauseSplitThresholdMs,
      });

      if (sentences.length === 0) {
        setError('No spoken sentences remained after segmenting Whisper output.');
        return;
      }

      const project: ShadowingProject = {
        id: `proj-${Date.now().toString(36)}`,
        title: title.trim() || `Whisper: ${detectedVideoId}`,
        youtubeUrl: buildYouTubeWatchUrl(detectedVideoId),
        videoId: detectedVideoId,
        sourceFormat: 'whisper',
        sentences,
        originalSentences: sentences.map((s) => ({ ...s })),
        whisperMeta: {
          model: whisperModel,
          detectedLanguage: completed.detectedLanguage,
        },
        settings: {
          playbackMode: 'stop-per-sentence',
          hideAllText: false,
          autoScroll: true,
          playbackRate: 1,
        },
        updatedAt: new Date().toISOString(),
      };

      onCreateProject(project);
      resetAndClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Whisper transcription failed.'
      );
    } finally {
      setIsTranscribing(false);
      abortControllerRef.current = null;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="import-modal-title" className="text-lg font-semibold text-white">
              Load YouTube Video & Transcript
            </h2>
            <p className="text-xs text-slate-400">
              Transcribe automatically with Whisper or import an existing .srt, .vtt, .txt, or .json file
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close import modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="youtube-url-input"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <Youtube className="h-4 w-4 text-rose-400" />
              YouTube Video URL or ID
            </label>
            <input
              id="youtube-url-input"
              type="text"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              disabled={isTranscribing}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            />
            {youtubeUrl.trim() && (
              <p
                className={`mt-1 text-xs ${
                  detectedVideoId ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {detectedVideoId
                  ? `Detected video ID: ${detectedVideoId}`
                  : 'Unrecognized YouTube URL format'}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-title-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Session Title (optional)
            </label>
            <input
              id="project-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isTranscribing}
              placeholder="e.g. TED Talk — Daily Shadowing"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            />
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Transcript source mode"
            className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'whisper'}
              disabled={isTranscribing}
              onClick={() => {
                setMode('whisper');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                mode === 'whisper'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              Auto-Transcribe (Whisper)
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'file'}
              disabled={isTranscribing}
              onClick={() => {
                setMode('file');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                mode === 'file'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Upload / Paste File
            </button>
          </div>

          {mode === 'whisper' ? (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              {/* Backend Status */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                {checkingHealth ? (
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking Whisper backend status...
                  </span>
                ) : whisperHealth?.ok ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Whisper service connected ({whisperHealth.engine})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <WifiOff className="h-3.5 w-3.5" />
                    Whisper backend offline — run{' '}
                    <code className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px]">
                      npm run dev:whisper
                    </code>{' '}
                    or switch to Upload / Paste File
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="whisper-model-select"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    Whisper Model
                  </label>
                  <select
                    id="whisper-model-select"
                    value={whisperModel}
                    disabled={isTranscribing}
                    onChange={(e) => setWhisperModel(e.target.value as WhisperModelName)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {MODEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="whisper-language-select"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    Spoken Language
                  </label>
                  <select
                    id="whisper-language-select"
                    value={whisperLanguage}
                    disabled={isTranscribing}
                    onChange={(e) => setWhisperLanguage(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Optional local audio/video fallback */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-800 bg-slate-900/50 px-3 py-2">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <FileAudio className="h-4 w-4 text-indigo-400" />
                  <span>
                    {localAudioFile
                      ? `Local media: ${localAudioFile.name}`
                      : 'Optional: transcribe a local audio/video file instead of downloading from YouTube'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {localAudioFile && !isTranscribing && (
                    <button
                      type="button"
                      onClick={() => setLocalAudioFile(null)}
                      className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                    >
                      Clear
                    </button>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700">
                    <Upload className="h-3 w-3" />
                    Choose media
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.mp4,.webm,.ogg,.flac,audio/*,video/*"
                      disabled={isTranscribing}
                      onChange={handleAudioFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {isTranscribing && jobProgress && (
                <div className="space-y-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-3">
                  <div className="flex items-center justify-between text-xs text-indigo-200">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {jobProgress.stageMessage}
                    </span>
                    <span className="font-mono">{jobProgress.progressPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full bg-indigo-500 transition-all duration-300"
                      style={{ width: `${jobProgress.progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="transcript-textarea"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
                >
                  <FileText className="h-4 w-4 text-indigo-400" />
                  Transcription File or Text
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700">
                  <Upload className="h-3.5 w-3.5" />
                  {filename
                    ? `Uploaded: ${filename}`
                    : 'Choose file (.srt, .vtt, .txt, .json)'}
                  <input
                    type="file"
                    accept=".srt,.vtt,.txt,.json,text/plain,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                id="transcript-textarea"
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                rows={7}
                placeholder="Paste .srt / .vtt / timestamped transcript content here, or choose a file above..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={stripNonSpeechMarkers}
                disabled={isTranscribing}
                onChange={(e) => setStripNonSpeechMarkers(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 text-indigo-500 focus:ring-indigo-500"
              />
              Strip [Music] / [Applause] tags
            </label>

            <label className="inline-flex items-center gap-2">
              <span>Pause split threshold (unpunctuated):</span>
              <select
                value={pauseSplitThresholdMs}
                disabled={isTranscribing}
                onChange={(e) => setPauseSplitThresholdMs(Number(e.target.value))}
                className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-100"
              >
                <option value={600}>600ms</option>
                <option value={850}>850ms</option>
                <option value={1200}>1200ms</option>
              </select>
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              {isTranscribing ? 'Cancel Transcription' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isTranscribing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Transcribing...
                </>
              ) : mode === 'whisper' ? (
                'Transcribe with Whisper'
              ) : (
                'Process & Start Shadowing'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

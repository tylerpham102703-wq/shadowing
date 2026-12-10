import { FileText, Upload, X, Youtube } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { parseRawTranscript } from '../lib/parsers';
import { segmentCuesIntoSentences } from '../lib/segmenter';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from '../lib/youtube';
import type { ShadowingProject } from '../types/transcript';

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
  const [title, setTitle] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const [filename, setFilename] = useState<string | undefined>(undefined);
  const [stripNonSpeechMarkers, setStripNonSpeechMarkers] = useState(true);
  const [pauseSplitThresholdMs, setPauseSplitThresholdMs] = useState(850);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const detectedVideoId = extractYouTubeVideoId(youtubeUrl);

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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!detectedVideoId) {
      setError('Please enter a valid YouTube video URL or 11-character video ID.');
      return;
    }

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
      setTitle('');
      setYoutubeUrl('');
      setTranscriptText('');
      setFilename(undefined);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to process transcript file.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="import-modal-title" className="text-lg font-semibold text-white">
              Load YouTube Video & Transcript
            </h2>
            <p className="text-xs text-slate-400">
              Supports .srt, .vtt (including YouTube auto-captions), timestamped .txt, and .json
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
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
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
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
              placeholder="e.g. TED Talk — Daily Shadowing"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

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
                {filename ? `Uploaded: ${filename}` : 'Choose file (.srt, .vtt, .txt, .json)'}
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={stripNonSpeechMarkers}
                onChange={(e) => setStripNonSpeechMarkers(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 text-indigo-500 focus:ring-indigo-500"
              />
              Strip [Music] / [Applause] tags
            </label>

            <label className="inline-flex items-center gap-2">
              <span>Pause split threshold (unpunctuated):</span>
              <select
                value={pauseSplitThresholdMs}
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
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Process & Start Shadowing
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

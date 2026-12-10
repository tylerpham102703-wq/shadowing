import {
  Download,
  FolderPlus,
  Headphones,
  Keyboard,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ImportModal } from './components/ImportModal';
import { TranscriptPane } from './components/TranscriptPane';
import { VideoPane } from './components/VideoPane';
import { usePlaybackSync } from './hooks/usePlaybackSync';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import { exportToJson, exportToSrt, exportToVtt } from './lib/exporters';
import { createSampleProject } from './lib/sampleProject';
import {
  addSentenceAfter,
  deleteSentenceById,
  mergeWithNextSentence,
  splitSentenceAtMidpoint,
  updateSentence,
} from './lib/sentenceMutations';
import {
  loadActiveProjectId,
  loadSavedProjects,
  saveActiveProjectId,
  saveProjects,
} from './lib/storage';
import type { PlaybackMode, SentenceItem, ShadowingProject } from './types/transcript';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [projects, setProjects] = useState<ShadowingProject[]>(() =>
    loadSavedProjects()
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(() =>
    loadActiveProjectId(loadSavedProjects())
  );
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [activeProjectId, projects]
  );

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    if (activeProject) {
      saveActiveProjectId(activeProject.id);
    }
  }, [activeProject]);

  const mutateActiveProject = useCallback(
    (updater: (project: ShadowingProject) => ShadowingProject) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    [activeProject.id]
  );

  const player = useYouTubePlayer({
    videoId: activeProject.videoId,
    playbackRate: activeProject.settings.playbackRate,
  });

  const sync = usePlaybackSync({
    sentences: activeProject.sentences,
    playbackMode: activeProject.settings.playbackMode,
    playerState: player.playerState,
    getCurrentTimeMs: player.getCurrentTimeMs,
    seekToMs: player.seekToMs,
    play: player.play,
    pause: player.pause,
  });

  const activeIdx = activeProject.sentences.findIndex(
    (s) => s.id === sync.activeSentenceId
  );

  const handleToggleHideAll = useCallback(() => {
    mutateActiveProject((p) => ({
      ...p,
      settings: { ...p.settings, hideAllText: !p.settings.hideAllText },
    }));
  }, [mutateActiveProject]);

  // Global keyboard shortcuts for shadowing workflow
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        sync.togglePlayPause();
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        sync.replayActiveSentence();
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        sync.goToAdjacentSentence(-1);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        sync.goToAdjacentSentence(1);
      } else if (event.key.toLowerCase() === 'h') {
        event.preventDefault();
        handleToggleHideAll();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleHideAll, sync]);

  const handleCreateProject = (newProject: ShadowingProject) => {
    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newProject.id);
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (remaining.length === 0) {
        const sample = createSampleProject();
        setActiveProjectId(sample.id);
        return [sample];
      }
      if (id === activeProject.id) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
  };

  const hasEdits = useMemo(
    () =>
      activeProject.sentences.some((s) => s.isEdited) ||
      activeProject.sentences.length !== activeProject.originalSentences.length,
    [activeProject.originalSentences.length, activeProject.sentences]
  );

  const handleExport = (format: 'srt' | 'vtt' | 'json') => {
    const slug = activeProject.videoId || 'transcript';
    if (format === 'srt') {
      downloadTextFile(`${slug}.srt`, exportToSrt(activeProject.sentences), 'text/plain');
    } else if (format === 'vtt') {
      downloadTextFile(`${slug}.vtt`, exportToVtt(activeProject.sentences), 'text/vtt');
    } else {
      downloadTextFile(
        `${slug}.json`,
        exportToJson(activeProject.sentences),
        'application/json'
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Workspace Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                Shadowing Studio
              </h1>
              <p className="text-xs text-slate-400">
                Click sentences, hide text, edit timestamps, and pause per sentence
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Project Switcher */}
            <div className="flex items-center gap-1">
              <select
                aria-label="Active shadowing session"
                value={activeProject.id}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="max-w-[230px] rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              {projects.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteProject(activeProject.id)}
                  title="Delete current session"
                  aria-label="Delete current session"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Load YouTube + Transcript
            </button>

            <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5 text-xs">
              <span className="inline-flex items-center gap-1 px-2 text-slate-400">
                <Download className="h-3.5 w-3.5" />
                Export
              </span>
              {(['srt', 'vtt', 'json'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handleExport(fmt)}
                  className="rounded px-2 py-1 font-mono uppercase text-slate-200 hover:bg-slate-700"
                >
                  {fmt}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowShortcuts((s) => !s)}
              title="Keyboard shortcuts"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                showShortcuts
                  ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              Shortcuts
            </button>
          </div>
        </div>

        {showShortcuts && (
          <div className="mx-auto mt-2.5 flex max-w-[1600px] flex-wrap items-center gap-4 rounded-lg border border-slate-800 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-300">
            <span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]">
                Space
              </kbd>{' '}
              Play / Pause (or advance after auto-stop)
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]">
                R
              </kbd>{' '}
              Replay sentence
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]">
                ↑ / ↓
              </kbd>{' '}
              Previous / Next sentence
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]">
                H
              </kbd>{' '}
              Toggle Hide all text
            </span>
          </div>
        )}
      </header>

      {/* Main Split-Pane Workspace: Video on Left, Transcript on Right */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        <div className="lg:col-span-6 lg:sticky lg:top-4 lg:self-start">
          <VideoPane
            containerRef={player.containerRef}
            isReady={player.isReady}
            playerState={player.playerState}
            currentTimeMs={sync.currentTimeMs}
            durationMs={player.durationMs}
            error={player.error}
            playbackRate={activeProject.settings.playbackRate}
            playbackMode={activeProject.settings.playbackMode}
            activeSentence={sync.activeSentence}
            hideAllText={activeProject.settings.hideAllText}
            canGoPrev={activeIdx > 0}
            canGoNext={
              activeIdx >= 0 && activeIdx < activeProject.sentences.length - 1
            }
            onTogglePlayPause={sync.togglePlayPause}
            onReplaySentence={sync.replayActiveSentence}
            onPrevSentence={() => sync.goToAdjacentSentence(-1)}
            onNextSentence={() => sync.goToAdjacentSentence(1)}
            onPlaybackRateChange={(rate) =>
              mutateActiveProject((p) => ({
                ...p,
                settings: { ...p.settings, playbackRate: rate },
              }))
            }
          />
        </div>

        <div className="lg:col-span-6 lg:h-[calc(100vh-110px)]">
          <TranscriptPane
            sentences={activeProject.sentences}
            activeSentenceId={sync.activeSentenceId}
            stoppedAtSentenceId={sync.stoppedAtSentenceId}
            playbackMode={activeProject.settings.playbackMode}
            hideAllText={activeProject.settings.hideAllText}
            autoScroll={activeProject.settings.autoScroll}
            currentVideoTimeMs={sync.currentTimeMs}
            hasEdits={hasEdits}
            onPlaybackModeChange={(mode: PlaybackMode) =>
              mutateActiveProject((p) => ({
                ...p,
                settings: { ...p.settings, playbackMode: mode },
              }))
            }
            onToggleHideAll={handleToggleHideAll}
            onShowAllSentences={() =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: p.sentences.map((s) => ({ ...s, hidden: false })),
              }))
            }
            onToggleAutoScroll={() =>
              mutateActiveProject((p) => ({
                ...p,
                settings: { ...p.settings, autoScroll: !p.settings.autoScroll },
              }))
            }
            onPlaySentence={(sentence: SentenceItem) => sync.playSentence(sentence)}
            onToggleSentenceHidden={(id: string) =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: p.sentences.map((s) =>
                  s.id === id ? { ...s, hidden: !s.hidden } : s
                ),
              }))
            }
            onSaveSentenceEdit={(id, updates) =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: updateSentence(p.sentences, id, updates),
              }))
            }
            onSplitSentence={(id) =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: splitSentenceAtMidpoint(p.sentences, id),
              }))
            }
            onMergeSentenceNext={(id) =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: mergeWithNextSentence(p.sentences, id),
              }))
            }
            onDeleteSentence={(id) =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: deleteSentenceById(p.sentences, id),
              }))
            }
            onAddSentence={() =>
              mutateActiveProject((p) => {
                const { sentences } = addSentenceAfter(
                  p.sentences,
                  sync.currentTimeMs
                );
                return { ...p, sentences };
              })
            }
            onResetEdits={() =>
              mutateActiveProject((p) => ({
                ...p,
                sentences: p.originalSentences.map((s) => ({ ...s })),
              }))
            }
          />
        </div>
      </main>

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onCreateProject={handleCreateProject}
      />
    </div>
  );
}

export default App;

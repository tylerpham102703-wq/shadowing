import { useCallback, useEffect, useRef, useState } from 'react';

export enum YouTubePlayerState {
  UNSTARTED = -1,
  ENDED = 0,
  PLAYING = 1,
  PAUSED = 2,
  BUFFERING = 3,
  CUED = 5,
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (rate: number) => void;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const previousCallback = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      previousCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API loaded without YT.Player.'));
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script.'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

function mapYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid YouTube video ID.';
    case 5:
      return 'The YouTube HTML5 player encountered an error.';
    case 100:
      return 'This YouTube video was not found or is private.';
    case 101:
    case 150:
      return 'The video owner has disabled embedding on external websites.';
    default:
      return `YouTube player error (code ${code}).`;
  }
}

export interface UseYouTubePlayerOptions {
  videoId: string;
  playbackRate: number;
}

export function useYouTubePlayer({ videoId, playbackRate }: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const playbackRateRef = useRef<number>(playbackRate);

  const [isReady, setIsReady] = useState(false);
  const [playerState, setPlayerState] = useState<YouTubePlayerState>(
    YouTubePlayerState.UNSTARTED
  );
  const [durationMs, setDurationMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (isReady && playerRef.current) {
      try {
        playerRef.current.setPlaybackRate(playbackRate);
      } catch {
        // Ignore rate update errors before playback begins.
      }
    }
  }, [playbackRate, isReady]);

  useEffect(() => {
    if (!videoId) {
      return;
    }

    let cancelled = false;

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled || !containerRef.current) {
          return;
        }

        // If player is already mounted, swap video cleanly without rebuilding the iframe.
        if (playerRef.current && loadedVideoIdRef.current) {
          if (loadedVideoIdRef.current !== videoId) {
            setError(null);
            loadedVideoIdRef.current = videoId;
            playerRef.current.cueVideoById(videoId);
          }
          return;
        }

        setIsReady(false);
        setError(null);
        loadedVideoIdRef.current = videoId;

        const mountEl = document.createElement('div');
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        playerRef.current = new YT.Player(mountEl, {
          videoId,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              setIsReady(true);
              setDurationMs(Math.round((event.target.getDuration() || 0) * 1000));
              try {
                event.target.setPlaybackRate(playbackRateRef.current);
              } catch {
                // Ignore if unavailable on initial ready.
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              setPlayerState(event.data as YouTubePlayerState);
              const duration = event.target.getDuration();
              if (duration > 0) {
                setDurationMs(Math.round(duration * 1000));
              }
            },
            onError: (event) => {
              if (cancelled) return;
              setError(mapYouTubeError(event.data));
            },
          },
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load YouTube player.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [videoId]);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors.
        }
        playerRef.current = null;
        loadedVideoIdRef.current = null;
      }
    };
  }, []);

  const play = useCallback(() => {
    playerRef.current?.playVideo();
  }, []);

  const pause = useCallback(() => {
    playerRef.current?.pauseVideo();
  }, []);

  const seekToMs = useCallback((ms: number, autoPlay = true) => {
    const player = playerRef.current;
    if (!player) return;
    player.seekTo(Math.max(0, ms) / 1000, true);
    if (autoPlay) {
      player.playVideo();
    }
  }, []);

  const getCurrentTimeMs = useCallback((): number => {
    const player = playerRef.current;
    if (!player) return 0;
    try {
      return Math.round((player.getCurrentTime() || 0) * 1000);
    } catch {
      return 0;
    }
  }, []);

  return {
    containerRef,
    isReady,
    playerState,
    durationMs,
    error,
    play,
    pause,
    seekToMs,
    getCurrentTimeMs,
  };
}

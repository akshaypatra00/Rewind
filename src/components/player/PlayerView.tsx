import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Captions,
  Info,
  ListMusic,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Pin,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ipcClient } from '@/services/ipcClient';
import { usePlayerStore } from '@/store/usePlayerStore';
import { useWindowState } from '@/hooks/useWindowState';
import { formatDuration } from '@/utils/format';
import { PlayerEffectsPanel } from './PlayerEffectsPanel';
import { PlayerSideDrawer } from './PlayerSideDrawer';

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3] as const;

type SidePanelMode = 'effects' | 'queue' | 'info' | null;

export function PlayerView() {
  const currentMedia = usePlayerStore((s) => s.currentMedia);
  const snapshot = usePlayerStore((s) => s.snapshot);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const resumeInfo = usePlayerStore((s) => s.resumeInfo);
  const setResumeInfo = usePlayerStore((s) => s.setResumeInfo);
  const closePlayer = usePlayerStore((s) => s.closePlayer);
  const openMedia = usePlayerStore((s) => s.openMedia);
  const playNext = usePlayerStore((s) => s.playNext);
  const playPrevious = usePlayerStore((s) => s.playPrevious);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const windowState = useWindowState();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isSeeking, setIsSeeking] = useState(false);
  const [seekPreview, setSeekPreview] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [sidePanel, setSidePanel] = useState<SidePanelMode>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  const isAudioOnly = currentMedia?.kind === 'audio';
  const isPlaying = snapshot.status === 'playing';
  const duration = snapshot.durationSeconds > 0 ? snapshot.durationSeconds : 0;
  const currentTime = isSeeking ? seekPreview : snapshot.positionSeconds;
  const hasQueue = queue.length > 1;

  const audioTracks = useMemo(
    () => snapshot.tracks.filter((track) => track.type === 'audio'),
    [snapshot.tracks],
  );
  const subtitleTracks = useMemo(
    () => snapshot.tracks.filter((track) => track.type === 'sub'),
    [snapshot.tracks],
  );

  const activeAudioId = audioTracks.find((t) => t.selected)?.id ?? audioTracks[0]?.id ?? '';
  const activeSubId = subtitleTracks.find((t) => t.selected)?.id ?? null;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  // Reset A-B loop when media changes.
  useEffect(() => {
    setLoopA(null);
    setLoopB(null);
  }, [currentMedia?.path]);

  // Enforce A-B loop bounds during playback.
  useEffect(() => {
    if (loopA !== null && loopB !== null && snapshot.positionSeconds >= loopB) {
      void ipcClient.player.seek(loopA);
    }
  }, [loopA, loopB, snapshot.positionSeconds]);

  useEffect(() => {
    if (!resumeInfo?.resumedFromSeconds) return;
    const timer = window.setTimeout(() => {
      setResumeInfo(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [resumeInfo, setResumeInfo]);

  const syncViewportBounds = useCallback(() => {
    const el = viewportRef.current;
    if (!el || isAudioOnly) {
      void ipcClient.player.setViewportBounds(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    void ipcClient.player.setViewportBounds({
      x: rect.left * dpr,
      y: rect.top * dpr,
      width: rect.width * dpr,
      height: rect.height * dpr,
    });
  }, [isAudioOnly]);

  useEffect(() => {
    syncViewportBounds();
    const el = viewportRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => syncViewportBounds());
    observer.observe(el);
    window.addEventListener('resize', syncViewportBounds);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncViewportBounds);
      void ipcClient.player.setViewportBounds(null);
    };
  }, [syncViewportBounds, controlsVisible, windowState.isFullScreen, sidePanel]);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setControlsVisible(true);
    if (windowState.isFullScreen && !isAudioOnly) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2500);
    }
  }, [windowState.isFullScreen, isAudioOnly]);

  useEffect(() => {
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [scheduleHideControls]);

  const toggleFullscreen = useCallback(async () => {
    await ipcClient.setFullScreen(!windowState.isFullScreen);
  }, [windowState.isFullScreen]);

  const handleToggleAlwaysOnTop = async () => {
    const next = await ipcClient.setAlwaysOnTop(!alwaysOnTop);
    setAlwaysOnTop(next);
    showToast(next ? 'Always on Top: On' : 'Always on Top: Off');
  };

  const handleAbLoopClick = () => {
    if (loopA === null) {
      setLoopA(snapshot.positionSeconds);
      showToast(`Loop A set: ${formatDuration(snapshot.positionSeconds)}`);
    } else if (loopB === null) {
      const b = Math.max(loopA + 0.5, snapshot.positionSeconds);
      setLoopB(b);
      showToast(`Loop A-B: ${formatDuration(loopA)} → ${formatDuration(b)}`);
    } else {
      setLoopA(null);
      setLoopB(null);
      showToast('A-B Loop cleared');
    }
  };

  const handleScreenshot = useCallback(async () => {
    const savedPath = await ipcClient.player.captureScreenshot();
    showToast(`Screenshot saved: ${savedPath.split(/[\\/]/).pop() ?? 'PNG'}`);
  }, [showToast]);

  const cycleSubtitleTrack = useCallback(() => {
    if (subtitleTracks.length === 0) return;
    const currentIdx = subtitleTracks.findIndex((t) => t.id === activeSubId);
    const nextTrack = currentIdx === -1 ? subtitleTracks[0] : subtitleTracks[currentIdx + 1] ?? null;
    void ipcClient.player.setSubtitleTrack(nextTrack ? nextTrack.id : null);
    showToast(
      nextTrack
        ? `Subtitle: ${nextTrack.title || nextTrack.language || `Track ${nextTrack.id}`}`
        : 'Subtitles: Off',
    );
  }, [activeSubId, showToast, subtitleTracks]);

  const cycleAudioTrack = useCallback(() => {
    if (audioTracks.length <= 1) return;
    const currentIdx = audioTracks.findIndex((t) => t.id === activeAudioId);
    const nextTrack = audioTracks[(currentIdx + 1) % audioTracks.length]!;
    void ipcClient.player.setAudioTrack(nextTrack.id);
    showToast(`Audio: ${nextTrack.title || nextTrack.language || `Track ${nextTrack.id}`}`);
  }, [activeAudioId, audioTracks, showToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const seekStep = event.shiftKey ? 1 : 5;

      switch (event.key) {
        case ' ':
          event.preventDefault();
          void ipcClient.player.togglePause();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          void ipcClient.player.seek(Math.max(0, snapshot.positionSeconds - seekStep));
          break;
        case 'ArrowRight':
          event.preventDefault();
          void ipcClient.player.seek(
            duration > 0
              ? Math.min(duration, snapshot.positionSeconds + seekStep)
              : snapshot.positionSeconds + seekStep,
          );
          break;
        case 'ArrowUp':
          event.preventDefault();
          void ipcClient.player.setVolume(Math.min(150, snapshot.volume + 5));
          break;
        case 'ArrowDown':
          event.preventDefault();
          void ipcClient.player.setVolume(Math.max(0, snapshot.volume - 5));
          break;
        case 'm':
        case 'M':
          event.preventDefault();
          void ipcClient.player.setMuted(!snapshot.muted);
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          void toggleFullscreen();
          break;
        case '[': {
          event.preventDefault();
          const nextSpeed = Math.max(0.25, Number((snapshot.speed - 0.25).toFixed(2)));
          void ipcClient.player.setSpeed(nextSpeed);
          showToast(`Speed: ${nextSpeed}x`);
          break;
        }
        case ']': {
          event.preventDefault();
          const nextSpeed = Math.min(4, Number((snapshot.speed + 0.25).toFixed(2)));
          void ipcClient.player.setSpeed(nextSpeed);
          showToast(`Speed: ${nextSpeed}x`);
          break;
        }
        case '.':
          if (!isAudioOnly) {
            event.preventDefault();
            void ipcClient.player.frameStep('forward');
          }
          break;
        case ',':
          if (!isAudioOnly) {
            event.preventDefault();
            void ipcClient.player.frameStep('backward');
          }
          break;
        case 's':
        case 'S':
          if (!isAudioOnly) {
            event.preventDefault();
            void handleScreenshot();
          }
          break;
        case 'c':
        case 'C':
          event.preventDefault();
          cycleSubtitleTrack();
          break;
        case 'a':
        case 'A':
          event.preventDefault();
          cycleAudioTrack();
          break;
        case 'n':
        case 'N':
          event.preventDefault();
          void playNext();
          break;
        case 'p':
        case 'P':
          event.preventDefault();
          void playPrevious();
          break;
        case 'i':
        case 'I':
          if (event.ctrlKey) {
            event.preventDefault();
            setSidePanel((prev) => (prev === 'info' ? null : 'info'));
          }
          break;
        case 'Escape':
          if (windowState.isFullScreen) {
            event.preventDefault();
            void ipcClient.setFullScreen(false);
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cycleAudioTrack,
    cycleSubtitleTrack,
    duration,
    handleScreenshot,
    isAudioOnly,
    playNext,
    playPrevious,
    showToast,
    snapshot.muted,
    snapshot.positionSeconds,
    snapshot.speed,
    snapshot.volume,
    toggleFullscreen,
    windowState.isFullScreen,
  ]);

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const paths = ipcClient.getDroppedFilePaths(event.dataTransfer.files);
    if (paths.length === 0) return;
    const validated = await ipcClient.validateMediaPaths(paths);
    if (validated[0]) {
      await openMedia(validated[0]);
    }
  };

  const handleBack = async () => {
    if (alwaysOnTop) {
      await ipcClient.setAlwaysOnTop(false);
      setAlwaysOnTop(false);
    }
    if (windowState.isFullScreen) {
      await ipcClient.setFullScreen(false);
    }
    await closePlayer();
  };

  const handleLoadExternalSubtitle = async () => {
    const subPath = await ipcClient.openSubtitleDialog();
    if (!subPath) return;
    await ipcClient.player.addExternalSubtitle(subPath);
    showToast('External subtitle loaded');
  };

  const handleStartOver = async () => {
    if (resumeInfo) {
      await ipcClient.library.resetProgress(resumeInfo.videoId);
    }
    await ipcClient.player.seek(0);
    setResumeInfo(null);
    showToast('Restarted from beginning');
  };

  const toggleSidePanel = (mode: Exclude<SidePanelMode, null>) => {
    setSidePanel((prev) => (prev === mode ? null : mode));
  };

  return (
    <div
      onMouseMove={scheduleHideControls}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDrop(e)}
      className="flex h-full flex-col bg-black"
    >
      {(!windowState.isFullScreen || controlsVisible) && (
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-surface-950/95 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => void handleBack()}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-surface-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors hover:bg-surface-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <span className="truncate text-sm font-medium text-zinc-100">
              {currentMedia?.name ?? 'Playing'}
            </span>
            {hasQueue && (
              <span className="shrink-0 text-xs text-zinc-500">
                ({queueIndex + 1}/{queue.length})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {resumeInfo?.resumedFromSeconds && (
              <div className="flex items-center gap-2 rounded-md border border-accent-500/40 bg-accent-500/15 px-2.5 py-1 text-xs text-accent-200">
                <span>Resumed from {formatDuration(resumeInfo.resumedFromSeconds)}</span>
                <button
                  type="button"
                  onClick={() => void handleStartOver()}
                  className="inline-flex items-center gap-1 rounded bg-accent-600/80 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-accent-500"
                >
                  <RotateCcw className="h-3 w-3" />
                  Start Over
                </button>
              </div>
            )}

            {toastMessage && (
              <span className="rounded-md border border-accent-500/40 bg-accent-500/15 px-2.5 py-1 text-xs text-accent-300">
                {toastMessage}
              </span>
            )}

            <button
              type="button"
              onClick={() => void handleToggleAlwaysOnTop()}
              title="Always on Top"
              className={`flex h-7 w-7 items-center justify-center rounded border text-xs transition-colors ${
                alwaysOnTop
                  ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                  : 'border-zinc-800 bg-surface-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={viewportRef}
          onClick={() => void ipcClient.player.togglePause()}
          onDoubleClick={() => void toggleFullscreen()}
          className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center bg-black"
        >
          {isAudioOnly && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-zinc-800 bg-surface-900 text-accent-400">
                <Music className="h-10 w-10" />
              </div>
              <div>
                <p className="text-base font-semibold text-zinc-100">{currentMedia?.name}</p>
                <p className="mt-1 text-xs text-zinc-500">Audio Playback</p>
              </div>
            </div>
          )}

          {snapshot.status === 'error' && snapshot.errorMessage && (
            <div className="z-10 max-w-md rounded-xl border border-red-500/40 bg-surface-900/95 p-5 text-center">
              <p className="text-sm font-semibold text-red-400">Playback Error</p>
              <p className="mt-1 text-xs text-zinc-300">{snapshot.errorMessage}</p>
            </div>
          )}
        </div>

        {sidePanel === 'effects' && <PlayerEffectsPanel onClose={() => setSidePanel(null)} />}
        {(sidePanel === 'queue' || sidePanel === 'info') && (
          <PlayerSideDrawer mode={sidePanel} onClose={() => setSidePanel(null)} />
        )}
      </div>

      {(!windowState.isFullScreen || controlsVisible) && (
        <div className="shrink-0 border-t border-zinc-800/80 bg-surface-950/95 px-4 py-3">
          <div className="mb-2 flex items-center gap-3">
            <span className="w-12 text-right text-xs tabular-nums text-zinc-400">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.25}
              value={duration > 0 ? Math.min(currentTime, duration) : 0}
              disabled={duration <= 0}
              onChange={(e) => {
                setIsSeeking(true);
                setSeekPreview(Number(e.target.value));
              }}
              onMouseUp={(e) => {
                const target = Number((e.target as HTMLInputElement).value);
                setIsSeeking(false);
                void ipcClient.player.seek(target);
              }}
              onKeyUp={(e) => {
                const target = Number((e.target as HTMLInputElement).value);
                setIsSeeking(false);
                void ipcClient.player.seek(target);
              }}
              aria-label="Seek timeline"
              className="h-1.5 flex-1 cursor-pointer accent-accent-500"
            />
            <span className="w-12 text-xs tabular-nums text-zinc-400">
              {formatDuration(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {hasQueue && (
                <button
                  type="button"
                  disabled={queueIndex <= 0 && repeatMode !== 'all'}
                  onClick={() => void playPrevious()}
                  title="Previous (P)"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-surface-900 text-zinc-300 transition-colors hover:bg-surface-800 disabled:opacity-35"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  void ipcClient.player.seek(Math.max(0, snapshot.positionSeconds - 10))
                }
                title="Jump back 10s"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void ipcClient.player.togglePause()}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-600 text-white transition-colors hover:bg-accent-500"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  void ipcClient.player.seek(
                    duration > 0
                      ? Math.min(duration, snapshot.positionSeconds + 10)
                      : snapshot.positionSeconds + 10,
                  )
                }
                title="Jump forward 10s"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>

              {hasQueue && (
                <button
                  type="button"
                  disabled={queueIndex >= queue.length - 1 && repeatMode !== 'all' && !shuffle}
                  onClick={() => void playNext()}
                  title="Next (N)"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-surface-900 text-zinc-300 transition-colors hover:bg-surface-800 disabled:opacity-35"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleBack()}
                title="Stop"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-surface-900 text-zinc-300 transition-colors hover:bg-surface-800"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>

              {!isAudioOnly && (
                <div className="ml-1 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => void ipcClient.player.frameStep('backward')}
                    title="Previous Frame (,)"
                    className="flex h-8 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-surface-800 hover:text-zinc-200"
                  >
                    <StepBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void ipcClient.player.frameStep('forward')}
                    title="Next Frame (.)"
                    className="flex h-8 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-surface-800 hover:text-zinc-200"
                  >
                    <StepForward className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="ml-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void ipcClient.player.setMuted(!snapshot.muted)}
                  aria-label={snapshot.muted ? 'Unmute' : 'Mute'}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-surface-800"
                >
                  {snapshot.muted || snapshot.volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-zinc-400" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={snapshot.muted ? 0 : Math.round(snapshot.volume)}
                  onChange={(e) => void ipcClient.player.setVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="h-1 w-24 cursor-pointer accent-accent-500"
                />
                <span className="w-9 text-[11px] tabular-nums text-zinc-400">
                  {snapshot.muted ? '0%' : `${Math.round(snapshot.volume)}%`}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleAbLoopClick}
                title="A-B Loop"
                className={`h-8 rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                  loopA !== null
                    ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                    : 'border-zinc-800 bg-surface-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {loopA === null ? 'A-B' : loopB === null ? 'A→?' : 'A↔B'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void cycleRepeatMode().then((mode) =>
                    showToast(
                      mode === 'off' ? 'Repeat: Off' : mode === 'one' ? 'Repeat: One' : 'Repeat: All',
                    ),
                  );
                }}
                title={`Repeat: ${repeatMode}`}
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  repeatMode !== 'off'
                    ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                    : 'border-zinc-800 bg-surface-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-3.5 w-3.5" />
                ) : (
                  <Repeat className="h-3.5 w-3.5" />
                )}
              </button>

              {hasQueue && (
                <button
                  type="button"
                  onClick={() => {
                    toggleShuffle();
                    showToast(!shuffle ? 'Shuffle: On' : 'Shuffle: Off');
                  }}
                  title="Shuffle Queue"
                  className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                    shuffle
                      ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                      : 'border-zinc-800 bg-surface-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                </button>
              )}

              <select
                value={snapshot.speed}
                onChange={(e) => void ipcClient.player.setSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="h-8 rounded-md border border-zinc-800 bg-surface-900 px-2 text-xs text-zinc-200"
              >
                {SPEED_OPTIONS.map((speed) => (
                  <option key={speed} value={speed}>
                    {speed}x
                  </option>
                ))}
              </select>

              {audioTracks.length > 0 && (
                <select
                  value={activeAudioId}
                  onChange={(e) => void ipcClient.player.setAudioTrack(Number(e.target.value))}
                  aria-label="Audio track"
                  className="h-8 max-w-32 rounded-md border border-zinc-800 bg-surface-900 px-2 text-xs text-zinc-200"
                >
                  {audioTracks.map((track) => (
                    <option key={track.id} value={track.id}>
                      Audio: {track.title || track.language || `Track ${track.id}`}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={activeSubId === null ? 'off' : String(activeSubId)}
                onChange={(e) => {
                  const val = e.target.value;
                  void ipcClient.player.setSubtitleTrack(val === 'off' ? null : Number(val));
                }}
                aria-label="Subtitle track"
                className="h-8 max-w-32 rounded-md border border-zinc-800 bg-surface-900 px-2 text-xs text-zinc-200"
              >
                <option value="off">Sub: Off</option>
                {subtitleTracks.map((track) => (
                  <option key={track.id} value={String(track.id)}>
                    Sub: {track.title || track.language || `Track ${track.id}`}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void handleLoadExternalSubtitle()}
                title="Load external subtitle"
                className="flex h-8 items-center gap-1 rounded-md border border-zinc-800 bg-surface-900 px-2 text-xs text-zinc-300 hover:bg-surface-800"
              >
                <Captions className="h-3.5 w-3.5" />
                <span>Sub</span>
              </button>

              {!isAudioOnly && (
                <button
                  type="button"
                  onClick={() => void handleScreenshot()}
                  title="Capture screenshot (S)"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleSidePanel('effects')}
                title="Effects, Aspect Ratio & Sync"
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  sidePanel === 'effects'
                    ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                    : 'border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => toggleSidePanel('queue')}
                title="Playback Queue"
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  sidePanel === 'queue'
                    ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                    : 'border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800'
                }`}
              >
                <ListMusic className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => toggleSidePanel('info')}
                title="Media Info (Ctrl+I)"
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  sidePanel === 'info'
                    ? 'border-accent-500/60 bg-accent-500/20 text-accent-300'
                    : 'border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800'
                }`}
              >
                <Info className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title={windowState.isFullScreen ? 'Exit fullscreen' : 'Fullscreen (F)'}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-surface-900 text-zinc-300 hover:bg-surface-800"
              >
                {windowState.isFullScreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

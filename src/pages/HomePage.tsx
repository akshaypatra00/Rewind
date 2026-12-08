import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { Clock, Film, FolderOpen, History, Music, Play, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import type { HomeDashboardData } from '../../electron/preload/index';
import type { VideoWithProgress } from '@shared/types/library';
import type { SelectedMediaFile } from '@shared/types/media';
import { ipcClient } from '@/services/ipcClient';
import { useAppStore } from '@/store/useAppStore';
import { usePlayerStore } from '@/store/usePlayerStore';
import { MediaCard } from '@/components/media/MediaCard';
import { formatDuration, formatRelativeTime, videoToSelectedMedia } from '@/utils/format';

export function HomePage() {
  const setActiveRoute = useAppStore((s) => s.setActiveRoute);
  const openMedia = usePlayerStore((s) => s.openMedia);
  const [dashboard, setDashboard] = useState<HomeDashboardData>({
    continueWatching: [],
    recentlyPlayed: [],
    recentlyAdded: [],
    lastSessionVideo: null,
  });
  const [isDragging, setIsDragging] = useState(false);

  const loadDashboard = useCallback(async () => {
    const data = await ipcClient.library.getHome();
    setDashboard(data);
  }, []);

  useEffect(() => {
    void loadDashboard();
    return ipcClient.library.onUpdated(() => {
      void loadDashboard();
    });
  }, [loadDashboard]);

  const handleOpenFile = async () => {
    const selected = await ipcClient.openMediaDialog({ allowMultiple: true });
    if (selected.length === 0) return;
    await ipcClient.library.importFiles(selected.map((f) => f.path));
    await openMedia(selected[0]!);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const paths = ipcClient.getDroppedFilePaths(event.dataTransfer.files);
    if (paths.length === 0) return;
    const validated: SelectedMediaFile[] = await ipcClient.validateMediaPaths(paths);
    if (validated.length === 0) return;
    await ipcClient.library.importFiles(validated.map((f) => f.path));
    await openMedia(validated[0]!);
  };

  const handlePlayVideo = async (video: VideoWithProgress, startAt?: number) => {
    await openMedia(videoToSelectedMedia(video), startAt);
  };

  const handleRestartVideo = async (video: VideoWithProgress) => {
    await ipcClient.library.resetProgress(video.id);
    await handlePlayVideo(video, 0);
  };

  const lastSession = dashboard.lastSessionVideo;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => void handleDrop(e)}
      className="flex h-full flex-col gap-7 overflow-y-auto p-6"
    >
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className={`flex flex-col justify-between gap-5 rounded-xl border p-6 transition-colors md:flex-row md:items-center ${
          isDragging
            ? 'border-accent-500 bg-accent-500/10'
            : 'border-zinc-800/80 bg-surface-900'
        }`}
      >
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Welcome back to Rewind
          </h1>
          <p className="max-w-xl text-sm text-zinc-400">
            Drop any local video or audio file here, or resume right where you left off.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {lastSession && (
            <button
              type="button"
              onClick={() => void handlePlayVideo(lastSession)}
              className="inline-flex items-center gap-2 rounded-lg border border-accent-500/40 bg-accent-500/15 px-4 py-2.5 text-sm font-medium text-accent-300 transition-colors hover:bg-accent-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="max-w-48 truncate">
                Resume {lastSession.title}
              </span>
              {lastSession.lastPosition > 1 && !lastSession.completed && (
                <span className="text-xs text-accent-400">
                  ({formatDuration(lastSession.lastPosition)})
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleOpenFile()}
            className="inline-flex items-center gap-2 rounded-lg bg-accent-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-500"
          >
            <FolderOpen className="h-4 w-4" />
            Quick Open File
          </button>
        </div>
      </motion.section>

      {dashboard.continueWatching.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Play className="h-4 w-4 text-accent-400" />
              Continue Watching
            </h2>
            <button
              type="button"
              onClick={() => setActiveRoute('videos')}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              View Library
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {dashboard.continueWatching.map((video) => (
              <MediaCard
                key={video.id}
                video={video}
                onPlay={(v) => void handlePlayVideo(v)}
                onRestart={(v) => void handleRestartVideo(v)}
              />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-zinc-800/80 bg-surface-900/70 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <History className="h-4 w-4 text-accent-400" />
              Recently Played
            </h2>
            <button
              type="button"
              onClick={() => setActiveRoute('history')}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Full History
            </button>
          </div>

          {dashboard.recentlyPlayed.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No playback history yet. Open a video or audio file to start tracking.
            </p>
          ) : (
            <ul className="space-y-2">
              {dashboard.recentlyPlayed.slice(0, 6).map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => void handlePlayVideo(entry.video)}
                    className="flex w-full items-center justify-between rounded-lg border border-zinc-800/80 bg-surface-850 px-3 py-2.5 text-left transition-colors hover:border-zinc-700 hover:bg-surface-800"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {entry.video.mediaKind === 'audio' ? (
                        <Music className="h-4 w-4 shrink-0 text-sky-400" />
                      ) : (
                        <Film className="h-4 w-4 shrink-0 text-accent-400" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">
                          {entry.video.title}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {formatRelativeTime(entry.lastWatchedAt)}
                          {entry.watchDuration > 0 && ` • Watched ${formatDuration(entry.watchDuration)}`}
                        </p>
                      </div>
                    </div>
                    <Play className="ml-3 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-zinc-800/80 bg-surface-900/70 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Clock className="h-4 w-4 text-sky-400" />
              Recently Added
            </h2>
            <button
              type="button"
              onClick={() => setActiveRoute('videos')}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Browse All
            </button>
          </div>

          {dashboard.recentlyAdded.length === 0 ? (
            <p className="text-sm text-zinc-500">
              Your library is empty. Import files or folders from Video Library or Audio Library.
            </p>
          ) : (
            <ul className="space-y-2">
              {dashboard.recentlyAdded.slice(0, 6).map((video) => (
                <li key={video.id}>
                  <button
                    type="button"
                    onClick={() => void handlePlayVideo(video)}
                    className="flex w-full items-center justify-between rounded-lg border border-zinc-800/80 bg-surface-850 px-3 py-2.5 text-left transition-colors hover:border-zinc-700 hover:bg-surface-800"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {video.mediaKind === 'audio' ? (
                        <Music className="h-4 w-4 shrink-0 text-sky-400" />
                      ) : (
                        <Film className="h-4 w-4 shrink-0 text-accent-400" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">{video.title}</p>
                        <p className="truncate text-xs text-zinc-500">{video.filePath}</p>
                      </div>
                    </div>
                    {video.duration > 0 && (
                      <span className="ml-3 shrink-0 text-xs tabular-nums text-zinc-400">
                        {formatDuration(video.duration)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

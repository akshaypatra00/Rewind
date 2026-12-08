import { useCallback, useEffect, useState } from 'react';
import { FilePlus, FolderPlus, Music, Play, Search, Trash2 } from 'lucide-react';
import type { VideoWithProgress, WatchHistoryEntry } from '@shared/types/library';
import { ipcClient } from '@/services/ipcClient';
import { usePlayerStore } from '@/store/usePlayerStore';
import { formatBytes, formatDuration, formatRelativeTime, videoToSelectedMedia } from '@/utils/format';

export function AudioLibraryPage() {
  const openQueue = usePlayerStore((s) => s.openQueue);
  const openMedia = usePlayerStore((s) => s.openMedia);

  const [tracks, setTracks] = useState<VideoWithProgress[]>([]);
  const [recentAudio, setRecentAudio] = useState<WatchHistoryEntry[]>([]);
  const [search, setSearch] = useState('');

  const loadAudio = useCallback(async () => {
    const [list, history] = await Promise.all([
      ipcClient.library.listVideos({
        mediaKind: 'audio',
        search,
        sortBy: 'title',
        sortOrder: 'asc',
      }),
      ipcClient.history.list(),
    ]);
    setTracks(list);
    setRecentAudio(history.filter((h) => h.video.mediaKind === 'audio').slice(0, 5));
  }, [search]);

  useEffect(() => {
    void loadAudio();
    return ipcClient.library.onUpdated(() => {
      void loadAudio();
    });
  }, [loadAudio]);

  const handleImportFiles = async () => {
    const selected = await ipcClient.openMediaDialog({ allowMultiple: true });
    if (selected.length === 0) return;
    await ipcClient.library.importFiles(selected.map((f) => f.path));
    await loadAudio();
  };

  const handleImportFolder = async () => {
    const folder = await ipcClient.openFolderDialog();
    if (!folder) return;
    await ipcClient.library.importFolder(folder);
    await loadAudio();
  };

  const handlePlayTrack = async (index: number) => {
    await openQueue(
      tracks.map(videoToSelectedMedia),
      index,
    );
  };

  const handleRemove = async (id: number) => {
    await ipcClient.library.removeVideo(id);
    await loadAudio();
  };

  return (
    <div className="flex h-full flex-col gap-5 overflow-hidden p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Audio Library</h1>
          <p className="text-xs text-zinc-400">{tracks.length} audio track(s)</p>
        </div>

        <div className="flex items-center gap-2">
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => void handlePlayTrack(0)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-accent-500/40 bg-accent-500/15 px-3 py-2 text-xs font-medium text-accent-300 hover:bg-accent-500/25"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Play All
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleImportFiles()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-surface-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-surface-800"
          >
            <FilePlus className="h-3.5 w-3.5" />
            Import Files
          </button>
          <button
            type="button"
            onClick={() => void handleImportFolder()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent-600 px-3 py-2 text-xs font-medium text-white hover:bg-accent-500"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Import Folder
          </button>
        </div>
      </div>

      {recentAudio.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Recently Played Audio
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {recentAudio.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => void openMedia(videoToSelectedMedia(entry.video))}
                className="flex min-w-52 items-center gap-3 rounded-lg border border-zinc-800 bg-surface-900 px-3 py-2.5 text-left hover:border-zinc-700 hover:bg-surface-800"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sky-500/15 text-sky-400">
                  <Music className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-100">{entry.video.title}</p>
                  <p className="text-[11px] text-zinc-500">{formatRelativeTime(entry.lastWatchedAt)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search audio tracks..."
          className="h-9 w-full rounded-lg border border-zinc-800 bg-surface-900 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-accent-500 focus:outline-none"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {tracks.length === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-surface-900/40 text-center">
            <Music className="h-10 w-10 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-300">No audio files yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              Import MP3, WAV, FLAC, AAC, or OGG files or folders.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {tracks.map((track, idx) => (
              <div
                key={track.id}
                className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-surface-900 px-4 py-2.5 hover:border-zinc-700"
              >
                <button
                  type="button"
                  onClick={() => void handlePlayTrack(idx)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <Play className="h-4 w-4 shrink-0 text-sky-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{track.title}</p>
                    <p className="truncate text-xs text-zinc-500">
                      {formatBytes(track.fileSize)}
                      {track.duration > 0 && ` • ${formatDuration(track.duration)}`}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemove(track.id)}
                  title="Remove from library"
                  className="ml-3 rounded p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

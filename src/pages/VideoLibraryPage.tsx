import { useCallback, useEffect, useState, type DragEvent } from 'react';
import {
  FilePlus,
  Film,
  FolderPlus,
  LayoutGrid,
  List,
  ListPlus,
  Play,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { PlaylistRecord, VideoWithProgress } from '@shared/types/library';
import { ipcClient } from '@/services/ipcClient';
import { usePlayerStore } from '@/store/usePlayerStore';
import { MediaCard } from '@/components/media/MediaCard';
import { formatBytes, formatDuration, videoToSelectedMedia } from '@/utils/format';

type FilterMode = 'all' | 'in_progress' | 'completed' | 'unwatched';
type SortField = 'created_at' | 'title' | 'duration' | 'last_watched';

export function VideoLibraryPage() {
  const openMedia = usePlayerStore((s) => s.openMedia);

  const [videos, setVideos] = useState<VideoWithProgress[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [sortBy, setSortBy] = useState<SortField>('created_at');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [playlistTarget, setPlaylistTarget] = useState<VideoWithProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadVideos = useCallback(async () => {
    const items = await ipcClient.library.listVideos({
      mediaKind: 'video',
      search,
      filter,
      sortBy,
      sortOrder: sortBy === 'title' ? 'asc' : 'desc',
    });
    setVideos(items);
  }, [filter, search, sortBy]);

  useEffect(() => {
    void ipcClient.settings.get().then((s) => setViewMode(s.libraryViewMode));
    void ipcClient.playlists.list().then(setPlaylists);
  }, []);

  useEffect(() => {
    void loadVideos();
    return ipcClient.library.onUpdated(() => {
      void loadVideos();
    });
  }, [loadVideos]);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2500);
  };

  const handleImportFiles = async () => {
    const selected = await ipcClient.openMediaDialog({ allowMultiple: true });
    if (selected.length === 0) return;
    const imported = await ipcClient.library.importFiles(selected.map((f) => f.path));
    await loadVideos();
    showToast(`Imported ${imported.length} file(s)`);
  };

  const handleImportFolder = async () => {
    const folder = await ipcClient.openFolderDialog();
    if (!folder) return;
    const imported = await ipcClient.library.importFolder(folder);
    await loadVideos();
    showToast(`Imported ${imported.length} file(s) from folder`);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const paths = ipcClient.getDroppedFilePaths(event.dataTransfer.files);
    if (paths.length === 0) return;
    const imported = await ipcClient.library.importFiles(paths);
    await loadVideos();
    if (imported.length > 0) {
      showToast(`Imported ${imported.length} file(s)`);
    }
  };

  const handlePlay = async (video: VideoWithProgress, startAt?: number) => {
    await openMedia(videoToSelectedMedia(video), startAt);
  };

  const handleRestart = async (video: VideoWithProgress) => {
    await ipcClient.library.resetProgress(video.id);
    await handlePlay(video, 0);
  };

  const handleRemove = async (video: VideoWithProgress) => {
    await ipcClient.library.removeVideo(video.id);
    await loadVideos();
  };

  const handleAddToPlaylist = async (playlistId: number) => {
    if (!playlistTarget) return;
    await ipcClient.playlists.addItem(playlistId, playlistTarget.id);
    setPlaylistTarget(null);
    showToast('Added to playlist');
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDrop(e)}
      className="flex h-full flex-col gap-5 overflow-hidden p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Video Library</h1>
          <p className="text-xs text-zinc-400">{videos.length} video(s) indexed</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusMessage && (
            <span className="rounded-md border border-accent-500/40 bg-accent-500/15 px-2.5 py-1 text-xs text-accent-300">
              {statusMessage}
            </span>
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-60 flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search videos..."
            className="h-9 w-full rounded-lg border border-zinc-800 bg-surface-900 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-accent-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as FilterMode)}
            aria-label="Filter videos"
            className="h-9 rounded-lg border border-zinc-800 bg-surface-900 px-2.5 text-xs text-zinc-200"
          >
            <option value="all">All Videos</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="unwatched">Unwatched</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortField)}
            aria-label="Sort videos"
            className="h-9 rounded-lg border border-zinc-800 bg-surface-900 px-2.5 text-xs text-zinc-200"
          >
            <option value="created_at">Date Added</option>
            <option value="last_watched">Last Watched</option>
            <option value="title">Title (A-Z)</option>
            <option value="duration">Duration</option>
          </select>

          <div className="flex overflow-hidden rounded-lg border border-zinc-800 bg-surface-900">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-2 ${viewMode === 'grid' ? 'bg-accent-500/20 text-accent-400' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`p-2 ${viewMode === 'list' ? 'bg-accent-500/20 text-accent-400' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {videos.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-surface-900/40 text-center">
            <Film className="h-10 w-10 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-300">No videos found</p>
            <p className="mt-1 text-xs text-zinc-500">
              Import video files or a folder, or drop videos anywhere here.
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {videos.map((video) => (
              <MediaCard
                key={video.id}
                video={video}
                onPlay={(v) => void handlePlay(v)}
                onRestart={(v) => void handleRestart(v)}
                onAddToPlaylist={(v) => setPlaylistTarget(v)}
                onRemove={(v) => void handleRemove(v)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {videos.map((video) => {
              const hasProgress = video.lastPosition > 1 && !video.completed;
              return (
                <div
                  key={video.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-surface-900 px-4 py-3 hover:border-zinc-700"
                >
                  <button
                    type="button"
                    onClick={() => void handlePlay(video)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <Play className="h-4 w-4 shrink-0 text-accent-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">{video.title}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {formatBytes(video.fileSize)}
                        {video.duration > 0 && ` • ${formatDuration(video.duration)}`}
                        {hasProgress && ` • Resume at ${formatDuration(video.lastPosition)}`}
                        {video.completed && ' • Watched'}
                      </p>
                    </div>
                  </button>
                  <div className="ml-3 flex items-center gap-1">
                    {(hasProgress || video.completed) && (
                      <button
                        type="button"
                        onClick={() => void handleRestart(video)}
                        title="Start from beginning"
                        className="rounded p-1.5 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPlaylistTarget(video)}
                      title="Add to playlist"
                      className="rounded p-1.5 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemove(video)}
                      title="Remove from library"
                      className="rounded p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {playlistTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-surface-900 p-5 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100">Add to Playlist</h3>
            <p className="mt-1 truncate text-xs text-zinc-400">{playlistTarget.title}</p>

            <div className="mt-4 max-h-56 space-y-1.5 overflow-y-auto">
              {playlists.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No playlists yet. Create one in the Playlists tab first.
                </p>
              ) : (
                playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => void handleAddToPlaylist(pl.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-surface-850 px-3 py-2 text-left text-sm text-zinc-200 hover:border-accent-500/50 hover:bg-surface-800"
                  >
                    <span className="truncate">{pl.name}</span>
                    <span className="text-xs text-zinc-500">{pl.itemCount} items</span>
                  </button>
                ))
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setPlaylistTarget(null)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-surface-800"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

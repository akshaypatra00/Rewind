import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListVideo,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PlaylistItemRecord,
  PlaylistRecord,
  VideoWithProgress,
} from '@shared/types/library';
import { ipcClient } from '@/services/ipcClient';
import { usePlayerStore } from '@/store/usePlayerStore';
import { formatDuration, videoToSelectedMedia } from '@/utils/format';

export function PlaylistsPage() {
  const openQueue = usePlayerStore((s) => s.openQueue);

  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [items, setItems] = useState<PlaylistItemRecord[]>([]);
  const [newName, setNewName] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [libraryVideos, setLibraryVideos] = useState<VideoWithProgress[]>([]);

  const loadPlaylists = useCallback(async () => {
    const list = await ipcClient.playlists.list();
    setPlaylists(list);
    if (list.length > 0 && (selectedId === null || !list.some((p) => p.id === selectedId))) {
      setSelectedId(list[0]!.id);
    } else if (list.length === 0) {
      setSelectedId(null);
      setItems([]);
    }
  }, [selectedId]);

  const loadItems = useCallback(async (playlistId: number | null) => {
    if (playlistId === null) {
      setItems([]);
      return;
    }
    const list = await ipcClient.playlists.getItems(playlistId);
    setItems(list);
  }, []);

  useEffect(() => {
    void loadPlaylists();
  }, [loadPlaylists]);

  useEffect(() => {
    void loadItems(selectedId);
  }, [loadItems, selectedId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = await ipcClient.playlists.create(trimmed);
    setNewName('');
    setSelectedId(created.id);
    await loadPlaylists();
  };

  const handleDeletePlaylist = async (id: number) => {
    await ipcClient.playlists.delete(id);
    await loadPlaylists();
  };

  const handleMoveItem = async (index: number, direction: -1 | 1) => {
    if (selectedId === null) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;

    const copy = [...items];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved!);
    setItems(copy);

    await ipcClient.playlists.reorderItems(
      selectedId,
      copy.map((item) => item.videoId),
    );
  };

  const handleRemoveItem = async (videoId: number) => {
    if (selectedId === null) return;
    await ipcClient.playlists.removeItem(selectedId, videoId);
    await loadItems(selectedId);
    await loadPlaylists();
  };

  const handleOpenAddModal = async () => {
    const all = await ipcClient.library.listVideos({ sortBy: 'title', sortOrder: 'asc' });
    setLibraryVideos(all);
    setShowAddModal(true);
  };

  const handleAddVideo = async (videoId: number) => {
    if (selectedId === null) return;
    await ipcClient.playlists.addItem(selectedId, videoId);
    await loadItems(selectedId);
    await loadPlaylists();
  };

  const handlePlayAll = async (startIndex = 0) => {
    if (items.length === 0) return;
    await openQueue(
      items.map((item) => videoToSelectedMedia(item.video)),
      startIndex,
    );
  };

  const selectedPlaylist = playlists.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="flex h-full gap-6 overflow-hidden p-6">
      <div className="flex w-64 shrink-0 flex-col gap-4 border-r border-zinc-800/80 pr-5">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Playlists</h1>
          <p className="text-xs text-zinc-400">{playlists.length} playlist(s)</p>
        </div>

        <form onSubmit={(e) => void handleCreate(e)} className="flex gap-1.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist..."
            className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-surface-900 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-accent-500 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Create playlist"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-600 text-white hover:bg-accent-500"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {playlists.map((pl) => {
            const active = pl.id === selectedId;
            return (
              <div
                key={pl.id}
                className={`group flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                  active
                    ? 'bg-accent-500/15 text-accent-300'
                    : 'text-zinc-300 hover:bg-surface-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(pl.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-medium">{pl.name}</p>
                  <p className="text-[11px] text-zinc-500">{pl.itemCount} items</p>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeletePlaylist(pl.id)}
                  title="Delete playlist"
                  className="ml-2 rounded p-1 text-zinc-500 opacity-0 hover:bg-red-500/15 hover:text-red-400 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-hidden">
        {selectedPlaylist ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-zinc-100">{selectedPlaylist.name}</h2>
                <p className="text-xs text-zinc-400">{items.length} item(s)</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenAddModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-surface-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-surface-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Media
                </button>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handlePlayAll(0)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent-600 px-3 py-2 text-xs font-medium text-white hover:bg-accent-500"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play All
                  </button>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {items.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-surface-900/40 text-center">
                  <ListVideo className="h-10 w-10 text-zinc-600" />
                  <p className="mt-3 text-sm font-medium text-zinc-300">Playlist is empty</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Click &quot;Add Media&quot; to add videos or audio from your library.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-surface-900 px-4 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => void handlePlayAll(idx)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span className="w-5 text-xs tabular-nums text-zinc-500">{idx + 1}</span>
                        <Play className="h-3.5 w-3.5 shrink-0 text-accent-400" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {item.video.title}
                          </p>
                          {item.video.duration > 0 && (
                            <p className="text-xs text-zinc-500">
                              {formatDuration(item.video.duration)}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveItem(idx, -1)}
                          title="Move up"
                          className="rounded p-1 text-zinc-400 hover:bg-surface-800 disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === items.length - 1}
                          onClick={() => void handleMoveItem(idx, 1)}
                          title="Move down"
                          className="rounded p-1 text-zinc-400 hover:bg-surface-800 disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveItem(item.videoId)}
                          title="Remove from playlist"
                          className="rounded p-1 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <ListVideo className="h-12 w-12 text-zinc-700" />
            <p className="mt-3 text-sm font-medium text-zinc-300">No playlist selected</p>
            <p className="mt-1 text-xs text-zinc-500">Create a playlist on the left to get started.</p>
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[75vh] w-full max-w-md flex-col rounded-xl border border-zinc-800 bg-surface-900 p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">Add Media to Playlist</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded p-1 text-zinc-400 hover:bg-surface-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {libraryVideos.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No media in library yet. Import files first.
                </p>
              ) : (
                libraryVideos.map((v) => {
                  const alreadyIn = items.some((i) => i.videoId === v.id);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={alreadyIn}
                      onClick={() => void handleAddVideo(v.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-surface-850 px-3 py-2 text-left text-xs text-zinc-200 hover:border-accent-500/50 disabled:opacity-40"
                    >
                      <span className="truncate">{v.title}</span>
                      <span className="ml-2 shrink-0 text-zinc-500">
                        {alreadyIn ? 'Added' : '+ Add'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

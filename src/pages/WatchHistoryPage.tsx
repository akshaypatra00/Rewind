import { useCallback, useEffect, useState } from 'react';
import { Clock, Film, History, Music, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { WatchHistoryEntry } from '@shared/types/library';
import { ipcClient } from '@/services/ipcClient';
import { usePlayerStore } from '@/store/usePlayerStore';
import { formatDuration, formatRelativeTime, videoToSelectedMedia } from '@/utils/format';

export function WatchHistoryPage() {
  const openMedia = usePlayerStore((s) => s.openMedia);
  const [entries, setEntries] = useState<WatchHistoryEntry[]>([]);

  const loadHistory = useCallback(async () => {
    const list = await ipcClient.history.list();
    setEntries(list);
  }, []);

  useEffect(() => {
    void loadHistory();
    return ipcClient.library.onUpdated(() => {
      void loadHistory();
    });
  }, [loadHistory]);

  const handleDelete = async (id: number) => {
    await ipcClient.history.deleteEntry(id);
    await loadHistory();
  };

  const handleClearAll = async () => {
    await ipcClient.history.clear();
    await loadHistory();
  };

  return (
    <div className="flex h-full flex-col gap-5 overflow-hidden p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Watch History</h1>
          <p className="text-xs text-zinc-400">{entries.length} recorded playback session(s)</p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={() => void handleClearAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {entries.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-surface-900/40 text-center">
            <History className="h-10 w-10 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-300">No watch history</p>
            <p className="mt-1 text-xs text-zinc-500">
              Files you play will appear here with timestamps and watch duration.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((entry) => {
              const v = entry.video;
              const pct =
                v.duration > 0 ? Math.min(100, Math.round((v.lastPosition / v.duration) * 100)) : 0;

              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800/80 bg-surface-900 p-3.5 hover:border-zinc-700"
                >
                  <button
                    type="button"
                    onClick={() => void openMedia(videoToSelectedMedia(v))}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-850 text-accent-400">
                      {v.mediaKind === 'audio' ? (
                        <Music className="h-5 w-5 text-sky-400" />
                      ) : (
                        <Film className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-100">{v.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatRelativeTime(entry.lastWatchedAt)}
                        </span>
                        <span>Watched {formatDuration(entry.watchDuration)}</span>
                        {v.duration > 0 && (
                          <span>
                            {v.completed
                              ? 'Completed'
                              : `Stopped at ${formatDuration(v.lastPosition)} / ${formatDuration(v.duration)} (${pct}%)`}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openMedia(videoToSelectedMedia(v))}
                      title="Reopen & resume"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-surface-850 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-surface-800"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await ipcClient.library.resetProgress(v.id);
                        await openMedia(videoToSelectedMedia(v), 0);
                      }}
                      title="Restart from beginning"
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(entry.id)}
                      title="Remove entry"
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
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
    </div>
  );
}

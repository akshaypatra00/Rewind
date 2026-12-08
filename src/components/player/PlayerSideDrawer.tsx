import { useEffect, useState } from 'react';
import { Info, ListMusic, Play, X } from 'lucide-react';
import type { MediaTechnicalInfo } from '@native/playback-engine/PlaybackEngine';
import { ipcClient } from '@/services/ipcClient';
import { usePlayerStore } from '@/store/usePlayerStore';
import { formatDuration } from '@/utils/format';

interface PlayerSideDrawerProps {
  mode: 'queue' | 'info';
  onClose: () => void;
}

export function PlayerSideDrawer({ mode, onClose }: PlayerSideDrawerProps) {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const [info, setInfo] = useState<MediaTechnicalInfo | null>(null);

  useEffect(() => {
    if (mode !== 'info') return;
    void ipcClient.player.getMediaInfo().then(setInfo);
  }, [mode]);

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l border-zinc-800/80 bg-surface-950 p-4 text-xs">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
          {mode === 'queue' ? (
            <>
              <ListMusic className="h-4 w-4 text-accent-400" />
              Playback Queue ({queue.length})
            </>
          ) : (
            <>
              <Info className="h-4 w-4 text-accent-400" />
              Media Information
            </>
          )}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mode === 'queue' ? (
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {queue.map((item, idx) => {
            const active = idx === queueIndex;
            return (
              <button
                key={`${item.path}-${idx}`}
                type="button"
                onClick={() => void jumpToQueueIndex(idx)}
                className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-accent-500/50 bg-accent-500/15 text-accent-200'
                    : 'border-zinc-800/70 bg-surface-900 text-zinc-300 hover:bg-surface-800'
                }`}
              >
                <span className="w-4 shrink-0 text-[11px] text-zinc-500">{idx + 1}</span>
                {active && <Play className="h-3 w-3 shrink-0 fill-current text-accent-400" />}
                <span className="truncate font-medium">{item.name}</span>
              </button>
            );
          })}
        </div>
      ) : info ? (
        <dl className="space-y-2.5 overflow-y-auto pr-1">
          <div>
            <dt className="text-zinc-500">File Path</dt>
            <dd className="mt-0.5 break-all text-zinc-200">{info.filePath ?? '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Container</dt>
            <dd className="text-zinc-200">{info.fileFormat ?? '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Duration</dt>
            <dd className="text-zinc-200">{formatDuration(info.durationSeconds)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Resolution</dt>
            <dd className="text-zinc-200">
              {info.width && info.height ? `${info.width} × ${info.height}` : '—'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Frame Rate</dt>
            <dd className="text-zinc-200">{info.fps ? `${info.fps.toFixed(2)} fps` : '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Video Codec</dt>
            <dd className="text-zinc-200">{info.videoCodec ?? '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Audio Codec</dt>
            <dd className="text-zinc-200">{info.audioCodec ?? '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Video Bitrate</dt>
            <dd className="text-zinc-200">
              {info.videoBitrate ? `${Math.round(info.videoBitrate / 1000)} kbps` : '—'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Audio Bitrate</dt>
            <dd className="text-zinc-200">
              {info.audioBitrate ? `${Math.round(info.audioBitrate / 1000)} kbps` : '—'}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-zinc-500">Loading stream metadata...</p>
      )}
    </aside>
  );
}

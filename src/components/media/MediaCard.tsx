import { CheckCircle2, Film, ListPlus, Music, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { VideoWithProgress } from '@shared/types/library';
import { formatDuration, getThumbnailUrl } from '@/utils/format';

interface MediaCardProps {
  video: VideoWithProgress;
  onPlay: (video: VideoWithProgress) => void;
  onRestart?: (video: VideoWithProgress) => void;
  onAddToPlaylist?: (video: VideoWithProgress) => void;
  onRemove?: (video: VideoWithProgress) => void;
}

export function MediaCard({
  video,
  onPlay,
  onRestart,
  onAddToPlaylist,
  onRemove,
}: MediaCardProps) {
  const thumbUrl = getThumbnailUrl(video.thumbnailPath);
  const progressPct =
    video.duration > 0 ? Math.min(100, Math.round((video.lastPosition / video.duration) * 100)) : 0;
  const hasProgress = video.lastPosition > 1 && !video.completed;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-zinc-800/80 bg-surface-900 transition-colors hover:border-zinc-700">
      <button
        type="button"
        onClick={() => onPlay(video)}
        className="relative aspect-video w-full overflow-hidden bg-surface-950 text-left"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={video.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-zinc-700">
            {video.mediaKind === 'audio' ? (
              <Music className="h-10 w-10" />
            ) : (
              <Film className="h-10 w-10" />
            )}
          </div>
        )}

        <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/40 group-hover:opacity-100">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-600 text-white shadow-lg">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {video.duration > 0 && (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-zinc-100">
            {formatDuration(video.duration)}
          </span>
        )}

        {video.completed && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur-sm">
            <CheckCircle2 className="h-3 w-3" />
            Watched
          </span>
        )}

        {hasProgress && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-zinc-800/90">
            <div
              className="h-full bg-accent-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </button>

      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <div>
          <h3 className="truncate text-sm font-medium text-zinc-100" title={video.title}>
            {video.title}
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            {hasProgress
              ? `Resume at ${formatDuration(video.lastPosition)}`
              : video.completed
                ? 'Completed'
                : 'Unwatched'}
          </p>
        </div>

        {(onRestart || onAddToPlaylist || onRemove) && (
          <div className="flex items-center justify-end gap-1 pt-1">
            {onRestart && (hasProgress || video.completed) && (
              <button
                type="button"
                onClick={() => onRestart(video)}
                title="Start from beginning"
                className="rounded p-1.5 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            {onAddToPlaylist && (
              <button
                type="button"
                onClick={() => onAddToPlaylist(video)}
                title="Add to playlist"
                className="rounded p-1.5 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
              >
                <ListPlus className="h-3.5 w-3.5" />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(video)}
                title="Remove from library"
                className="rounded p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

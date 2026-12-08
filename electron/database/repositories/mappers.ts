import type { MediaKind } from '@shared/types/media';
import type { VideoRecord, VideoWithProgress } from '@shared/types/library';

export interface RawVideoRow {
  id: number;
  file_path: string;
  file_hash: string | null;
  title: string;
  duration: number;
  file_size: number;
  thumbnail_path: string | null;
  media_kind: MediaKind;
  created_at: string;
  updated_at: string;
}

export interface RawVideoWithProgressRow extends RawVideoRow {
  last_position: number | null;
  completed: number | null;
  progress_updated_at: string | null;
}

export function mapVideoRow(row: RawVideoRow): VideoRecord {
  return {
    id: row.id,
    filePath: row.file_path,
    fileHash: row.file_hash,
    title: row.title,
    duration: row.duration,
    fileSize: row.file_size,
    thumbnailPath: row.thumbnail_path,
    mediaKind: row.media_kind,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapVideoWithProgressRow(row: RawVideoWithProgressRow): VideoWithProgress {
  return {
    ...mapVideoRow(row),
    lastPosition: row.last_position ?? 0,
    completed: Boolean(row.completed),
    progressUpdatedAt: row.progress_updated_at,
  };
}

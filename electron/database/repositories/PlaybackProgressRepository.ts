import type { PlaybackProgressRecord } from '@shared/types/library';
import type { RewindDatabase } from '../connection';

interface RawProgressRow {
  id: number;
  video_id: number;
  last_position: number;
  duration: number;
  completed: number;
  updated_at: string;
}

function mapProgressRow(row: RawProgressRow): PlaybackProgressRecord {
  return {
    id: row.id,
    videoId: row.video_id,
    lastPosition: row.last_position,
    duration: row.duration,
    completed: Boolean(row.completed),
    updatedAt: row.updated_at,
  };
}

export class PlaybackProgressRepository {
  constructor(private readonly db: RewindDatabase) {}

  public getByVideoId(videoId: number): PlaybackProgressRecord | null {
    const row = this.db
      .prepare('SELECT * FROM playback_progress WHERE video_id = ?')
      .get(videoId) as RawProgressRow | undefined;
    return row ? mapProgressRow(row) : null;
  }

  public upsertProgress(input: {
    videoId: number;
    lastPosition: number;
    duration: number;
    completed: boolean;
  }): PlaybackProgressRecord {
    const completedInt = input.completed ? 1 : 0;
    this.db
      .prepare(
        `INSERT INTO playback_progress (video_id, last_position, duration, completed, updated_at)
         VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         ON CONFLICT(video_id) DO UPDATE SET
           last_position = excluded.last_position,
           duration = CASE WHEN excluded.duration > 0 THEN excluded.duration ELSE playback_progress.duration END,
           completed = excluded.completed,
           updated_at = excluded.updated_at`,
      )
      .run(input.videoId, input.lastPosition, input.duration, completedInt);

    return this.getByVideoId(input.videoId)!;
  }

  public resetProgress(videoId: number): void {
    this.db
      .prepare(
        `UPDATE playback_progress
         SET last_position = 0,
             completed = 0,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE video_id = ?`,
      )
      .run(videoId);
  }
}

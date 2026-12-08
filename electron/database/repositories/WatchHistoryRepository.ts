import type { WatchHistoryEntry } from '@shared/types/library';
import type { RewindDatabase } from '../connection';
import { mapVideoWithProgressRow, type RawVideoWithProgressRow } from './mappers';

interface RawHistoryJoinedRow extends RawVideoWithProgressRow {
  history_id: number;
  history_video_id: number;
  started_at: string;
  last_watched_at: string;
  watch_duration: number;
}

export class WatchHistoryRepository {
  constructor(private readonly db: RewindDatabase) {}

  public createSession(videoId: number): number {
    const result = this.db
      .prepare(
        `INSERT INTO watch_history (video_id, started_at, last_watched_at, watch_duration)
         VALUES (?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 0)`,
      )
      .run(videoId);
    return Number(result.lastInsertRowid);
  }

  public addWatchDuration(sessionId: number, deltaSeconds: number): void {
    const safeDelta = Math.max(0, deltaSeconds);
    this.db
      .prepare(
        `UPDATE watch_history
         SET watch_duration = watch_duration + ?,
             last_watched_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(safeDelta, sessionId);
  }

  public listRecent(limit = 100): WatchHistoryEntry[] {
    const rows = this.db
      .prepare(
        `SELECT
           wh.id AS history_id,
           wh.video_id AS history_video_id,
           wh.started_at,
           wh.last_watched_at,
           wh.watch_duration,
           v.*,
           pp.last_position,
           pp.completed,
           pp.updated_at AS progress_updated_at
         FROM watch_history wh
         INNER JOIN videos v ON v.id = wh.video_id
         LEFT JOIN playback_progress pp ON pp.video_id = v.id
         ORDER BY wh.last_watched_at DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as RawHistoryJoinedRow[];

    return rows.map((row) => ({
      id: row.history_id,
      videoId: row.history_video_id,
      startedAt: row.started_at,
      lastWatchedAt: row.last_watched_at,
      watchDuration: row.watch_duration,
      video: mapVideoWithProgressRow(row),
    }));
  }

  public deleteEntry(id: number): void {
    this.db.prepare('DELETE FROM watch_history WHERE id = ?').run(id);
  }

  public clearAll(): void {
    this.db.prepare('DELETE FROM watch_history').run();
  }
}

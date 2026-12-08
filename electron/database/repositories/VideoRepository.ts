import type { MediaKind } from '@shared/types/media';
import type { VideoRecord, VideoWithProgress } from '@shared/types/library';
import type { RewindDatabase } from '../connection';
import {
  mapVideoRow,
  mapVideoWithProgressRow,
  type RawVideoRow,
  type RawVideoWithProgressRow,
} from './mappers';

export interface UpsertVideoInput {
  filePath: string;
  fileHash?: string | null;
  title: string;
  duration?: number;
  fileSize: number;
  thumbnailPath?: string | null;
  mediaKind: MediaKind;
}

export interface ListVideosQuery {
  mediaKind?: MediaKind;
  search?: string;
  filter?: 'all' | 'in_progress' | 'completed' | 'unwatched';
  sortBy?: 'title' | 'created_at' | 'duration' | 'last_watched';
  sortOrder?: 'asc' | 'desc';
}

const BASE_SELECT_WITH_PROGRESS = `
  SELECT
    v.*,
    pp.last_position,
    pp.completed,
    pp.updated_at AS progress_updated_at
  FROM videos v
  LEFT JOIN playback_progress pp ON pp.video_id = v.id
`;

export class VideoRepository {
  constructor(private readonly db: RewindDatabase) {}

  public upsert(input: UpsertVideoInput): VideoRecord {
    const existing = this.findByFilePath(input.filePath);
    if (existing) {
      this.db
        .prepare(
          `UPDATE videos
           SET title = ?,
               file_size = ?,
               media_kind = ?,
               file_hash = COALESCE(?, file_hash),
               duration = CASE WHEN ? > 0 THEN ? ELSE duration END,
               thumbnail_path = COALESCE(?, thumbnail_path),
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
        )
        .run(
          input.title,
          input.fileSize,
          input.mediaKind,
          input.fileHash ?? null,
          input.duration ?? 0,
          input.duration ?? 0,
          input.thumbnailPath ?? null,
          existing.id,
        );
      return this.findById(existing.id)!;
    }

    const result = this.db
      .prepare(
        `INSERT INTO videos (file_path, file_hash, title, duration, file_size, thumbnail_path, media_kind)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.filePath,
        input.fileHash ?? null,
        input.title,
        input.duration ?? 0,
        input.fileSize,
        input.thumbnailPath ?? null,
        input.mediaKind,
      );

    return this.findById(Number(result.lastInsertRowid))!;
  }

  public findById(id: number): VideoRecord | null {
    const row = this.db
      .prepare('SELECT * FROM videos WHERE id = ?')
      .get(id) as RawVideoRow | undefined;
    return row ? mapVideoRow(row) : null;
  }

  public findWithProgressById(id: number): VideoWithProgress | null {
    const row = this.db
      .prepare(`${BASE_SELECT_WITH_PROGRESS} WHERE v.id = ?`)
      .get(id) as RawVideoWithProgressRow | undefined;
    return row ? mapVideoWithProgressRow(row) : null;
  }

  public findByFilePath(filePath: string): VideoRecord | null {
    const row = this.db
      .prepare('SELECT * FROM videos WHERE file_path = ?')
      .get(filePath) as RawVideoRow | undefined;
    return row ? mapVideoRow(row) : null;
  }

  public findByFileHashAndSize(fileHash: string, fileSize: number): VideoRecord | null {
    const row = this.db
      .prepare('SELECT * FROM videos WHERE file_hash = ? AND file_size = ? LIMIT 1')
      .get(fileHash, fileSize) as RawVideoRow | undefined;
    return row ? mapVideoRow(row) : null;
  }

  public updateFilePath(id: number, newFilePath: string, newTitle?: string): void {
    this.db
      .prepare(
        `UPDATE videos
         SET file_path = ?,
             title = COALESCE(?, title),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(newFilePath, newTitle ?? null, id);
  }

  public updateMetadata(
    id: number,
    updates: { duration?: number; thumbnailPath?: string | null; fileHash?: string | null },
  ): void {
    this.db
      .prepare(
        `UPDATE videos
         SET duration = CASE WHEN ? > 0 THEN ? ELSE duration END,
             thumbnail_path = COALESCE(?, thumbnail_path),
             file_hash = COALESCE(?, file_hash),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(
        updates.duration ?? 0,
        updates.duration ?? 0,
        updates.thumbnailPath ?? null,
        updates.fileHash ?? null,
        id,
      );
  }

  public listWithProgress(query: ListVideosQuery = {}): VideoWithProgress[] {
    const whereClauses: string[] = [];
    const params: Array<string | number> = [];

    if (query.mediaKind) {
      whereClauses.push('v.media_kind = ?');
      params.push(query.mediaKind);
    }

    if (query.search && query.search.trim().length > 0) {
      whereClauses.push('(v.title LIKE ? OR v.file_path LIKE ?)');
      const pattern = `%${query.search.trim()}%`;
      params.push(pattern, pattern);
    }

    if (query.filter === 'in_progress') {
      whereClauses.push('COALESCE(pp.last_position, 0) > 0 AND COALESCE(pp.completed, 0) = 0');
    } else if (query.filter === 'completed') {
      whereClauses.push('COALESCE(pp.completed, 0) = 1');
    } else if (query.filter === 'unwatched') {
      whereClauses.push('COALESCE(pp.last_position, 0) = 0 AND COALESCE(pp.completed, 0) = 0');
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const dir = query.sortOrder === 'asc' ? 'ASC' : 'DESC';
    let orderSql = `v.created_at ${dir}`;
    switch (query.sortBy) {
      case 'title':
        orderSql = `v.title COLLATE NOCASE ${dir}`;
        break;
      case 'duration':
        orderSql = `v.duration ${dir}`;
        break;
      case 'last_watched':
        orderSql = `COALESCE(pp.updated_at, '') ${dir}, v.created_at DESC`;
        break;
      case 'created_at':
      default:
        orderSql = `v.created_at ${dir}`;
        break;
    }

    const sql = `${BASE_SELECT_WITH_PROGRESS} ${whereSql} ORDER BY ${orderSql}`;
    const rows = this.db.prepare(sql).all(...params) as unknown as RawVideoWithProgressRow[];
    return rows.map(mapVideoWithProgressRow);
  }

  public listContinueWatching(limit = 12): VideoWithProgress[] {
    const rows = this.db
      .prepare(
        `${BASE_SELECT_WITH_PROGRESS}
         WHERE COALESCE(pp.last_position, 0) > 1
           AND COALESCE(pp.completed, 0) = 0
         ORDER BY pp.updated_at DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as RawVideoWithProgressRow[];
    return rows.map(mapVideoWithProgressRow);
  }

  public listRecentlyAdded(limit = 12, mediaKind?: MediaKind): VideoWithProgress[] {
    const where = mediaKind ? 'WHERE v.media_kind = ?' : '';
    const params = mediaKind ? [mediaKind, limit] : [limit];
    const rows = this.db
      .prepare(
        `${BASE_SELECT_WITH_PROGRESS}
         ${where}
         ORDER BY v.created_at DESC
         LIMIT ?`,
      )
      .all(...params) as unknown as RawVideoWithProgressRow[];
    return rows.map(mapVideoWithProgressRow);
  }

  public deleteById(id: number): void {
    this.db.prepare('DELETE FROM videos WHERE id = ?').run(id);
  }
}

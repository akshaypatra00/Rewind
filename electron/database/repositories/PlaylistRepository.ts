import type { PlaylistItemRecord, PlaylistRecord } from '@shared/types/library';
import { runInTransaction, type RewindDatabase } from '../connection';
import { mapVideoWithProgressRow, type RawVideoWithProgressRow } from './mappers';

interface RawPlaylistRow {
  id: number;
  name: string;
  created_at: string;
  item_count: number;
}

interface RawPlaylistItemJoinedRow extends RawVideoWithProgressRow {
  item_id: number;
  playlist_id: number;
  item_video_id: number;
  position: number;
}

export class PlaylistRepository {
  constructor(private readonly db: RewindDatabase) {}

  public listPlaylists(): PlaylistRecord[] {
    const rows = this.db
      .prepare(
        `SELECT p.id, p.name, p.created_at, COUNT(pi.id) AS item_count
         FROM playlists p
         LEFT JOIN playlist_items pi ON pi.playlist_id = p.id
         GROUP BY p.id
         ORDER BY p.created_at DESC`,
      )
      .all() as unknown as RawPlaylistRow[];

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      itemCount: Number(row.item_count),
    }));
  }

  public createPlaylist(name: string): PlaylistRecord {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Playlist name cannot be empty');
    }
    const result = this.db
      .prepare('INSERT INTO playlists (name) VALUES (?)')
      .run(trimmed);

    const id = Number(result.lastInsertRowid);
    const row = this.db
      .prepare('SELECT id, name, created_at, 0 AS item_count FROM playlists WHERE id = ?')
      .get(id) as unknown as RawPlaylistRow;

    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      itemCount: 0,
    };
  }

  public renamePlaylist(id: number, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Playlist name cannot be empty');
    }
    this.db.prepare('UPDATE playlists SET name = ? WHERE id = ?').run(trimmed, id);
  }

  public deletePlaylist(id: number): void {
    this.db.prepare('DELETE FROM playlists WHERE id = ?').run(id);
  }

  public getItems(playlistId: number): PlaylistItemRecord[] {
    const rows = this.db
      .prepare(
        `SELECT
           pi.id AS item_id,
           pi.playlist_id,
           pi.video_id AS item_video_id,
           pi.position,
           v.*,
           pp.last_position,
           pp.completed,
           pp.updated_at AS progress_updated_at
         FROM playlist_items pi
         INNER JOIN videos v ON v.id = pi.video_id
         LEFT JOIN playback_progress pp ON pp.video_id = v.id
         WHERE pi.playlist_id = ?
         ORDER BY pi.position ASC`,
      )
      .all(playlistId) as unknown as RawPlaylistItemJoinedRow[];

    return rows.map((row) => ({
      id: row.item_id,
      playlistId: row.playlist_id,
      videoId: row.item_video_id,
      position: row.position,
      video: mapVideoWithProgressRow(row),
    }));
  }

  public addItem(playlistId: number, videoId: number): void {
    const maxRow = this.db
      .prepare('SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_items WHERE playlist_id = ?')
      .get(playlistId) as { max_pos: number };
    const nextPos = Number(maxRow.max_pos) + 1;

    this.db
      .prepare(
        `INSERT INTO playlist_items (playlist_id, video_id, position)
         VALUES (?, ?, ?)
         ON CONFLICT(playlist_id, video_id) DO NOTHING`,
      )
      .run(playlistId, videoId, nextPos);
  }

  public removeItem(playlistId: number, videoId: number): void {
    runInTransaction(this.db, () => {
      this.db
        .prepare('DELETE FROM playlist_items WHERE playlist_id = ? AND video_id = ?')
        .run(playlistId, videoId);

      const remaining = this.db
        .prepare('SELECT id FROM playlist_items WHERE playlist_id = ? ORDER BY position ASC')
        .all(playlistId) as Array<{ id: number }>;

      const updateStmt = this.db.prepare('UPDATE playlist_items SET position = ? WHERE id = ?');
      remaining.forEach((row, index) => {
        updateStmt.run(index, row.id);
      });
    });
  }

  public reorderItems(playlistId: number, orderedVideoIds: number[]): void {
    runInTransaction(this.db, () => {
      const updateStmt = this.db.prepare(
        'UPDATE playlist_items SET position = ? WHERE playlist_id = ? AND video_id = ?',
      );
      orderedVideoIds.forEach((videoId, index) => {
        updateStmt.run(index, playlistId, videoId);
      });
    });
  }
}

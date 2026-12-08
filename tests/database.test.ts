import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, runInTransaction, type RewindDatabase } from '../electron/database/connection';
import { runMigrations } from '../electron/database/migrations';
import { VideoRepository } from '../electron/database/repositories/VideoRepository';
import { PlaybackProgressRepository } from '../electron/database/repositories/PlaybackProgressRepository';
import { WatchHistoryRepository } from '../electron/database/repositories/WatchHistoryRepository';
import { PlaylistRepository } from '../electron/database/repositories/PlaylistRepository';
import { SettingsRepository } from '../electron/database/repositories/SettingsRepository';
import { DEFAULT_APP_SETTINGS } from '../shared/types/library';

describe('Phase 3 SQLite database and repositories', () => {
  let tempDir: string;
  let db: RewindDatabase;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rewind-db-test-'));
    db = openDatabase(path.join(tempDir, 'rewind.db'));
    runMigrations(db);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('runs migrations idempotently and supports atomic rollback on error', () => {
    // Re-running migrations should not fail.
    runMigrations(db);

    const videoRepo = new VideoRepository(db);
    expect(() =>
      runInTransaction(db, () => {
        videoRepo.upsert({
          filePath: 'C:\\Movies\\rollback-test.mp4',
          title: 'Rollback Test',
          fileSize: 1024,
          mediaKind: 'video',
        });
        throw new Error('Simulated crash');
      }),
    ).toThrow('Simulated crash');

    expect(videoRepo.findByFilePath('C:\\Movies\\rollback-test.mp4')).toBeNull();
  });

  it('tracks videos, playback progress, continue watching, and watch history', () => {
    const videoRepo = new VideoRepository(db);
    const progressRepo = new PlaybackProgressRepository(db);
    const historyRepo = new WatchHistoryRepository(db);

    const video = videoRepo.upsert({
      filePath: 'C:\\Movies\\inception.mkv',
      fileHash: 'abc123',
      title: 'Inception',
      duration: 7200,
      fileSize: 4_000_000_000,
      mediaKind: 'video',
    });

    progressRepo.upsertProgress({
      videoId: video.id,
      lastPosition: 1850,
      duration: 7200,
      completed: false,
    });

    const continueList = videoRepo.listContinueWatching(10);
    expect(continueList).toHaveLength(1);
    expect(continueList[0]?.lastPosition).toBe(1850);
    expect(continueList[0]?.completed).toBe(false);

    // Mark completed -> removed from Continue Watching, preserved in history
    progressRepo.upsertProgress({
      videoId: video.id,
      lastPosition: 6900,
      duration: 7200,
      completed: true,
    });

    expect(videoRepo.listContinueWatching(10)).toHaveLength(0);

    const sessionId = historyRepo.createSession(video.id);
    historyRepo.addWatchDuration(sessionId, 120);
    const history = historyRepo.listRecent(10);
    expect(history).toHaveLength(1);
    expect(history[0]?.watchDuration).toBe(120);
    expect(history[0]?.video.completed).toBe(true);
  });

  it('manages playlists, ordering, and settings persistence', () => {
    const videoRepo = new VideoRepository(db);
    const playlistRepo = new PlaylistRepository(db);
    const settingsRepo = new SettingsRepository(db);

    const v1 = videoRepo.upsert({
      filePath: 'C:\\Movies\\one.mp4',
      title: 'One',
      fileSize: 100,
      mediaKind: 'video',
    });
    const v2 = videoRepo.upsert({
      filePath: 'C:\\Movies\\two.mp4',
      title: 'Two',
      fileSize: 200,
      mediaKind: 'video',
    });

    const playlist = playlistRepo.createPlaylist('Favorites');
    playlistRepo.addItem(playlist.id, v1.id);
    playlistRepo.addItem(playlist.id, v2.id);

    let items = playlistRepo.getItems(playlist.id);
    expect(items.map((i) => i.videoId)).toEqual([v1.id, v2.id]);

    playlistRepo.reorderItems(playlist.id, [v2.id, v1.id]);
    items = playlistRepo.getItems(playlist.id);
    expect(items.map((i) => i.videoId)).toEqual([v2.id, v1.id]);

    expect(settingsRepo.getAll()).toEqual(DEFAULT_APP_SETTINGS);
    const updated = settingsRepo.setMany({ defaultSpeed: 1.5, resumeBehavior: 'ask' });
    expect(updated.defaultSpeed).toBe(1.5);
    expect(updated.resumeBehavior).toBe('ask');
  });
});

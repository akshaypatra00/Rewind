import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type RewindDatabase } from '../electron/database/connection';
import { runMigrations } from '../electron/database/migrations';
import { PlaybackMemoryService } from '../electron/main/services/playbackMemoryService';

describe('Phase 4 playback memory and fingerprint matching', () => {
  let tempDir: string;
  let db: RewindDatabase;
  let memory: PlaybackMemoryService;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rewind-mem-test-'));
    db = openDatabase(path.join(tempDir, 'rewind.db'));
    runMigrations(db);
    memory = new PlaybackMemoryService(db);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('resumes unfinished videos and marks completed at >= 95%', async () => {
    const samplePath = path.join(tempDir, 'movie.mp4');
    fs.writeFileSync(samplePath, Buffer.alloc(1024, 7));

    // First open: starts from 0
    const first = await memory.preparePlayback(samplePath, 'video');
    expect(first.startPositionSeconds).toBe(0);
    expect(first.resumedFromSeconds).toBeNull();

    // Save progress at 45s out of 100s
    memory.saveProgress(first.video.id, first.historySessionId, 45, 100, 12);

    // Reopen: resumes from 45s
    const second = await memory.preparePlayback(samplePath, 'video');
    expect(second.startPositionSeconds).toBe(45);
    expect(second.resumedFromSeconds).toBe(45);
    expect(second.wasCompleted).toBe(false);

    // Save progress at 96s out of 100s (>= 95%) -> completed
    memory.saveProgress(second.video.id, second.historySessionId, 96, 100, 51);

    // Reopen completed video: starts from 0
    const third = await memory.preparePlayback(samplePath, 'video');
    expect(third.startPositionSeconds).toBe(0);
    expect(third.wasCompleted).toBe(true);
  });

  it('matches renamed or moved files using file fingerprint', async () => {
    const originalPath = path.join(tempDir, 'original-name.mkv');
    const content = Buffer.alloc(256 * 1024);
    content.write('REWIND-FINGERPRINT-TEST', 0);
    content.write('MIDDLE-MARKER', 128 * 1024);
    content.write('END-MARKER', 256 * 1024 - 16);
    fs.writeFileSync(originalPath, content);

    const first = await memory.preparePlayback(originalPath, 'video');
    memory.saveProgress(first.video.id, first.historySessionId, 312, 1200, 30);

    // Move/rename file
    const movedPath = path.join(tempDir, 'renamed-movie.mkv');
    fs.renameSync(originalPath, movedPath);

    const reopened = await memory.preparePlayback(movedPath, 'video');
    expect(reopened.video.id).toBe(first.video.id);
    expect(reopened.startPositionSeconds).toBe(312);
    expect(reopened.video.filePath).toBe(path.resolve(movedPath));
  });
});

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadFileRequestSchema,
  seekRequestSchema,
  setSpeedRequestSchema,
  setSubtitleTrackRequestSchema,
  setViewportRequestSchema,
  setVolumeRequestSchema,
} from '../shared/contracts/ipc';
import { MpvIpcClient } from '../native/playback-engine/MpvIpcClient';
import {
  mapMpvTrackList,
  resolveMpvBinaryPath,
} from '../native/playback-engine/MpvPlaybackEngine';

describe('Phase 2 playback contracts and mpv engine', () => {
  it('validates playback IPC schemas and rejects out-of-range inputs', () => {
    expect(loadFileRequestSchema.safeParse({ filePath: 'C:\\video.mp4' }).success).toBe(true);
    expect(loadFileRequestSchema.safeParse({ filePath: '' }).success).toBe(false);

    expect(seekRequestSchema.safeParse({ positionSeconds: 12.5 }).success).toBe(true);
    expect(seekRequestSchema.safeParse({ positionSeconds: -1 }).success).toBe(false);

    expect(setVolumeRequestSchema.safeParse({ volume: 80 }).success).toBe(true);
    expect(setVolumeRequestSchema.safeParse({ volume: 200 }).success).toBe(false);

    expect(setSpeedRequestSchema.safeParse({ speed: 1.5 }).success).toBe(true);
    expect(setSpeedRequestSchema.safeParse({ speed: 10 }).success).toBe(false);

    expect(setSubtitleTrackRequestSchema.safeParse({ trackId: null }).success).toBe(true);
    expect(setSubtitleTrackRequestSchema.safeParse({ trackId: 2 }).success).toBe(true);

    expect(
      setViewportRequestSchema.safeParse({
        bounds: { x: 0, y: 40, width: 1280, height: 680 },
      }).success,
    ).toBe(true);
    expect(setViewportRequestSchema.safeParse({ bounds: null }).success).toBe(true);
  });

  it('maps mpv track-list entries into MediaTrack objects', () => {
    const mapped = mapMpvTrackList([
      { id: 1, type: 'video', codec: 'h264', selected: true },
      { id: 2, type: 'audio', title: 'English', lang: 'eng', codec: 'aac', selected: true },
      { id: 3, type: 'sub', lang: 'eng', external: true, selected: false },
      { id: 'bad', type: 'audio' },
    ]);

    expect(mapped).toHaveLength(3);
    expect(mapped[1]).toEqual({
      id: 2,
      type: 'audio',
      title: 'English',
      language: 'eng',
      codec: 'aac',
      selected: true,
      external: false,
    });
    expect(mapped[2]?.external).toBe(true);
  });

  it('resolves bundled mpv.exe binary', () => {
    const mpvPath = resolveMpvBinaryPath();
    expect(fs.existsSync(mpvPath)).toBe(true);
    expect(path.basename(mpvPath).toLowerCase()).toBe('mpv.exe');
  });

  it('connects to real mpv.exe over Windows named pipe IPC and executes commands', async () => {
    const mpvPath = resolveMpvBinaryPath();
    const pipePath = `\\\\.\\pipe\\rewind-test-${process.pid}-${Date.now()}`;
    const child = spawn(
      mpvPath,
      [
        `--input-ipc-server=${pipePath}`,
        '--idle=yes',
        '--vo=null',
        '--ao=null',
        '--no-terminal',
        '--no-config',
      ],
      { stdio: 'ignore', windowsHide: true },
    );

    const ipc = new MpvIpcClient();
    try {
      await ipc.connect(pipePath, 5000);
      await ipc.command(['set_property', 'volume', 65]);
      const volume = await ipc.command<number>(['get_property', 'volume']);
      expect(volume).toBe(65);
      await ipc.command(['quit']);
    } finally {
      ipc.dispose();
      if (!child.killed) {
        child.kill();
      }
      void os.tmpdir();
    }
  });
});

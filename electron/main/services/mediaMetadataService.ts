import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { resolveMpvBinaryPath } from '@native/playback-engine/MpvPlaybackEngine';
import { MpvIpcClient } from '@native/playback-engine/MpvIpcClient';

export interface MediaProbeResult {
  durationSeconds: number;
  thumbnailPath: string | null;
}

export class MediaMetadataService {
  private readonly thumbnailDir: string;

  constructor(userDataPath: string) {
    this.thumbnailDir = path.join(userDataPath, 'thumbnails');
    if (!fs.existsSync(this.thumbnailDir)) {
      fs.mkdirSync(this.thumbnailDir, { recursive: true });
    }
  }

  public async extractThumbnail(videoId: number, filePath: string): Promise<string | null> {
    const outFile = path.join(this.thumbnailDir, `video-${videoId}.jpg`);
    if (fs.existsSync(outFile)) {
      return outFile;
    }

    const tempDir = path.join(this.thumbnailDir, `tmp-${videoId}-${Date.now()}`);
    await fsp.mkdir(tempDir, { recursive: true });

    try {
      const mpvPath = resolveMpvBinaryPath();
      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          mpvPath,
          [
            '--no-config',
            '--no-terminal',
            '--ao=null',
            '--no-audio',
            '--no-sub',
            '--vo=image',
            '--vo-image-format=jpg',
            '--vo-image-jpeg-quality=82',
            `--vo-image-outdir=${tempDir}`,
            '--vf=scale=480:-2',
            '--frames=1',
            '--start=12%',
            filePath,
          ],
          { stdio: 'ignore', windowsHide: true },
        );

        const timeout = setTimeout(() => {
          child.kill();
          reject(new Error('Thumbnail generation timed out'));
        }, 10000);

        child.once('error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
        child.once('exit', () => {
          clearTimeout(timeout);
          resolve();
        });
      });

      const files = await fsp.readdir(tempDir);
      const jpg = files.find((f) => f.toLowerCase().endsWith('.jpg'));
      if (!jpg) {
        return null;
      }

      await fsp.copyFile(path.join(tempDir, jpg), outFile);
      return outFile;
    } catch {
      return null;
    } finally {
      await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  public async probeDuration(filePath: string): Promise<number> {
    const mpvPath = resolveMpvBinaryPath();
    const pipePath = `\\\\.\\pipe\\rewind-probe-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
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
      await ipc.connect(pipePath, 4000);
      await ipc.command(['loadfile', filePath, 'replace']);

      for (let i = 0; i < 20; i += 1) {
        const duration = await ipc.command<number | null>(['get_property', 'duration']).catch(() => null);
        if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
          return duration;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      return 0;
    } catch {
      return 0;
    } finally {
      await ipc.command(['quit']).catch(() => undefined);
      ipc.dispose();
      if (!child.killed) {
        child.kill();
      }
    }
  }
}

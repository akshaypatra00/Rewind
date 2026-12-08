import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  openMediaDialogRequestSchema,
  validatePathsRequestSchema,
} from '../shared/contracts/ipc';
import {
  classifyMediaExtension,
  validateMediaFilePaths,
} from '../electron/main/services/mediaFileValidator';

describe('IPC contracts and media path validation', () => {
  it('accepts valid openMediaDialog payloads and rejects malformed types', () => {
    expect(openMediaDialogRequestSchema.safeParse(undefined).success).toBe(true);
    expect(openMediaDialogRequestSchema.safeParse({ allowMultiple: true }).success).toBe(true);
    expect(openMediaDialogRequestSchema.safeParse({ allowMultiple: 'yes' }).success).toBe(false);
  });

  it('rejects empty path arrays in validatePathsRequestSchema', () => {
    expect(validatePathsRequestSchema.safeParse({ paths: [] }).success).toBe(false);
    expect(validatePathsRequestSchema.safeParse({ paths: ['C:\\video.mp4'] }).success).toBe(true);
  });

  it('classifies supported video and audio extensions accurately', () => {
    expect(classifyMediaExtension('.MP4')).toBe('video');
    expect(classifyMediaExtension('.mkv')).toBe('video');
    expect(classifyMediaExtension('.flac')).toBe('audio');
    expect(classifyMediaExtension('.txt')).toBeNull();
  });

  it('filters non-existent files and unsupported extensions while deduplicating valid files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rewind-test-'));
    const mp4Path = path.join(tmpDir, 'sample.mp4');
    const txtPath = path.join(tmpDir, 'notes.txt');

    fs.writeFileSync(mp4Path, Buffer.from([0x00, 0x01, 0x02]));
    fs.writeFileSync(txtPath, 'hello');

    try {
      const validated = validateMediaFilePaths([
        mp4Path,
        mp4Path,
        txtPath,
        path.join(tmpDir, 'missing.mkv'),
      ]);

      expect(validated).toHaveLength(1);
      expect(validated[0]?.name).toBe('sample.mp4');
      expect(validated[0]?.kind).toBe('video');
      expect(validated[0]?.sizeBytes).toBe(3);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

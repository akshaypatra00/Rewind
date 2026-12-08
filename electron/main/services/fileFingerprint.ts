import crypto from 'node:crypto';
import fs from 'node:fs/promises';

const CHUNK_SIZE = 64 * 1024; // 64 KB

/**
 * Computes a fast partial SHA-256 fingerprint using file size plus the first,
 * middle, and last 64 KB chunks so large media files can be matched quickly
 * across renames or moves without reading gigabytes of data.
 */
export async function computeFileFingerprint(filePath: string): Promise<string> {
  const handle = await fs.open(filePath, 'r');
  try {
    const stat = await handle.stat();
    const size = stat.size;
    const hash = crypto.createHash('sha256');
    hash.update(String(size));

    if (size <= CHUNK_SIZE * 3) {
      const buffer = Buffer.alloc(size);
      if (size > 0) {
        await handle.read(buffer, 0, size, 0);
        hash.update(buffer);
      }
      return hash.digest('hex');
    }

    const buffer = Buffer.alloc(CHUNK_SIZE);
    const offsets = [0, Math.floor((size - CHUNK_SIZE) / 2), size - CHUNK_SIZE];
    for (const offset of offsets) {
      const { bytesRead } = await handle.read(buffer, 0, CHUNK_SIZE, offset);
      if (bytesRead > 0) {
        hash.update(buffer.subarray(0, bytesRead));
      }
    }

    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}

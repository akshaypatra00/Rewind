import fs from 'node:fs';
import path from 'node:path';
import {
  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_VIDEO_EXTENSIONS,
} from '@shared/constants/channels';
import type { MediaKind, SelectedMediaFile } from '@shared/types/media';

const videoExtSet = new Set<string>(SUPPORTED_VIDEO_EXTENSIONS);
const audioExtSet = new Set<string>(SUPPORTED_AUDIO_EXTENSIONS);

export function classifyMediaExtension(ext: string): MediaKind | null {
  const normalized = ext.toLowerCase();
  if (videoExtSet.has(normalized)) return 'video';
  if (audioExtSet.has(normalized)) return 'audio';
  return null;
}

export function validateMediaFilePaths(rawPaths: readonly string[]): SelectedMediaFile[] {
  const results: SelectedMediaFile[] = [];
  const seen = new Set<string>();

  for (const rawPath of rawPaths) {
    if (typeof rawPath !== 'string' || rawPath.trim().length === 0) continue;

    const resolved = path.resolve(rawPath);
    const dedupeKey = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seen.has(dedupeKey)) continue;

    const ext = path.extname(resolved).toLowerCase();
    const kind = classifyMediaExtension(ext);
    if (!kind) continue;

    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) continue;

      seen.add(dedupeKey);
      results.push({
        path: resolved,
        name: path.basename(resolved),
        extension: ext,
        kind,
        sizeBytes: stat.size,
      });
    } catch {
      // Ignore unreadable or non-existent paths.
    }
  }

  return results;
}

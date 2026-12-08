import fs from 'node:fs';
import path from 'node:path';
import type { MediaKind } from '@shared/types/media';
import type { AppSettings, VideoRecord } from '@shared/types/library';
import type { RewindDatabase } from '../../database/connection';
import { VideoRepository } from '../../database/repositories/VideoRepository';
import { PlaybackProgressRepository } from '../../database/repositories/PlaybackProgressRepository';
import { WatchHistoryRepository } from '../../database/repositories/WatchHistoryRepository';
import { SettingsRepository } from '../../database/repositories/SettingsRepository';
import { computeFileFingerprint } from './fileFingerprint';

export interface ResumeResolution {
  video: VideoRecord;
  historySessionId: number;
  startPositionSeconds: number;
  resumedFromSeconds: number | null;
  wasCompleted: boolean;
}

export function isResumablePosition(
  positionSeconds: number,
  durationSeconds: number,
  completed: boolean,
): boolean {
  if (completed) return false;
  if (!Number.isFinite(positionSeconds) || positionSeconds <= 1) return false;
  if (durationSeconds > 0 && positionSeconds >= durationSeconds - 2) return false;
  return true;
}

export class PlaybackMemoryService {
  public readonly videos: VideoRepository;
  public readonly progress: PlaybackProgressRepository;
  public readonly history: WatchHistoryRepository;
  public readonly settings: SettingsRepository;

  constructor(db: RewindDatabase) {
    this.videos = new VideoRepository(db);
    this.progress = new PlaybackProgressRepository(db);
    this.history = new WatchHistoryRepository(db);
    this.settings = new SettingsRepository(db);
  }

  public async preparePlayback(
    filePath: string,
    mediaKind: MediaKind,
    overrideStartPosition?: number,
  ): Promise<ResumeResolution> {
    const resolvedPath = path.resolve(filePath);
    const stat = fs.statSync(resolvedPath);
    const title = path.basename(resolvedPath, path.extname(resolvedPath));

    let video = this.videos.findByFilePath(resolvedPath);

    if (!video) {
      // Try fingerprint match in case the file was moved or renamed.
      const fileHash = await computeFileFingerprint(resolvedPath).catch(() => null);
      if (fileHash) {
        const matched = this.videos.findByFileHashAndSize(fileHash, stat.size);
        if (matched) {
          this.videos.updateFilePath(matched.id, resolvedPath, title);
          video = this.videos.findById(matched.id);
        }
      }

      if (!video) {
        video = this.videos.upsert({
          filePath: resolvedPath,
          fileHash,
          title,
          fileSize: stat.size,
          mediaKind,
        });
      }
    } else if (!video.fileHash) {
      // Backfill fingerprint asynchronously without blocking playback start.
      const videoId = video.id;
      void computeFileFingerprint(resolvedPath)
        .then((hash) => {
          this.videos.updateMetadata(videoId, { fileHash: hash });
        })
        .catch(() => undefined);
    }

    const historySessionId = this.history.createSession(video.id);
    const saved = this.progress.getByVideoId(video.id);
    const appSettings = this.settings.getAll();

    if (typeof overrideStartPosition === 'number' && overrideStartPosition >= 0) {
      return {
        video,
        historySessionId,
        startPositionSeconds: overrideStartPosition,
        resumedFromSeconds: overrideStartPosition > 1 ? overrideStartPosition : null,
        wasCompleted: saved?.completed ?? false,
      };
    }

    const canResume =
      appSettings.resumeBehavior !== 'restart' &&
      saved !== null &&
      isResumablePosition(saved.lastPosition, saved.duration || video.duration, saved.completed);

    const startPositionSeconds = canResume && saved ? saved.lastPosition : 0;

    return {
      video,
      historySessionId,
      startPositionSeconds,
      resumedFromSeconds: canResume && saved ? saved.lastPosition : null,
      wasCompleted: saved?.completed ?? false,
    };
  }

  public saveProgress(
    videoId: number,
    historySessionId: number | null,
    positionSeconds: number,
    durationSeconds: number,
    watchDeltaSeconds: number,
    forceCompleted = false,
  ): void {
    const appSettings: AppSettings = this.settings.getAll();
    const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;
    const safePos = Number.isFinite(positionSeconds) && positionSeconds >= 0 ? positionSeconds : 0;

    const completed =
      forceCompleted ||
      (safeDuration > 0 && safePos / safeDuration >= appSettings.completionThreshold);

    this.progress.upsertProgress({
      videoId,
      lastPosition: completed ? safeDuration : safePos,
      duration: safeDuration,
      completed,
    });

    if (safeDuration > 0) {
      this.videos.updateMetadata(videoId, { duration: safeDuration });
    }

    if (historySessionId !== null && watchDeltaSeconds > 0) {
      this.history.addWatchDuration(historySessionId, watchDeltaSeconds);
    }
  }

  public restartVideo(videoId: number): void {
    this.progress.resetProgress(videoId);
  }
}

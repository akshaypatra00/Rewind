import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { MediaKind } from '@shared/types/media';
import type {
  AppSettings,
  PlaylistItemRecord,
  PlaylistRecord,
  VideoWithProgress,
  WatchHistoryEntry,
} from '@shared/types/library';
import type { RewindDatabase } from '../../database/connection';
import { VideoRepository, type ListVideosQuery } from '../../database/repositories/VideoRepository';
import { WatchHistoryRepository } from '../../database/repositories/WatchHistoryRepository';
import { PlaylistRepository } from '../../database/repositories/PlaylistRepository';
import { SettingsRepository } from '../../database/repositories/SettingsRepository';
import { PlaybackProgressRepository } from '../../database/repositories/PlaybackProgressRepository';
import { validateMediaFilePaths } from './mediaFileValidator';
import { computeFileFingerprint } from './fileFingerprint';
import { MediaMetadataService } from './mediaMetadataService';

export interface HomeDashboardData {
  continueWatching: VideoWithProgress[];
  recentlyPlayed: WatchHistoryEntry[];
  recentlyAdded: VideoWithProgress[];
  lastSessionVideo: VideoWithProgress | null;
}

export class LibraryService {
  private readonly videos: VideoRepository;
  private readonly progress: PlaybackProgressRepository;
  private readonly history: WatchHistoryRepository;
  private readonly playlists: PlaylistRepository;
  private readonly settings: SettingsRepository;
  private readonly metadataService: MediaMetadataService;
  private readonly enrichmentQueue: number[] = [];
  private isEnriching = false;
  private onLibraryUpdated?: () => void;

  constructor(db: RewindDatabase, userDataPath: string, onLibraryUpdated?: () => void) {
    this.videos = new VideoRepository(db);
    this.progress = new PlaybackProgressRepository(db);
    this.history = new WatchHistoryRepository(db);
    this.playlists = new PlaylistRepository(db);
    this.settings = new SettingsRepository(db);
    this.metadataService = new MediaMetadataService(userDataPath);
    this.onLibraryUpdated = onLibraryUpdated;
  }

  public getHomeDashboard(): HomeDashboardData {
    const continueWatching = this.videos.listContinueWatching(12);
    const recentlyPlayed = this.history.listRecent(10);
    const recentlyAdded = this.videos.listRecentlyAdded(12);
    const lastSessionVideo = recentlyPlayed[0]?.video ?? continueWatching[0] ?? null;

    return {
      continueWatching,
      recentlyPlayed,
      recentlyAdded,
      lastSessionVideo,
    };
  }

  public listVideos(query: ListVideosQuery): VideoWithProgress[] {
    return this.videos.listWithProgress(query);
  }

  public async importFiles(filePaths: string[]): Promise<VideoWithProgress[]> {
    const validated = validateMediaFilePaths(filePaths);
    const importedIds: number[] = [];

    for (const file of validated) {
      const title = path.basename(file.path, file.extension);
      const record = this.videos.upsert({
        filePath: file.path,
        title,
        fileSize: file.sizeBytes,
        mediaKind: file.kind,
      });
      importedIds.push(record.id);
      this.enqueueEnrichment(record.id);
    }

    return importedIds
      .map((id) => this.videos.findWithProgressById(id))
      .filter((item): item is VideoWithProgress => item !== null);
  }

  public async importFolder(folderPath: string): Promise<VideoWithProgress[]> {
    const resolved = path.resolve(folderPath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error('Selected path is not a readable directory');
    }

    const collectedPaths: string[] = [];
    const walk = async (dir: string) => {
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          collectedPaths.push(full);
        }
      }
    };

    await walk(resolved);
    return this.importFiles(collectedPaths);
  }

  public removeVideo(videoId: number): void {
    this.videos.deleteById(videoId);
  }

  public resetVideoProgress(videoId: number): void {
    this.progress.resetProgress(videoId);
  }

  public listHistory(limit = 100): WatchHistoryEntry[] {
    return this.history.listRecent(limit);
  }

  public deleteHistoryEntry(id: number): void {
    this.history.deleteEntry(id);
  }

  public clearHistory(): void {
    this.history.clearAll();
  }

  public listPlaylists(): PlaylistRecord[] {
    return this.playlists.listPlaylists();
  }

  public createPlaylist(name: string): PlaylistRecord {
    return this.playlists.createPlaylist(name);
  }

  public renamePlaylist(id: number, name: string): void {
    this.playlists.renamePlaylist(id, name);
  }

  public deletePlaylist(id: number): void {
    this.playlists.deletePlaylist(id);
  }

  public getPlaylistItems(playlistId: number): PlaylistItemRecord[] {
    return this.playlists.getItems(playlistId);
  }

  public addPlaylistItem(playlistId: number, videoId: number): void {
    this.playlists.addItem(playlistId, videoId);
  }

  public removePlaylistItem(playlistId: number, videoId: number): void {
    this.playlists.removeItem(playlistId, videoId);
  }

  public reorderPlaylistItems(playlistId: number, orderedVideoIds: number[]): void {
    this.playlists.reorderItems(playlistId, orderedVideoIds);
  }

  public getSettings(): AppSettings {
    return this.settings.getAll();
  }

  public updateSettings(partial: Partial<AppSettings>): AppSettings {
    return this.settings.setMany(partial);
  }

  public enqueueEnrichment(videoId: number): void {
    if (!this.enrichmentQueue.includes(videoId)) {
      this.enrichmentQueue.push(videoId);
    }
    if (!this.isEnriching) {
      void this.processEnrichmentQueue();
    }
  }

  private async processEnrichmentQueue(): Promise<void> {
    this.isEnriching = true;
    try {
      while (this.enrichmentQueue.length > 0) {
        const videoId = this.enrichmentQueue.shift();
        if (videoId === undefined) continue;

        const video = this.videos.findById(videoId);
        if (!video || !fs.existsSync(video.filePath)) continue;

        let changed = false;
        const updates: { duration?: number; thumbnailPath?: string | null; fileHash?: string | null } = {};

        if (!video.fileHash) {
          const hash = await computeFileFingerprint(video.filePath).catch(() => null);
          if (hash) {
            updates.fileHash = hash;
            changed = true;
          }
        }

        if (video.duration <= 0) {
          const duration = await this.metadataService.probeDuration(video.filePath);
          if (duration > 0) {
            updates.duration = duration;
            changed = true;
          }
        }

        if (video.mediaKind === 'video' && (!video.thumbnailPath || !fs.existsSync(video.thumbnailPath))) {
          const thumb = await this.metadataService.extractThumbnail(video.id, video.filePath);
          if (thumb) {
            updates.thumbnailPath = thumb;
            changed = true;
          }
        }

        if (changed) {
          this.videos.updateMetadata(video.id, updates);
          this.onLibraryUpdated?.();
        }
      }
    } finally {
      this.isEnriching = false;
    }
  }
}

export type { MediaKind };

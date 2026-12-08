import type { MediaKind } from './media';

export type ResumeBehavior = 'auto' | 'ask' | 'restart';

export interface VideoRecord {
  id: number;
  filePath: string;
  fileHash: string | null;
  title: string;
  duration: number;
  fileSize: number;
  thumbnailPath: string | null;
  mediaKind: MediaKind;
  createdAt: string;
  updatedAt: string;
}

export interface PlaybackProgressRecord {
  id: number;
  videoId: number;
  lastPosition: number;
  duration: number;
  completed: boolean;
  updatedAt: string;
}

export interface VideoWithProgress extends VideoRecord {
  lastPosition: number;
  completed: boolean;
  progressUpdatedAt: string | null;
}

export interface WatchHistoryEntry {
  id: number;
  videoId: number;
  startedAt: string;
  lastWatchedAt: string;
  watchDuration: number;
  video: VideoWithProgress;
}

export interface PlaylistRecord {
  id: number;
  name: string;
  createdAt: string;
  itemCount: number;
}

export interface PlaylistItemRecord {
  id: number;
  playlistId: number;
  videoId: number;
  position: number;
  video: VideoWithProgress;
}

export interface AppSettings {
  defaultSpeed: number;
  defaultVolume: number;
  resumeBehavior: ResumeBehavior;
  completionThreshold: number;
  autoPlayNext: boolean;
  subtitleFontSize: number;
  subtitleDefaultLanguage: string;
  accentColor: 'indigo' | 'sky' | 'emerald' | 'rose';
  libraryViewMode: 'grid' | 'list';
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultSpeed: 1,
  defaultVolume: 100,
  resumeBehavior: 'auto',
  completionThreshold: 0.95,
  autoPlayNext: true,
  subtitleFontSize: 48,
  subtitleDefaultLanguage: 'eng',
  accentColor: 'indigo',
  libraryViewMode: 'grid',
};

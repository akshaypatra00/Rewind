export type AppRoute =
  | 'home'
  | 'videos'
  | 'audio'
  | 'history'
  | 'playlists'
  | 'settings';

export type MediaKind = 'video' | 'audio';

export interface SelectedMediaFile {
  path: string;
  name: string;
  extension: string;
  kind: MediaKind;
  sizeBytes: number;
}

export interface WindowState {
  isMaximized: boolean;
  isFullScreen: boolean;
  platform: NodeJS.Platform;
}

export interface AppInfo {
  name: string;
  version: string;
  electronVersion: string;
  nodeVersion: string;
  userDataPath: string;
  platform: NodeJS.Platform;
}

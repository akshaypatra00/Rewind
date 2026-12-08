import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { IPC_CHANNELS } from '@shared/constants/channels';
import type { ListVideosQueryRequest, OpenMediaDialogRequest } from '@shared/contracts/ipc';
import type { AppInfo, SelectedMediaFile, WindowState } from '@shared/types/media';
import type {
  AppSettings,
  PlaylistItemRecord,
  PlaylistRecord,
  VideoWithProgress,
  WatchHistoryEntry,
} from '@shared/types/library';
import type {
  AspectRatioPreset,
  MediaTechnicalInfo,
  PlaybackStateSnapshot,
  PlaybackViewportBounds,
  VideoEqualizer,
  VideoRotation,
} from '@native/playback-engine/PlaybackEngine';

export interface HomeDashboardData {
  continueWatching: VideoWithProgress[];
  recentlyPlayed: WatchHistoryEntry[];
  recentlyAdded: VideoWithProgress[];
  lastSessionVideo: VideoWithProgress | null;
}

export interface ResumeInfoPayload {
  videoId: number;
  resumedFromSeconds: number | null;
  wasCompleted: boolean;
}

const rewindApi = {
  app: {
    getInfo: (): Promise<AppInfo> => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
    consumePendingFile: (): Promise<SelectedMediaFile | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_CONSUME_PENDING_FILE),
    onOpenFile: (listener: (file: SelectedMediaFile) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, file: SelectedMediaFile) => {
        listener(file);
      };
      ipcRenderer.on(IPC_CHANNELS.APP_OPEN_FILE, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.APP_OPEN_FILE, handler);
      };
    },
  },
  window: {
    getState: (): Promise<WindowState> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_GET_STATE),
    minimize: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),
    toggleMaximize: (): Promise<WindowState> =>
      ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MAXIMIZE_TOGGLE),
    setFullScreen: (fullscreen: boolean): Promise<WindowState> =>
      ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_FULLSCREEN, { fullscreen }),
    setAlwaysOnTop: (alwaysOnTop: boolean): Promise<boolean> =>
      ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, { alwaysOnTop }),
    close: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
    onStateChange: (listener: (state: WindowState) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, state: WindowState) => {
        listener(state);
      };
      ipcRenderer.on(IPC_CHANNELS.WINDOW_STATE_CHANGED, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_STATE_CHANGED, handler);
      };
    },
  },
  media: {
    openDialog: (options?: OpenMediaDialogRequest): Promise<SelectedMediaFile[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_MEDIA, options),
    openFolderDialog: (): Promise<string | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_FOLDER),
    openSubtitleDialog: (): Promise<string | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_SUBTITLE),
    validatePaths: (paths: string[]): Promise<SelectedMediaFile[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEDIA_VALIDATE_PATHS, { paths }),
    getDroppedFilePaths: (files: FileList | File[]): string[] =>
      Array.from(files)
        .map((file) => {
          try {
            return webUtils.getPathForFile(file);
          } catch {
            return '';
          }
        })
        .filter((filePath) => filePath.length > 0),
  },
  player: {
    loadFile: (filePath: string, startPositionSeconds?: number): Promise<PlaybackStateSnapshot> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_LOAD_FILE, { filePath, startPositionSeconds }),
    play: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.PLAYER_PLAY),
    pause: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.PLAYER_PAUSE),
    togglePause: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.PLAYER_TOGGLE_PAUSE),
    stop: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.PLAYER_STOP),
    seek: (positionSeconds: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SEEK, { positionSeconds }),
    setVolume: (volume: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_VOLUME, { volume }),
    setMuted: (muted: boolean): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_MUTED, { muted }),
    setSpeed: (speed: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_SPEED, { speed }),
    setAudioTrack: (trackId: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_AUDIO_TRACK, { trackId }),
    setSubtitleTrack: (trackId: number | null): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_SUBTITLE_TRACK, { trackId }),
    addExternalSubtitle: (subtitlePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_ADD_EXTERNAL_SUBTITLE, { subtitlePath }),
    captureScreenshot: (): Promise<string> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_CAPTURE_SCREENSHOT),
    setViewportBounds: (bounds: PlaybackViewportBounds | null): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_VIEWPORT, { bounds }),
    setAspectRatio: (ratio: AspectRatioPreset): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_ASPECT_RATIO, { ratio }),
    setRotation: (degrees: VideoRotation): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_ROTATION, { degrees }),
    setZoom: (zoom: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_ZOOM, { zoom }),
    setEqualizer: (eq: Partial<VideoEqualizer>): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_EQUALIZER, eq),
    setAudioDelay: (seconds: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_AUDIO_DELAY, { seconds }),
    setSubtitleDelay: (seconds: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_SUBTITLE_DELAY, { seconds }),
    setLoopFile: (loop: boolean): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_SET_LOOP_FILE, { loop }),
    frameStep: (direction: 'forward' | 'backward'): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_FRAME_STEP, { direction }),
    getMediaInfo: (): Promise<MediaTechnicalInfo> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_GET_MEDIA_INFO),
    getSnapshot: (): Promise<PlaybackStateSnapshot> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYER_GET_SNAPSHOT),
    onStateChange: (listener: (snapshot: PlaybackStateSnapshot) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, snapshot: PlaybackStateSnapshot) => {
        listener(snapshot);
      };
      ipcRenderer.on(IPC_CHANNELS.PLAYER_STATE_CHANGED, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PLAYER_STATE_CHANGED, handler);
      };
    },
    onPosition: (
      listener: (payload: { positionSeconds: number; durationSeconds: number }) => void,
    ): (() => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        payload: { positionSeconds: number; durationSeconds: number },
      ) => {
        listener(payload);
      };
      ipcRenderer.on(IPC_CHANNELS.PLAYER_POSITION, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PLAYER_POSITION, handler);
      };
    },
    onEndFile: (
      listener: (payload: { reason: 'eof' | 'stop' | 'error'; errorMessage?: string }) => void,
    ): (() => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        payload: { reason: 'eof' | 'stop' | 'error'; errorMessage?: string },
      ) => {
        listener(payload);
      };
      ipcRenderer.on(IPC_CHANNELS.PLAYER_END_FILE, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PLAYER_END_FILE, handler);
      };
    },
    onResumeInfo: (listener: (payload: ResumeInfoPayload) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: ResumeInfoPayload) => {
        listener(payload);
      };
      ipcRenderer.on(IPC_CHANNELS.PLAYER_RESUME_INFO, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PLAYER_RESUME_INFO, handler);
      };
    },
  },
  library: {
    getHome: (): Promise<HomeDashboardData> => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_GET_HOME),
    listVideos: (query?: ListVideosQueryRequest): Promise<VideoWithProgress[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_LIST_VIDEOS, query),
    importFiles: (paths: string[]): Promise<VideoWithProgress[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_FILES, { paths }),
    importFolder: (folderPath: string): Promise<VideoWithProgress[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_FOLDER, { folderPath }),
    removeVideo: (videoId: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REMOVE_VIDEO, { videoId }),
    resetProgress: (videoId: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_RESET_PROGRESS, { videoId }),
    onUpdated: (listener: () => void): (() => void) => {
      const handler = () => listener();
      ipcRenderer.on(IPC_CHANNELS.LIBRARY_UPDATED, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.LIBRARY_UPDATED, handler);
      };
    },
  },
  history: {
    list: (): Promise<WatchHistoryEntry[]> => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_LIST),
    deleteEntry: (id: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.HISTORY_DELETE, { id }),
    clear: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR),
  },
  playlists: {
    list: (): Promise<PlaylistRecord[]> => ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_LIST),
    create: (name: string): Promise<PlaylistRecord> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_CREATE, { name }),
    rename: (id: number, name: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_RENAME, { id, name }),
    delete: (id: number): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_DELETE, { id }),
    getItems: (id: number): Promise<PlaylistItemRecord[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_GET_ITEMS, { id }),
    addItem: (playlistId: number, videoId: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_ADD_ITEM, { playlistId, videoId }),
    removeItem: (playlistId: number, videoId: number): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_REMOVE_ITEM, { playlistId, videoId }),
    reorderItems: (playlistId: number, orderedVideoIds: number[]): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_REORDER_ITEMS, { playlistId, orderedVideoIds }),
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
    update: (partial: Partial<AppSettings>): Promise<AppSettings> =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),
  },
};

export type RewindBridge = typeof rewindApi;

contextBridge.exposeInMainWorld('rewind', rewindApi);

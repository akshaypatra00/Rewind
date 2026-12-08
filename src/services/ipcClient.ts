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
import type { HomeDashboardData, ResumeInfoPayload } from '../../electron/preload/index';

export const ipcClient = {
  getAppInfo: (): Promise<AppInfo> => window.rewind.app.getInfo(),
  consumePendingFile: (): Promise<SelectedMediaFile | null> =>
    window.rewind.app.consumePendingFile(),
  onAppOpenFile: (listener: (file: SelectedMediaFile) => void): (() => void) =>
    window.rewind.app.onOpenFile(listener),
  getWindowState: (): Promise<WindowState> => window.rewind.window.getState(),
  minimizeWindow: (): Promise<void> => window.rewind.window.minimize(),
  toggleMaximizeWindow: (): Promise<WindowState> => window.rewind.window.toggleMaximize(),
  setFullScreen: (fullscreen: boolean): Promise<WindowState> =>
    window.rewind.window.setFullScreen(fullscreen),
  setAlwaysOnTop: (alwaysOnTop: boolean): Promise<boolean> =>
    window.rewind.window.setAlwaysOnTop(alwaysOnTop),
  closeWindow: (): Promise<void> => window.rewind.window.close(),
  onWindowStateChange: (listener: (state: WindowState) => void): (() => void) =>
    window.rewind.window.onStateChange(listener),

  openMediaDialog: (options?: OpenMediaDialogRequest): Promise<SelectedMediaFile[]> =>
    window.rewind.media.openDialog(options),
  openFolderDialog: (): Promise<string | null> => window.rewind.media.openFolderDialog(),
  openSubtitleDialog: (): Promise<string | null> => window.rewind.media.openSubtitleDialog(),
  validateMediaPaths: (paths: string[]): Promise<SelectedMediaFile[]> =>
    window.rewind.media.validatePaths(paths),
  getDroppedFilePaths: (files: FileList | File[]): string[] =>
    window.rewind.media.getDroppedFilePaths(files),

  player: {
    loadFile: (filePath: string, startPositionSeconds?: number): Promise<PlaybackStateSnapshot> =>
      window.rewind.player.loadFile(filePath, startPositionSeconds),
    play: (): Promise<void> => window.rewind.player.play(),
    pause: (): Promise<void> => window.rewind.player.pause(),
    togglePause: (): Promise<void> => window.rewind.player.togglePause(),
    stop: (): Promise<void> => window.rewind.player.stop(),
    seek: (positionSeconds: number): Promise<void> => window.rewind.player.seek(positionSeconds),
    setVolume: (volume: number): Promise<void> => window.rewind.player.setVolume(volume),
    setMuted: (muted: boolean): Promise<void> => window.rewind.player.setMuted(muted),
    setSpeed: (speed: number): Promise<void> => window.rewind.player.setSpeed(speed),
    setAudioTrack: (trackId: number): Promise<void> => window.rewind.player.setAudioTrack(trackId),
    setSubtitleTrack: (trackId: number | null): Promise<void> =>
      window.rewind.player.setSubtitleTrack(trackId),
    addExternalSubtitle: (subtitlePath: string): Promise<void> =>
      window.rewind.player.addExternalSubtitle(subtitlePath),
    captureScreenshot: (): Promise<string> => window.rewind.player.captureScreenshot(),
    setViewportBounds: (bounds: PlaybackViewportBounds | null): Promise<void> =>
      window.rewind.player.setViewportBounds(bounds),
    setAspectRatio: (ratio: AspectRatioPreset): Promise<void> =>
      window.rewind.player.setAspectRatio(ratio),
    setRotation: (degrees: VideoRotation): Promise<void> =>
      window.rewind.player.setRotation(degrees),
    setZoom: (zoom: number): Promise<void> => window.rewind.player.setZoom(zoom),
    setEqualizer: (eq: Partial<VideoEqualizer>): Promise<void> =>
      window.rewind.player.setEqualizer(eq),
    setAudioDelay: (seconds: number): Promise<void> =>
      window.rewind.player.setAudioDelay(seconds),
    setSubtitleDelay: (seconds: number): Promise<void> =>
      window.rewind.player.setSubtitleDelay(seconds),
    setLoopFile: (loop: boolean): Promise<void> => window.rewind.player.setLoopFile(loop),
    frameStep: (direction: 'forward' | 'backward'): Promise<void> =>
      window.rewind.player.frameStep(direction),
    getMediaInfo: (): Promise<MediaTechnicalInfo> => window.rewind.player.getMediaInfo(),
    getSnapshot: (): Promise<PlaybackStateSnapshot> => window.rewind.player.getSnapshot(),
    onStateChange: (listener: (snapshot: PlaybackStateSnapshot) => void): (() => void) =>
      window.rewind.player.onStateChange(listener),
    onPosition: (
      listener: (payload: { positionSeconds: number; durationSeconds: number }) => void,
    ): (() => void) => window.rewind.player.onPosition(listener),
    onEndFile: (
      listener: (payload: { reason: 'eof' | 'stop' | 'error'; errorMessage?: string }) => void,
    ): (() => void) => window.rewind.player.onEndFile(listener),
    onResumeInfo: (listener: (payload: ResumeInfoPayload) => void): (() => void) =>
      window.rewind.player.onResumeInfo(listener),
  },

  library: {
    getHome: (): Promise<HomeDashboardData> => window.rewind.library.getHome(),
    listVideos: (query?: ListVideosQueryRequest): Promise<VideoWithProgress[]> =>
      window.rewind.library.listVideos(query),
    importFiles: (paths: string[]): Promise<VideoWithProgress[]> =>
      window.rewind.library.importFiles(paths),
    importFolder: (folderPath: string): Promise<VideoWithProgress[]> =>
      window.rewind.library.importFolder(folderPath),
    removeVideo: (videoId: number): Promise<void> => window.rewind.library.removeVideo(videoId),
    resetProgress: (videoId: number): Promise<void> =>
      window.rewind.library.resetProgress(videoId),
    onUpdated: (listener: () => void): (() => void) => window.rewind.library.onUpdated(listener),
  },

  history: {
    list: (): Promise<WatchHistoryEntry[]> => window.rewind.history.list(),
    deleteEntry: (id: number): Promise<void> => window.rewind.history.deleteEntry(id),
    clear: (): Promise<void> => window.rewind.history.clear(),
  },

  playlists: {
    list: (): Promise<PlaylistRecord[]> => window.rewind.playlists.list(),
    create: (name: string): Promise<PlaylistRecord> => window.rewind.playlists.create(name),
    rename: (id: number, name: string): Promise<void> => window.rewind.playlists.rename(id, name),
    delete: (id: number): Promise<void> => window.rewind.playlists.delete(id),
    getItems: (id: number): Promise<PlaylistItemRecord[]> => window.rewind.playlists.getItems(id),
    addItem: (playlistId: number, videoId: number): Promise<void> =>
      window.rewind.playlists.addItem(playlistId, videoId),
    removeItem: (playlistId: number, videoId: number): Promise<void> =>
      window.rewind.playlists.removeItem(playlistId, videoId),
    reorderItems: (playlistId: number, orderedVideoIds: number[]): Promise<void> =>
      window.rewind.playlists.reorderItems(playlistId, orderedVideoIds),
  },

  settings: {
    get: (): Promise<AppSettings> => window.rewind.settings.get(),
    update: (partial: Partial<AppSettings>): Promise<AppSettings> =>
      window.rewind.settings.update(partial),
  },
};

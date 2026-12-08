import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import {
  IPC_CHANNELS,
  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_SUBTITLE_EXTENSIONS,
  SUPPORTED_VIDEO_EXTENSIONS,
} from '@shared/constants/channels';
import {
  addExternalSubtitleRequestSchema,
  createPlaylistRequestSchema,
  frameStepRequestSchema,
  idRequestSchema,
  importFilesRequestSchema,
  importFolderRequestSchema,
  listVideosQuerySchema,
  loadFileRequestSchema,
  openMediaDialogRequestSchema,
  playlistItemRequestSchema,
  renamePlaylistRequestSchema,
  reorderPlaylistRequestSchema,
  seekRequestSchema,
  setAlwaysOnTopRequestSchema,
  setAspectRatioRequestSchema,
  setAudioTrackRequestSchema,
  setDelayRequestSchema,
  setEqualizerRequestSchema,
  setFullscreenRequestSchema,
  setLoopFileRequestSchema,
  setMutedRequestSchema,
  setRotationRequestSchema,
  setSpeedRequestSchema,
  setSubtitleTrackRequestSchema,
  setViewportRequestSchema,
  setVolumeRequestSchema,
  setZoomRequestSchema,
  updateSettingsRequestSchema,
  validatePathsRequestSchema,
  videoIdRequestSchema,
} from '@shared/contracts/ipc';
import type { AppInfo, SelectedMediaFile, WindowState } from '@shared/types/media';
import type {
  AppSettings,
  PlaylistItemRecord,
  PlaylistRecord,
  VideoWithProgress,
  WatchHistoryEntry,
} from '@shared/types/library';
import type {
  MediaTechnicalInfo,
  PlaybackStateSnapshot,
} from '@native/playback-engine/PlaybackEngine';
import { getWindowState } from '../windows/mainWindow';
import { validateMediaFilePaths } from '../services/mediaFileValidator';
import type { PlaybackService } from '../services/playbackService';
import type { HomeDashboardData, LibraryService } from '../services/libraryService';

function assertTrustedSender(event: IpcMainInvokeEvent, mainWindow: BrowserWindow): void {
  if (mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) {
    throw new Error('Unauthorized IPC sender');
  }
}

export function registerIpcHandlers(
  mainWindow: BrowserWindow,
  playbackService: PlaybackService,
  libraryService: LibraryService,
  consumePendingFile?: () => SelectedMediaFile | null,
): () => void {
  const registeredChannels: string[] = [];

  const handle = <T>(
    channel: string,
    listener: (event: IpcMainInvokeEvent, payload: unknown) => Promise<T> | T,
  ) => {
    registeredChannels.push(channel);
    ipcMain.handle(channel, async (event, payload) => {
      assertTrustedSender(event, mainWindow);
      return listener(event, payload);
    });
  };

  handle<AppInfo>(IPC_CHANNELS.APP_GET_INFO, () => ({
    name: app.getName(),
    version: app.getVersion(),
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    userDataPath: app.getPath('userData'),
    platform: process.platform,
  }));

  handle<SelectedMediaFile | null>(IPC_CHANNELS.APP_CONSUME_PENDING_FILE, () =>
    consumePendingFile ? consumePendingFile() : null,
  );

  handle<WindowState>(IPC_CHANNELS.WINDOW_GET_STATE, () => getWindowState(mainWindow));

  handle<void>(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    mainWindow.minimize();
  });

  handle<WindowState>(IPC_CHANNELS.WINDOW_MAXIMIZE_TOGGLE, () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return getWindowState(mainWindow);
  });

  handle<WindowState>(IPC_CHANNELS.WINDOW_SET_FULLSCREEN, (_event, payload) => {
    const parsed = setFullscreenRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid fullscreen payload');
    }
    mainWindow.setFullScreen(parsed.data.fullscreen);
    return getWindowState(mainWindow);
  });

  handle<boolean>(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, (_event, payload) => {
    const parsed = setAlwaysOnTopRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid alwaysOnTop payload');
    }
    mainWindow.setAlwaysOnTop(parsed.data.alwaysOnTop);
    return mainWindow.isAlwaysOnTop();
  });

  handle<void>(IPC_CHANNELS.WINDOW_CLOSE, () => {
    mainWindow.close();
  });

  handle<SelectedMediaFile[]>(IPC_CHANNELS.DIALOG_OPEN_MEDIA, async (_event, payload) => {
    const parsed = openMediaDialogRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid dialog request payload');
    }

    const properties: Array<'openFile' | 'multiSelections'> = ['openFile'];
    if (parsed.data?.allowMultiple) {
      properties.push('multiSelections');
    }

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Media File',
      properties,
      filters: [
        {
          name: 'Media Files',
          extensions: [...SUPPORTED_VIDEO_EXTENSIONS, ...SUPPORTED_AUDIO_EXTENSIONS].map((ext) =>
            ext.slice(1),
          ),
        },
        {
          name: 'Video Files',
          extensions: SUPPORTED_VIDEO_EXTENSIONS.map((ext) => ext.slice(1)),
        },
        {
          name: 'Audio Files',
          extensions: SUPPORTED_AUDIO_EXTENSIONS.map((ext) => ext.slice(1)),
        },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return [];
    }

    return validateMediaFilePaths(result.filePaths);
  });

  handle<string | null>(IPC_CHANNELS.DIALOG_OPEN_FOLDER, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Media Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0] ?? null;
  });

  handle<string | null>(IPC_CHANNELS.DIALOG_OPEN_SUBTITLE, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Load External Subtitle',
      properties: ['openFile'],
      filters: [
        {
          name: 'Subtitle Files',
          extensions: SUPPORTED_SUBTITLE_EXTENSIONS.map((ext) => ext.slice(1)),
        },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    return result.filePaths[0] ?? null;
  });

  handle<SelectedMediaFile[]>(IPC_CHANNELS.MEDIA_VALIDATE_PATHS, (_event, payload) => {
    const parsed = validatePathsRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid media paths payload');
    }
    return validateMediaFilePaths(parsed.data.paths);
  });

  handle<PlaybackStateSnapshot>(IPC_CHANNELS.PLAYER_LOAD_FILE, (_event, payload) => {
    const parsed = loadFileRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid loadFile payload');
    }
    return playbackService.loadFile(parsed.data.filePath, parsed.data.startPositionSeconds);
  });

  handle<void>(IPC_CHANNELS.PLAYER_PLAY, () => playbackService.play());
  handle<void>(IPC_CHANNELS.PLAYER_PAUSE, () => playbackService.pause());
  handle<void>(IPC_CHANNELS.PLAYER_TOGGLE_PAUSE, () => playbackService.togglePause());
  handle<void>(IPC_CHANNELS.PLAYER_STOP, () => playbackService.stop());

  handle<void>(IPC_CHANNELS.PLAYER_SEEK, (_event, payload) => {
    const parsed = seekRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid seek payload');
    }
    return playbackService.seek(parsed.data.positionSeconds);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_VOLUME, (_event, payload) => {
    const parsed = setVolumeRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid volume payload');
    }
    return playbackService.setVolume(parsed.data.volume);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_MUTED, (_event, payload) => {
    const parsed = setMutedRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid muted payload');
    }
    return playbackService.setMuted(parsed.data.muted);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_SPEED, (_event, payload) => {
    const parsed = setSpeedRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid speed payload');
    }
    return playbackService.setSpeed(parsed.data.speed);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_AUDIO_TRACK, (_event, payload) => {
    const parsed = setAudioTrackRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid audio track payload');
    }
    return playbackService.setAudioTrack(parsed.data.trackId);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_SUBTITLE_TRACK, (_event, payload) => {
    const parsed = setSubtitleTrackRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid subtitle track payload');
    }
    return playbackService.setSubtitleTrack(parsed.data.trackId);
  });

  handle<void>(IPC_CHANNELS.PLAYER_ADD_EXTERNAL_SUBTITLE, (_event, payload) => {
    const parsed = addExternalSubtitleRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid external subtitle payload');
    }
    return playbackService.addExternalSubtitle(parsed.data.subtitlePath);
  });

  handle<string>(IPC_CHANNELS.PLAYER_CAPTURE_SCREENSHOT, () =>
    playbackService.captureScreenshot(),
  );

  handle<void>(IPC_CHANNELS.PLAYER_SET_VIEWPORT, (_event, payload) => {
    const parsed = setViewportRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid viewport bounds payload');
    }
    return playbackService.setViewportBounds(parsed.data.bounds);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_ASPECT_RATIO, (_event, payload) => {
    const parsed = setAspectRatioRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid aspect ratio payload');
    return playbackService.setAspectRatio(parsed.data.ratio);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_ROTATION, (_event, payload) => {
    const parsed = setRotationRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid rotation payload');
    return playbackService.setVideoRotation(parsed.data.degrees);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_ZOOM, (_event, payload) => {
    const parsed = setZoomRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid zoom payload');
    return playbackService.setVideoZoom(parsed.data.zoom);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_EQUALIZER, (_event, payload) => {
    const parsed = setEqualizerRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid equalizer payload');
    return playbackService.setVideoEqualizer(parsed.data);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_AUDIO_DELAY, (_event, payload) => {
    const parsed = setDelayRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid audio delay payload');
    return playbackService.setAudioDelay(parsed.data.seconds);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_SUBTITLE_DELAY, (_event, payload) => {
    const parsed = setDelayRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid subtitle delay payload');
    return playbackService.setSubtitleDelay(parsed.data.seconds);
  });

  handle<void>(IPC_CHANNELS.PLAYER_SET_LOOP_FILE, (_event, payload) => {
    const parsed = setLoopFileRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid loop file payload');
    return playbackService.setLoopFile(parsed.data.loop);
  });

  handle<void>(IPC_CHANNELS.PLAYER_FRAME_STEP, (_event, payload) => {
    const parsed = frameStepRequestSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Invalid frame step payload');
    return playbackService.frameStep(parsed.data.direction);
  });

  handle<MediaTechnicalInfo>(IPC_CHANNELS.PLAYER_GET_MEDIA_INFO, () =>
    playbackService.getMediaInfo(),
  );

  handle<PlaybackStateSnapshot>(IPC_CHANNELS.PLAYER_GET_SNAPSHOT, () =>
    playbackService.getSnapshot(),
  );

  // Library
  handle<HomeDashboardData>(IPC_CHANNELS.LIBRARY_GET_HOME, () =>
    libraryService.getHomeDashboard(),
  );

  handle<VideoWithProgress[]>(IPC_CHANNELS.LIBRARY_LIST_VIDEOS, (_event, payload) => {
    const parsed = listVideosQuerySchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid library query payload');
    }
    return libraryService.listVideos(parsed.data ?? {});
  });

  handle<VideoWithProgress[]>(IPC_CHANNELS.LIBRARY_IMPORT_FILES, (_event, payload) => {
    const parsed = importFilesRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid import files payload');
    }
    return libraryService.importFiles(parsed.data.paths);
  });

  handle<VideoWithProgress[]>(IPC_CHANNELS.LIBRARY_IMPORT_FOLDER, (_event, payload) => {
    const parsed = importFolderRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid import folder payload');
    }
    return libraryService.importFolder(parsed.data.folderPath);
  });

  handle<void>(IPC_CHANNELS.LIBRARY_REMOVE_VIDEO, (_event, payload) => {
    const parsed = videoIdRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid videoId payload');
    }
    libraryService.removeVideo(parsed.data.videoId);
  });

  handle<void>(IPC_CHANNELS.LIBRARY_RESET_PROGRESS, (_event, payload) => {
    const parsed = videoIdRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid videoId payload');
    }
    libraryService.resetVideoProgress(parsed.data.videoId);
  });

  // History
  handle<WatchHistoryEntry[]>(IPC_CHANNELS.HISTORY_LIST, () => libraryService.listHistory());

  handle<void>(IPC_CHANNELS.HISTORY_DELETE, (_event, payload) => {
    const parsed = idRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid history id payload');
    }
    libraryService.deleteHistoryEntry(parsed.data.id);
  });

  handle<void>(IPC_CHANNELS.HISTORY_CLEAR, () => {
    libraryService.clearHistory();
  });

  // Playlists
  handle<PlaylistRecord[]>(IPC_CHANNELS.PLAYLIST_LIST, () => libraryService.listPlaylists());

  handle<PlaylistRecord>(IPC_CHANNELS.PLAYLIST_CREATE, (_event, payload) => {
    const parsed = createPlaylistRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid playlist name');
    }
    return libraryService.createPlaylist(parsed.data.name);
  });

  handle<void>(IPC_CHANNELS.PLAYLIST_RENAME, (_event, payload) => {
    const parsed = renamePlaylistRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid rename playlist payload');
    }
    libraryService.renamePlaylist(parsed.data.id, parsed.data.name);
  });

  handle<void>(IPC_CHANNELS.PLAYLIST_DELETE, (_event, payload) => {
    const parsed = idRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid playlist id');
    }
    libraryService.deletePlaylist(parsed.data.id);
  });

  handle<PlaylistItemRecord[]>(IPC_CHANNELS.PLAYLIST_GET_ITEMS, (_event, payload) => {
    const parsed = idRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid playlist id');
    }
    return libraryService.getPlaylistItems(parsed.data.id);
  });

  handle<void>(IPC_CHANNELS.PLAYLIST_ADD_ITEM, (_event, payload) => {
    const parsed = playlistItemRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid playlist item payload');
    }
    libraryService.addPlaylistItem(parsed.data.playlistId, parsed.data.videoId);
  });

  handle<void>(IPC_CHANNELS.PLAYLIST_REMOVE_ITEM, (_event, payload) => {
    const parsed = playlistItemRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid playlist item payload');
    }
    libraryService.removePlaylistItem(parsed.data.playlistId, parsed.data.videoId);
  });

  handle<void>(IPC_CHANNELS.PLAYLIST_REORDER_ITEMS, (_event, payload) => {
    const parsed = reorderPlaylistRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid reorder playlist payload');
    }
    libraryService.reorderPlaylistItems(parsed.data.playlistId, parsed.data.orderedVideoIds);
  });

  // Settings
  handle<AppSettings>(IPC_CHANNELS.SETTINGS_GET, () => libraryService.getSettings());

  handle<AppSettings>(IPC_CHANNELS.SETTINGS_UPDATE, (_event, payload) => {
    const parsed = updateSettingsRequestSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('Invalid settings payload');
    }
    return libraryService.updateSettings(parsed.data);
  });

  return () => {
    for (const channel of registeredChannels) {
      ipcMain.removeHandler(channel);
    }
  };
}

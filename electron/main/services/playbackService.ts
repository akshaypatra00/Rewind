import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {
  IPC_CHANNELS,
  SUPPORTED_SUBTITLE_EXTENSIONS,
} from '@shared/constants/channels';
import type {
  AspectRatioPreset,
  MediaTechnicalInfo,
  PlaybackEngine,
  PlaybackStateSnapshot,
  PlaybackViewportBounds,
  VideoEqualizer,
  VideoRotation,
} from '@native/playback-engine/PlaybackEngine';
import { MpvPlaybackEngine } from '@native/playback-engine/MpvPlaybackEngine';
import { validateMediaFilePaths } from './mediaFileValidator';
import type { PlaybackMemoryService } from './playbackMemoryService';
import type { LibraryService } from './libraryService';

const subtitleExtSet = new Set<string>(SUPPORTED_SUBTITLE_EXTENSIONS);
const SAVE_INTERVAL_MS = 5000;

export interface ResumeInfoPayload {
  videoId: number;
  resumedFromSeconds: number | null;
  wasCompleted: boolean;
}

export class PlaybackService {
  private readonly engine: PlaybackEngine = new MpvPlaybackEngine();
  private readonly unsubscribers: Array<() => void> = [];
  private mainWindow: BrowserWindow | null = null;
  private initPromise: Promise<void> | null = null;
  private memoryService: PlaybackMemoryService | null = null;
  private libraryService: LibraryService | null = null;

  private activeVideoId: number | null = null;
  private activeHistorySessionId: number | null = null;
  private lastWatchTickMs: number | null = null;
  private saveIntervalTimer: NodeJS.Timeout | null = null;
  private lastViewportBounds: PlaybackViewportBounds | null = null;

  public attachPersistence(
    memoryService: PlaybackMemoryService,
    libraryService: LibraryService,
  ): void {
    this.memoryService = memoryService;
    this.libraryService = libraryService;
  }

  public attachWindow(mainWindow: BrowserWindow): void {
    this.mainWindow = mainWindow;
    this.clearListeners();

    this.unsubscribers.push(
      this.engine.on('stateChange', (snapshot) => {
        this.sendToRenderer(IPC_CHANNELS.PLAYER_STATE_CHANGED, snapshot);
        if (snapshot.status === 'paused') {
          this.flushProgress(false);
          this.lastWatchTickMs = null;
        } else if (snapshot.status === 'playing') {
          if (this.lastWatchTickMs === null) {
            this.lastWatchTickMs = Date.now();
          }
        }
      }),
      this.engine.on('position', (positionSeconds, durationSeconds) => {
        this.sendToRenderer(IPC_CHANNELS.PLAYER_POSITION, {
          positionSeconds,
          durationSeconds,
        });
      }),
      this.engine.on('endFile', (reason, errorMessage) => {
        if (reason === 'eof') {
          this.flushProgress(true);
        } else {
          this.flushProgress(false);
        }
        this.stopProgressTimer();
        this.activeVideoId = null;
        this.activeHistorySessionId = null;
        this.lastWatchTickMs = null;

        this.sendToRenderer(IPC_CHANNELS.PLAYER_END_FILE, {
          reason,
          errorMessage,
        });
      }),
    );
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      throw new Error('Main window is not available');
    }
    if (!this.initPromise) {
      this.initPromise = this.engine
        .initialize(this.mainWindow.getNativeWindowHandle())
        .then(async () => {
          if (this.memoryService) {
            const settings = this.memoryService.settings.getAll();
            await this.engine.setVolume(settings.defaultVolume).catch(() => undefined);
            await this.engine.setSpeed(settings.defaultSpeed).catch(() => undefined);
          }
          if (this.lastViewportBounds) {
            await this.engine.setViewportBounds(this.lastViewportBounds).catch(() => undefined);
          }
        })
        .catch((err) => {
          this.initPromise = null;
          throw err;
        });
    }
    await this.initPromise;
  }

  public async loadFile(filePath: string, startPositionSeconds?: number): Promise<PlaybackStateSnapshot> {
    const validated = validateMediaFilePaths([filePath]);
    if (validated.length === 0) {
      throw new Error('Unsupported or unreadable media file');
    }

    const media = validated[0]!;

    // Flush any currently playing video's progress before switching.
    this.flushProgress(false);
    this.stopProgressTimer();

    let effectiveStart = startPositionSeconds ?? 0;
    let resumeInfo: ResumeInfoPayload | null = null;

    if (this.memoryService) {
      const resolution = await this.memoryService.preparePlayback(
        media.path,
        media.kind,
        startPositionSeconds,
      );
      this.activeVideoId = resolution.video.id;
      this.activeHistorySessionId = resolution.historySessionId;
      effectiveStart = resolution.startPositionSeconds;
      resumeInfo = {
        videoId: resolution.video.id,
        resumedFromSeconds: resolution.resumedFromSeconds,
        wasCompleted: resolution.wasCompleted,
      };
      this.libraryService?.enqueueEnrichment(resolution.video.id);
    }

    await this.ensureInitialized();
    if (this.lastViewportBounds) {
      await this.engine.setViewportBounds(this.lastViewportBounds).catch(() => undefined);
    }
    await this.engine.loadFile(media.path, effectiveStart);

    if (this.memoryService) {
      const settings = this.memoryService.settings.getAll();
      await this.engine.setSpeed(settings.defaultSpeed).catch(() => undefined);
    }

    this.lastWatchTickMs = Date.now();
    this.startProgressTimer();

    if (resumeInfo) {
      this.sendToRenderer(IPC_CHANNELS.PLAYER_RESUME_INFO, resumeInfo);
    }

    this.sendToRenderer(IPC_CHANNELS.LIBRARY_UPDATED, null);
    return this.engine.getSnapshot();
  }

  public async play(): Promise<void> {
    await this.ensureInitialized();
    this.lastWatchTickMs = Date.now();
    await this.engine.play();
  }

  public async pause(): Promise<void> {
    await this.ensureInitialized();
    await this.engine.pause();
    this.flushProgress(false);
    this.lastWatchTickMs = null;
  }

  public async togglePause(): Promise<void> {
    await this.ensureInitialized();
    await this.engine.togglePause();
    const snap = this.engine.getSnapshot();
    if (snap.status === 'paused') {
      this.flushProgress(false);
      this.lastWatchTickMs = null;
    } else if (snap.status === 'playing') {
      this.lastWatchTickMs = Date.now();
    }
  }

  public async stop(): Promise<void> {
    this.flushProgress(false);
    this.stopProgressTimer();
    this.activeVideoId = null;
    this.activeHistorySessionId = null;
    this.lastWatchTickMs = null;
    if (!this.initPromise) return;
    await this.engine.stop();
    this.sendToRenderer(IPC_CHANNELS.LIBRARY_UPDATED, null);
  }

  public async seek(positionSeconds: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.seek(positionSeconds);
    this.flushProgress(false, positionSeconds);
  }

  public async setVolume(volume: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setVolume(volume);
  }

  public async setMuted(muted: boolean): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setMuted(muted);
  }

  public async setSpeed(speed: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setSpeed(speed);
  }

  public async setAudioTrack(trackId: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setAudioTrack(trackId);
  }

  public async setSubtitleTrack(trackId: number | null): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setSubtitleTrack(trackId);
  }

  public async addExternalSubtitle(subtitlePath: string): Promise<void> {
    const resolved = path.resolve(subtitlePath);
    const ext = path.extname(resolved).toLowerCase();
    if (!subtitleExtSet.has(ext)) {
      throw new Error(`Unsupported subtitle format: ${ext}`);
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      throw new Error('Subtitle path is not a file');
    }

    await this.ensureInitialized();
    await this.engine.addExternalSubtitle(resolved);
  }

  public async captureScreenshot(): Promise<string> {
    await this.ensureInitialized();
    const baseDir = path.join(app.getPath('pictures'), 'Rewind Screenshots');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputPath = path.join(baseDir, `rewind-${timestamp}.png`);
    return this.engine.captureScreenshot(outputPath);
  }

  public async setViewportBounds(bounds: PlaybackViewportBounds | null): Promise<void> {
    this.lastViewportBounds = bounds;
    if (!this.initPromise) return;
    await this.initPromise.catch(() => undefined);
    await this.engine.setViewportBounds(bounds);
  }

  public async setAspectRatio(ratio: AspectRatioPreset): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setAspectRatio(ratio);
  }

  public async setVideoRotation(degrees: VideoRotation): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setVideoRotation(degrees);
  }

  public async setVideoZoom(zoom: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setVideoZoom(zoom);
  }

  public async setVideoEqualizer(eq: Partial<VideoEqualizer>): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setVideoEqualizer(eq);
  }

  public async setAudioDelay(seconds: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setAudioDelay(seconds);
  }

  public async setSubtitleDelay(seconds: number): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setSubtitleDelay(seconds);
  }

  public async setLoopFile(loop: boolean): Promise<void> {
    await this.ensureInitialized();
    await this.engine.setLoopFile(loop);
  }

  public async frameStep(direction: 'forward' | 'backward'): Promise<void> {
    await this.ensureInitialized();
    await this.engine.frameStep(direction);
  }

  public async getMediaInfo(): Promise<MediaTechnicalInfo> {
    await this.ensureInitialized();
    return this.engine.getMediaInfo();
  }

  public getSnapshot(): PlaybackStateSnapshot {
    return this.engine.getSnapshot();
  }

  public flushProgress(forceCompleted = false, overridePosition?: number): void {
    if (!this.memoryService || this.activeVideoId === null) return;
    const snap = this.engine.getSnapshot();
    const pos = overridePosition ?? snap.positionSeconds;
    const dur = snap.durationSeconds;

    let watchDeltaSeconds = 0;
    if (this.lastWatchTickMs !== null && snap.status === 'playing') {
      watchDeltaSeconds = Math.max(0, (Date.now() - this.lastWatchTickMs) / 1000);
      this.lastWatchTickMs = Date.now();
    }

    try {
      this.memoryService.saveProgress(
        this.activeVideoId,
        this.activeHistorySessionId,
        pos,
        dur,
        watchDeltaSeconds,
        forceCompleted,
      );
    } catch {
      // Avoid throwing during background persistence ticks or shutdown.
    }
  }

  public async dispose(): Promise<void> {
    this.flushProgress(false);
    this.stopProgressTimer();
    this.activeVideoId = null;
    this.activeHistorySessionId = null;
    this.lastWatchTickMs = null;
    this.clearListeners();
    this.initPromise = null;
    this.mainWindow = null;
    await this.engine.dispose();
  }

  private startProgressTimer(): void {
    this.stopProgressTimer();
    this.saveIntervalTimer = setInterval(() => {
      const snap = this.engine.getSnapshot();
      if (snap.status === 'playing') {
        this.flushProgress(false);
      }
    }, SAVE_INTERVAL_MS);
  }

  private stopProgressTimer(): void {
    if (this.saveIntervalTimer !== null) {
      clearInterval(this.saveIntervalTimer);
      this.saveIntervalTimer = null;
    }
  }

  private clearListeners(): void {
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers.length = 0;
  }

  private sendToRenderer(channel: string, payload: unknown): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, payload);
    }
  }
}

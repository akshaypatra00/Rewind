import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AspectRatioPreset,
  MediaTechnicalInfo,
  MediaTrack,
  PlaybackEngine,
  PlaybackEngineEvents,
  PlaybackStateSnapshot,
  PlaybackViewportBounds,
  VideoEqualizer,
  VideoRotation,
} from './PlaybackEngine';
import { MpvIpcClient, type MpvEventMessage } from './MpvIpcClient';
import { Win32VideoHost } from './Win32VideoHost';

interface RawMpvTrack {
  id?: number;
  type?: string;
  title?: string;
  lang?: string;
  codec?: string;
  selected?: boolean;
  external?: boolean;
}

export function resolveMpvBinaryPath(): string {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'mpv.exe') : '',
    path.resolve(process.cwd(), 'resources', 'bin', 'mpv.exe'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `mpv.exe binary not found. Checked: ${candidates.join(', ')}`,
  );
}

export function mapMpvTrackList(rawList: unknown): MediaTrack[] {
  if (!Array.isArray(rawList)) return [];

  const tracks: MediaTrack[] = [];
  for (const item of rawList) {
    const raw = item as RawMpvTrack;
    if (
      typeof raw.id !== 'number' ||
      (raw.type !== 'video' && raw.type !== 'audio' && raw.type !== 'sub')
    ) {
      continue;
    }

    tracks.push({
      id: raw.id,
      type: raw.type,
      title: typeof raw.title === 'string' ? raw.title : undefined,
      language: typeof raw.lang === 'string' ? raw.lang : undefined,
      codec: typeof raw.codec === 'string' ? raw.codec : undefined,
      selected: Boolean(raw.selected),
      external: Boolean(raw.external),
    });
  }
  return tracks;
}

export class MpvPlaybackEngine implements PlaybackEngine {
  private readonly videoHost = new Win32VideoHost();
  private readonly ipc = new MpvIpcClient();
  private mpvProcess: ChildProcess | null = null;
  private initialized = false;
  private disposing = false;
  private lastPositionEmitMs = 0;

  private snapshot: PlaybackStateSnapshot = {
    status: 'idle',
    filePath: null,
    positionSeconds: 0,
    durationSeconds: 0,
    volume: 100,
    muted: false,
    speed: 1,
    tracks: [],
    errorMessage: null,
  };

  private listeners: {
    [K in keyof PlaybackEngineEvents]: Set<PlaybackEngineEvents[K]>;
  } = {
    stateChange: new Set(),
    position: new Set(),
    fileLoaded: new Set(),
    endFile: new Set(),
  };

  public async initialize(parentWindowHandle: Buffer): Promise<void> {
    if (this.initialized) return;

    const wid = this.videoHost.create(parentWindowHandle);
    const mpvBinary = resolveMpvBinaryPath();
    const pipePath = `\\\\.\\pipe\\rewind-mpv-${process.pid}-${Date.now()}`;

    const args = [
      `--wid=${wid}`,
      `--input-ipc-server=${pipePath}`,
      '--idle=yes',
      '--keep-open=yes',
      '--force-window=no',
      '--osc=no',
      '--osd-level=0',
      '--input-default-bindings=no',
      '--input-vo-keyboard=no',
      '--hwdec=auto-safe',
      '--no-terminal',
      '--no-config',
      '--screenshot-format=png',
    ];

    this.mpvProcess = spawn(mpvBinary, args, {
      stdio: 'ignore',
      windowsHide: true,
    });

    this.mpvProcess.on('exit', () => {
      if (!this.disposing) {
        this.updateSnapshot({
          status: 'error',
          errorMessage: 'mpv playback process exited unexpectedly',
        });
      }
      this.initialized = false;
    });

    this.ipc.onEvent((event) => this.handleMpvEvent(event));
    await this.ipc.connect(pipePath);

    await Promise.all([
      this.ipc.command(['observe_property', 1, 'pause']),
      this.ipc.command(['observe_property', 2, 'time-pos']),
      this.ipc.command(['observe_property', 3, 'duration']),
      this.ipc.command(['observe_property', 4, 'volume']),
      this.ipc.command(['observe_property', 5, 'mute']),
      this.ipc.command(['observe_property', 6, 'speed']),
      this.ipc.command(['observe_property', 7, 'track-list']),
      this.ipc.command(['observe_property', 8, 'eof-reached']),
    ]);

    this.initialized = true;
  }

  public async loadFile(filePath: string, startPositionSeconds = 0): Promise<void> {
    if (!this.initialized) {
      throw new Error('MpvPlaybackEngine is not initialized');
    }

    this.updateSnapshot({
      status: 'loading',
      filePath,
      positionSeconds: startPositionSeconds,
      durationSeconds: 0,
      tracks: [],
      errorMessage: null,
    });

    await this.ipc.command([
      'set_property',
      'start',
      startPositionSeconds > 0 ? String(startPositionSeconds) : 'none',
    ]);
    await this.ipc.command(['loadfile', filePath, 'replace']);

    await this.ipc.command(['set_property', 'pause', false]);
  }

  public async play(): Promise<void> {
    await this.ipc.command(['set_property', 'pause', false]);
  }

  public async pause(): Promise<void> {
    await this.ipc.command(['set_property', 'pause', true]);
  }

  public async togglePause(): Promise<void> {
    await this.ipc.command(['cycle', 'pause']);
  }

  public async stop(): Promise<void> {
    await this.ipc.command(['stop']);
    this.updateSnapshot({
      status: 'idle',
      filePath: null,
      positionSeconds: 0,
      durationSeconds: 0,
      tracks: [],
      errorMessage: null,
    });
  }

  public async seek(positionSeconds: number): Promise<void> {
    const clamped = Math.max(0, positionSeconds);
    await this.ipc.command(['seek', clamped, 'absolute']);
    this.updateSnapshot({ positionSeconds: clamped });
  }

  public async setVolume(volume: number): Promise<void> {
    const clamped = Math.max(0, Math.min(150, volume));
    await this.ipc.command(['set_property', 'volume', clamped]);
    this.updateSnapshot({ volume: clamped });
  }

  public async setMuted(muted: boolean): Promise<void> {
    await this.ipc.command(['set_property', 'mute', muted]);
    this.updateSnapshot({ muted });
  }

  public async setSpeed(speed: number): Promise<void> {
    const clamped = Math.max(0.25, Math.min(4, speed));
    await this.ipc.command(['set_property', 'speed', clamped]);
    this.updateSnapshot({ speed: clamped });
  }

  public async setAudioTrack(trackId: number): Promise<void> {
    await this.ipc.command(['set_property', 'aid', trackId]);
  }

  public async setSubtitleTrack(trackId: number | null): Promise<void> {
    await this.ipc.command(['set_property', 'sid', trackId === null ? 'no' : trackId]);
  }

  public async addExternalSubtitle(subtitlePath: string): Promise<void> {
    await this.ipc.command(['sub-add', subtitlePath, 'select']);
  }

  public async captureScreenshot(outputPath: string): Promise<string> {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    await this.ipc.command(['screenshot-to-file', outputPath, 'subtitles']);
    return outputPath;
  }

  public async setViewportBounds(bounds: PlaybackViewportBounds | null): Promise<void> {
    this.videoHost.setBounds(bounds);
  }

  public async setAspectRatio(ratio: AspectRatioPreset): Promise<void> {
    await this.ipc.command(['set_property', 'video-aspect-override', ratio === 'auto' ? -1 : ratio]);
  }

  public async setVideoRotation(degrees: VideoRotation): Promise<void> {
    await this.ipc.command(['set_property', 'video-rotate', degrees]);
  }

  public async setVideoZoom(zoom: number): Promise<void> {
    const clamped = Math.max(-1, Math.min(2, zoom));
    await this.ipc.command(['set_property', 'video-zoom', clamped]);
  }

  public async setVideoEqualizer(eq: Partial<VideoEqualizer>): Promise<void> {
    const clamp = (v: number) => Math.max(-100, Math.min(100, Math.round(v)));
    const ops: Array<Promise<unknown>> = [];
    if (eq.brightness !== undefined) ops.push(this.ipc.command(['set_property', 'brightness', clamp(eq.brightness)]));
    if (eq.contrast !== undefined) ops.push(this.ipc.command(['set_property', 'contrast', clamp(eq.contrast)]));
    if (eq.saturation !== undefined) ops.push(this.ipc.command(['set_property', 'saturation', clamp(eq.saturation)]));
    if (eq.gamma !== undefined) ops.push(this.ipc.command(['set_property', 'gamma', clamp(eq.gamma)]));
    await Promise.all(ops);
  }

  public async setAudioDelay(seconds: number): Promise<void> {
    const clamped = Math.max(-10, Math.min(10, seconds));
    await this.ipc.command(['set_property', 'audio-delay', clamped]);
  }

  public async setSubtitleDelay(seconds: number): Promise<void> {
    const clamped = Math.max(-10, Math.min(10, seconds));
    await this.ipc.command(['set_property', 'sub-delay', clamped]);
  }

  public async setLoopFile(loop: boolean): Promise<void> {
    await this.ipc.command(['set_property', 'loop-file', loop ? 'inf' : 'no']);
  }

  public async frameStep(direction: 'forward' | 'backward'): Promise<void> {
    await this.ipc.command([direction === 'forward' ? 'frame-step' : 'frame-back-step']);
  }

  public async getMediaInfo(): Promise<MediaTechnicalInfo> {
    const getProp = <T>(name: string): Promise<T | null> =>
      this.ipc.command<T>(['get_property', name]).catch(() => null);

    const [
      fileFormat,
      width,
      height,
      fps,
      videoCodec,
      audioCodec,
      videoBitrate,
      audioBitrate,
    ] = await Promise.all([
      getProp<string>('file-format'),
      getProp<number>('width'),
      getProp<number>('height'),
      getProp<number>('container-fps'),
      getProp<string>('video-codec'),
      getProp<string>('audio-codec-name'),
      getProp<number>('video-bitrate'),
      getProp<number>('audio-bitrate'),
    ]);

    return {
      filePath: this.snapshot.filePath,
      fileFormat,
      width,
      height,
      fps,
      videoCodec,
      audioCodec,
      videoBitrate,
      audioBitrate,
      durationSeconds: this.snapshot.durationSeconds,
    };
  }

  public getSnapshot(): PlaybackStateSnapshot {
    return { ...this.snapshot, tracks: [...this.snapshot.tracks] };
  }

  public on<K extends keyof PlaybackEngineEvents>(
    event: K,
    listener: PlaybackEngineEvents[K],
  ): () => void {
    const set = this.listeners[event] as Set<PlaybackEngineEvents[K]>;
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  public async dispose(): Promise<void> {
    this.disposing = true;
    try {
      await this.ipc.command(['quit']).catch(() => undefined);
    } finally {
      this.ipc.dispose();
      if (this.mpvProcess && !this.mpvProcess.killed) {
        this.mpvProcess.kill();
      }
      this.mpvProcess = null;
      this.videoHost.destroy();
      this.initialized = false;
    }
  }

  private handleMpvEvent(message: MpvEventMessage): void {
    if (message.event === 'file-loaded') {
      const nextStatus = this.snapshot.status === 'paused' ? 'paused' : 'playing';
      this.updateSnapshot({ status: nextStatus, errorMessage: null });
      for (const listener of this.listeners.fileLoaded) {
        listener(this.snapshot.durationSeconds, this.snapshot.tracks);
      }
      return;
    }

    if (message.event === 'end-file') {
      const reason =
        message.reason === 'error'
          ? 'error'
          : message.reason === 'stop'
            ? 'stop'
            : 'eof';
      const errorMessage =
        reason === 'error' ? message.file_error || 'Failed to decode media file' : null;
      this.updateSnapshot({
        status: reason === 'error' ? 'error' : reason === 'stop' ? 'idle' : 'ended',
        errorMessage,
      });
      for (const listener of this.listeners.endFile) {
        listener(reason, errorMessage ?? undefined);
      }
      return;
    }

    if (message.event !== 'property-change') return;

    switch (message.name) {
      case 'pause': {
        if (typeof message.data === 'boolean' && this.snapshot.filePath) {
          this.updateSnapshot({ status: message.data ? 'paused' : 'playing' });
        }
        break;
      }
      case 'time-pos': {
        if (typeof message.data === 'number' && Number.isFinite(message.data)) {
          this.snapshot.positionSeconds = message.data;
          const now = Date.now();
          if (now - this.lastPositionEmitMs >= 150) {
            this.lastPositionEmitMs = now;
            for (const listener of this.listeners.position) {
              listener(this.snapshot.positionSeconds, this.snapshot.durationSeconds);
            }
          }
        }
        break;
      }
      case 'duration': {
        if (typeof message.data === 'number' && Number.isFinite(message.data)) {
          this.updateSnapshot({ durationSeconds: message.data });
        }
        break;
      }
      case 'volume': {
        if (typeof message.data === 'number' && Number.isFinite(message.data)) {
          this.updateSnapshot({ volume: message.data });
        }
        break;
      }
      case 'mute': {
        if (typeof message.data === 'boolean') {
          this.updateSnapshot({ muted: message.data });
        }
        break;
      }
      case 'speed': {
        if (typeof message.data === 'number' && Number.isFinite(message.data)) {
          this.updateSnapshot({ speed: message.data });
        }
        break;
      }
      case 'track-list': {
        this.updateSnapshot({ tracks: mapMpvTrackList(message.data) });
        break;
      }
      case 'eof-reached': {
        if (message.data === true && this.snapshot.filePath) {
          this.updateSnapshot({ status: 'ended' });
        }
        break;
      }
    }
  }

  private updateSnapshot(partial: Partial<PlaybackStateSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    const copy = this.getSnapshot();
    for (const listener of this.listeners.stateChange) {
      listener(copy);
    }
  }
}

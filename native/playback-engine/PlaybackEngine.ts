export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export type AspectRatioPreset = 'auto' | '16:9' | '4:3' | '21:9' | '1:1';
export type VideoRotation = 0 | 90 | 180 | 270;

export interface VideoEqualizer {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
}

export interface MediaTechnicalInfo {
  filePath: string | null;
  fileFormat: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  videoBitrate: number | null;
  audioBitrate: number | null;
  durationSeconds: number;
}

export interface MediaTrack {
  id: number;
  type: 'video' | 'audio' | 'sub';
  title?: string;
  language?: string;
  codec?: string;
  selected: boolean;
  external?: boolean;
}

export interface PlaybackViewportBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlaybackStateSnapshot {
  status: PlaybackStatus;
  filePath: string | null;
  positionSeconds: number;
  durationSeconds: number;
  volume: number;
  muted: boolean;
  speed: number;
  tracks: MediaTrack[];
  errorMessage: string | null;
}

export interface PlaybackEngineEvents {
  stateChange: (snapshot: PlaybackStateSnapshot) => void;
  position: (positionSeconds: number, durationSeconds: number) => void;
  fileLoaded: (durationSeconds: number, tracks: MediaTrack[]) => void;
  endFile: (reason: 'eof' | 'stop' | 'error', errorMessage?: string) => void;
}

/**
 * Abstraction over native media playback (mpv/libmpv).
 * The renderer and application services interact exclusively through this contract.
 */
export interface PlaybackEngine {
  initialize(parentWindowHandle: Buffer): Promise<void>;
  loadFile(filePath: string, startPositionSeconds?: number): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  togglePause(): Promise<void>;
  stop(): Promise<void>;
  seek(positionSeconds: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  setSpeed(speed: number): Promise<void>;
  setAudioTrack(trackId: number): Promise<void>;
  setSubtitleTrack(trackId: number | null): Promise<void>;
  addExternalSubtitle(subtitlePath: string): Promise<void>;
  captureScreenshot(outputPath: string): Promise<string>;
  setViewportBounds(bounds: PlaybackViewportBounds | null): Promise<void>;
  setAspectRatio(ratio: AspectRatioPreset): Promise<void>;
  setVideoRotation(degrees: VideoRotation): Promise<void>;
  setVideoZoom(zoom: number): Promise<void>;
  setVideoEqualizer(eq: Partial<VideoEqualizer>): Promise<void>;
  setAudioDelay(seconds: number): Promise<void>;
  setSubtitleDelay(seconds: number): Promise<void>;
  setLoopFile(loop: boolean): Promise<void>;
  frameStep(direction: 'forward' | 'backward'): Promise<void>;
  getMediaInfo(): Promise<MediaTechnicalInfo>;
  getSnapshot(): PlaybackStateSnapshot;
  on<K extends keyof PlaybackEngineEvents>(event: K, listener: PlaybackEngineEvents[K]): () => void;
  dispose(): Promise<void>;
}

import { create } from 'zustand';
import type { SelectedMediaFile } from '@shared/types/media';
import type { PlaybackStateSnapshot } from '@native/playback-engine/PlaybackEngine';
import type { ResumeInfoPayload } from '../../electron/preload/index';
import { ipcClient } from '@/services/ipcClient';

export type RepeatMode = 'off' | 'one' | 'all';

const INITIAL_SNAPSHOT: PlaybackStateSnapshot = {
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

interface PlayerStore {
  isPlayerOpen: boolean;
  currentMedia: SelectedMediaFile | null;
  snapshot: PlaybackStateSnapshot;
  queue: SelectedMediaFile[];
  queueIndex: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  resumeInfo: ResumeInfoPayload | null;
  openMedia: (file: SelectedMediaFile, startPositionSeconds?: number) => Promise<void>;
  openQueue: (files: SelectedMediaFile[], startIndex?: number) => Promise<void>;
  jumpToQueueIndex: (index: number) => Promise<void>;
  playNext: () => Promise<boolean>;
  playPrevious: () => Promise<boolean>;
  cycleRepeatMode: () => Promise<RepeatMode>;
  toggleShuffle: () => void;
  closePlayer: () => Promise<void>;
  setSnapshot: (snapshot: PlaybackStateSnapshot) => void;
  setPosition: (positionSeconds: number, durationSeconds: number) => void;
  setResumeInfo: (info: ResumeInfoPayload | null) => void;
}

export const usePlayerStore = create<PlayerStore>((set, get) => ({
  isPlayerOpen: false,
  currentMedia: null,
  snapshot: INITIAL_SNAPSHOT,
  queue: [],
  queueIndex: -1,
  repeatMode: 'off',
  shuffle: false,
  resumeInfo: null,

  openMedia: async (file, startPositionSeconds) => {
    set({
      isPlayerOpen: true,
      currentMedia: file,
      queue: [file],
      queueIndex: 0,
      resumeInfo: null,
      snapshot: {
        ...INITIAL_SNAPSHOT,
        status: 'loading',
        filePath: file.path,
      },
    });
    const nextSnapshot = await ipcClient.player.loadFile(file.path, startPositionSeconds);
    set({ snapshot: nextSnapshot });
  },

  openQueue: async (files, startIndex = 0) => {
    if (files.length === 0) return;
    const safeIndex = Math.max(0, Math.min(startIndex, files.length - 1));
    const file = files[safeIndex]!;
    set({
      isPlayerOpen: true,
      currentMedia: file,
      queue: files,
      queueIndex: safeIndex,
      resumeInfo: null,
      snapshot: {
        ...INITIAL_SNAPSHOT,
        status: 'loading',
        filePath: file.path,
      },
    });
    const nextSnapshot = await ipcClient.player.loadFile(file.path);
    set({ snapshot: nextSnapshot });
  },

  jumpToQueueIndex: async (index) => {
    const { queue } = get();
    if (index < 0 || index >= queue.length) return;
    const file = queue[index]!;
    set({
      currentMedia: file,
      queueIndex: index,
      resumeInfo: null,
      snapshot: {
        ...INITIAL_SNAPSHOT,
        status: 'loading',
        filePath: file.path,
      },
    });
    const nextSnapshot = await ipcClient.player.loadFile(file.path);
    set({ snapshot: nextSnapshot });
  },

  playNext: async () => {
    const { queue, queueIndex, repeatMode, shuffle } = get();
    if (queue.length === 0) return false;

    let nextIndex = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIndex = Math.floor(Math.random() * queue.length);
      } while (nextIndex === queueIndex);
    } else if (nextIndex >= queue.length) {
      if (repeatMode === 'all') {
        nextIndex = 0;
      } else {
        return false;
      }
    }

    await get().jumpToQueueIndex(nextIndex);
    return true;
  },

  playPrevious: async () => {
    const { queue, queueIndex, repeatMode } = get();
    if (queue.length === 0) return false;
    let prevIndex = queueIndex - 1;
    if (prevIndex < 0) {
      if (repeatMode === 'all') {
        prevIndex = queue.length - 1;
      } else {
        return false;
      }
    }
    await get().jumpToQueueIndex(prevIndex);
    return true;
  },

  cycleRepeatMode: async () => {
    const current = get().repeatMode;
    const next: RepeatMode = current === 'off' ? 'one' : current === 'one' ? 'all' : 'off';
    set({ repeatMode: next });
    await ipcClient.player.setLoopFile(next === 'one').catch(() => undefined);
    return next;
  },

  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),

  closePlayer: async () => {
    await ipcClient.player.setLoopFile(false).catch(() => undefined);
    await ipcClient.player.setViewportBounds(null);
    await ipcClient.player.stop();
    set({
      isPlayerOpen: false,
      currentMedia: null,
      queue: [],
      queueIndex: -1,
      resumeInfo: null,
      snapshot: INITIAL_SNAPSHOT,
    });
  },

  setSnapshot: (snapshot) => set({ snapshot }),

  setPosition: (positionSeconds, durationSeconds) =>
    set((state) => ({
      snapshot: {
        ...state.snapshot,
        positionSeconds,
        durationSeconds: durationSeconds > 0 ? durationSeconds : state.snapshot.durationSeconds,
      },
    })),

  setResumeInfo: (resumeInfo) => set({ resumeInfo }),
}));

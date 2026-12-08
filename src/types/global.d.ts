import type { RewindBridge } from '../../electron/preload';

declare global {
  interface Window {
    rewind: RewindBridge;
  }
}

export {};

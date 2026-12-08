import { useEffect, useState } from 'react';
import type { WindowState } from '@shared/types/media';
import { ipcClient } from '@/services/ipcClient';

const DEFAULT_WINDOW_STATE: WindowState = {
  isMaximized: false,
  isFullScreen: false,
  platform: 'win32',
};

export function useWindowState(): WindowState {
  const [windowState, setWindowState] = useState<WindowState>(DEFAULT_WINDOW_STATE);

  useEffect(() => {
    let active = true;

    void ipcClient.getWindowState().then((state) => {
      if (active) setWindowState(state);
    });

    const unsubscribe = ipcClient.onWindowStateChange((next) => {
      if (active) setWindowState(next);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return windowState;
}

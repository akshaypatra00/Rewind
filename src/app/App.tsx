import { useEffect } from 'react';
import { TitleBar } from '@/components/layout/TitleBar';
import { Sidebar } from '@/components/layout/Sidebar';
import { PlayerView } from '@/components/player/PlayerView';
import { HomePage } from '@/pages/HomePage';
import { VideoLibraryPage } from '@/pages/VideoLibraryPage';
import { AudioLibraryPage } from '@/pages/AudioLibraryPage';
import { WatchHistoryPage } from '@/pages/WatchHistoryPage';
import { PlaylistsPage } from '@/pages/PlaylistsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { ipcClient } from '@/services/ipcClient';
import { useAppStore } from '@/store/useAppStore';
import { usePlayerStore } from '@/store/usePlayerStore';
import { useWindowState } from '@/hooks/useWindowState';

export function App() {
  const activeRoute = useAppStore((s) => s.activeRoute);
  const setAppInfo = useAppStore((s) => s.setAppInfo);
  const isPlayerOpen = usePlayerStore((s) => s.isPlayerOpen);
  const setSnapshot = usePlayerStore((s) => s.setSnapshot);
  const setPosition = usePlayerStore((s) => s.setPosition);
  const setResumeInfo = usePlayerStore((s) => s.setResumeInfo);
  const openMedia = usePlayerStore((s) => s.openMedia);
  const playNext = usePlayerStore((s) => s.playNext);
  const windowState = useWindowState();

  useEffect(() => {
    void ipcClient.getAppInfo().then(setAppInfo);
    void ipcClient.consumePendingFile().then((file) => {
      if (file) {
        void openMedia(file);
      }
    });

    const unsubOpenFile = ipcClient.onAppOpenFile((file) => {
      void openMedia(file);
    });

    const unsubState = ipcClient.player.onStateChange((snapshot) => {
      setSnapshot(snapshot);
    });
    const unsubPos = ipcClient.player.onPosition(({ positionSeconds, durationSeconds }) => {
      setPosition(positionSeconds, durationSeconds);
    });
    const unsubResume = ipcClient.player.onResumeInfo((info) => {
      setResumeInfo(info);
    });
    const unsubEnd = ipcClient.player.onEndFile(async ({ reason }) => {
      if (reason === 'eof') {
        const settings = await ipcClient.settings.get();
        if (settings.autoPlayNext) {
          await playNext();
        }
      }
    });

    return () => {
      unsubOpenFile();
      unsubState();
      unsubPos();
      unsubResume();
      unsubEnd();
    };
  }, [openMedia, playNext, setAppInfo, setPosition, setResumeInfo, setSnapshot]);

  const renderPage = () => {
    switch (activeRoute) {
      case 'home':
        return <HomePage />;
      case 'videos':
        return <VideoLibraryPage />;
      case 'audio':
        return <AudioLibraryPage />;
      case 'history':
        return <WatchHistoryPage />;
      case 'playlists':
        return <PlaylistsPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <div className="flex h-screen flex-col bg-surface-950 text-zinc-100">
      {!windowState.isFullScreen && <TitleBar />}
      <div className="flex min-h-0 flex-1">
        {!isPlayerOpen && !windowState.isFullScreen && <Sidebar />}
        <main className="min-w-0 flex-1 overflow-hidden bg-surface-950">
          {isPlayerOpen ? <PlayerView /> : renderPage()}
        </main>
      </div>
    </div>
  );
}

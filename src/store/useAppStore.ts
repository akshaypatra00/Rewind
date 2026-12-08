import { create } from 'zustand';
import type { AppInfo, AppRoute, SelectedMediaFile } from '@shared/types/media';

interface AppState {
  activeRoute: AppRoute;
  appInfo: AppInfo | null;
  recentSelection: SelectedMediaFile[];
  setActiveRoute: (route: AppRoute) => void;
  setAppInfo: (info: AppInfo) => void;
  setRecentSelection: (files: SelectedMediaFile[]) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeRoute: 'home',
  appInfo: null,
  recentSelection: [],
  setActiveRoute: (activeRoute) => set({ activeRoute }),
  setAppInfo: (appInfo) => set({ appInfo }),
  setRecentSelection: (recentSelection) => set({ recentSelection }),
}));

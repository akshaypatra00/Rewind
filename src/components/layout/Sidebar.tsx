import {
  Home,
  Film,
  Music,
  History,
  ListVideo,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import type { AppRoute } from '@shared/types/media';
import { useAppStore } from '@/store/useAppStore';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'videos', label: 'Video Library', icon: Film },
  { id: 'audio', label: 'Audio Library', icon: Music },
  { id: 'history', label: 'Watch History', icon: History },
  { id: 'playlists', label: 'Playlists', icon: ListVideo },
];

export function Sidebar() {
  const activeRoute = useAppStore((s) => s.activeRoute);
  const setActiveRoute = useAppStore((s) => s.setActiveRoute);

  return (
    <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-zinc-800/80 bg-surface-900/70 p-3">
      <nav className="space-y-1" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveRoute(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-accent-500/15 text-accent-400'
                  : 'text-zinc-400 hover:bg-surface-800 hover:text-zinc-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-zinc-800/80 pt-3">
        <button
          type="button"
          onClick={() => setActiveRoute('settings')}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            activeRoute === 'settings'
              ? 'bg-accent-500/15 text-accent-400'
              : 'text-zinc-400 hover:bg-surface-800 hover:text-zinc-100'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}

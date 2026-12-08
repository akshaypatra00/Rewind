import { Minus, Square, Copy, X, Play } from 'lucide-react';
import { ipcClient } from '@/services/ipcClient';
import { useWindowState } from '@/hooks/useWindowState';

export function TitleBar() {
  const windowState = useWindowState();

  return (
    <header className="app-drag flex h-10 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-surface-950 px-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-accent-500/20 text-accent-400">
          <Play className="h-3.5 w-3.5 fill-current" />
        </div>
        <span className="text-xs font-semibold tracking-wide text-zinc-200">REWIND</span>
        <span className="rounded border border-zinc-800 bg-surface-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
          Offline Desktop
        </span>
      </div>

      <div className="app-no-drag flex h-full items-center">
        <button
          type="button"
          onClick={() => void ipcClient.minimizeWindow()}
          aria-label="Minimize window"
          className="flex h-full w-11 items-center justify-center text-zinc-400 transition-colors hover:bg-zinc-800/70 hover:text-zinc-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void ipcClient.toggleMaximizeWindow()}
          aria-label={windowState.isMaximized ? 'Restore window' : 'Maximize window'}
          className="flex h-full w-11 items-center justify-center text-zinc-400 transition-colors hover:bg-zinc-800/70 hover:text-zinc-100"
        >
          {windowState.isMaximized ? (
            <Copy className="h-3.5 w-3.5" />
          ) : (
            <Square className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void ipcClient.closeWindow()}
          aria-label="Close window"
          className="flex h-full w-11 items-center justify-center text-zinc-400 transition-colors hover:bg-red-600/90 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

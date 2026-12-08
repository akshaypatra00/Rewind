import { useEffect, useState } from 'react';
import { Keyboard, Palette, Play, RotateCcw, Subtitles } from 'lucide-react';
import { DEFAULT_APP_SETTINGS, type AppSettings, type ResumeBehavior } from '@shared/types/library';
import { ipcClient } from '@/services/ipcClient';

const SHORTCUTS = [
  { key: 'Space', action: 'Play / Pause' },
  { key: 'Left / Right', action: 'Seek -5s / +5s' },
  { key: 'Shift + Left / Right', action: 'Fine seek -1s / +1s' },
  { key: 'Up / Down', action: 'Volume +5% / -5%' },
  { key: 'M', action: 'Mute / Unmute' },
  { key: 'F', action: 'Toggle Fullscreen' },
  { key: '[ / ]', action: 'Decrease / Increase speed' },
  { key: 'C', action: 'Cycle subtitle track' },
  { key: 'A', action: 'Cycle audio track' },
  { key: 'S', action: 'Capture screenshot' },
  { key: 'N / P', action: 'Next / Previous in playlist' },
];

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    void ipcClient.settings.get().then(setSettings);
  }, []);

  const update = async (partial: Partial<AppSettings>) => {
    const next = await ipcClient.settings.update(partial);
    setSettings(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Settings</h1>
          <p className="text-xs text-zinc-400">
            Configure playback defaults, resume memory, subtitles, and appearance.
          </p>
        </div>
        {savedNotice && (
          <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs text-emerald-300">
            Saved
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-surface-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <Play className="h-4 w-4 text-accent-400" />
            Playback
          </h2>

          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">Default playback speed</span>
              <select
                value={settings.defaultSpeed}
                onChange={(e) => void update({ defaultSpeed: Number(e.target.value) })}
                className="h-8 rounded-md border border-zinc-800 bg-surface-950 px-2.5 text-xs text-zinc-100"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">Default volume ({settings.defaultVolume}%)</span>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={settings.defaultVolume}
                onChange={(e) => void update({ defaultVolume: Number(e.target.value) })}
                className="w-36 accent-accent-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">Auto-play next item in playlist</span>
              <input
                type="checkbox"
                checked={settings.autoPlayNext}
                onChange={(e) => void update({ autoPlayNext: e.target.checked })}
                className="h-4 w-4 accent-accent-500"
              />
            </label>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-surface-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <RotateCcw className="h-4 w-4 text-accent-400" />
            Resume Behaviour
          </h2>

          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">When opening a previously played video</span>
              <select
                value={settings.resumeBehavior}
                onChange={(e) => void update({ resumeBehavior: e.target.value as ResumeBehavior })}
                className="h-8 rounded-md border border-zinc-800 bg-surface-950 px-2.5 text-xs text-zinc-100"
              >
                <option value="auto">Auto-resume (MX style)</option>
                <option value="restart">Always start from beginning</option>
              </select>
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">
                Mark completed at ({Math.round(settings.completionThreshold * 100)}%)
              </span>
              <input
                type="range"
                min={80}
                max={98}
                step={1}
                value={Math.round(settings.completionThreshold * 100)}
                onChange={(e) => void update({ completionThreshold: Number(e.target.value) / 100 })}
                className="w-36 accent-accent-500"
              />
            </label>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-surface-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <Subtitles className="h-4 w-4 text-sky-400" />
            Subtitles &amp; Appearance
          </h2>

          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">Preferred subtitle language</span>
              <input
                type="text"
                value={settings.subtitleDefaultLanguage}
                onChange={(e) => void update({ subtitleDefaultLanguage: e.target.value })}
                placeholder="eng"
                className="h-8 w-24 rounded-md border border-zinc-800 bg-surface-950 px-2.5 text-xs text-zinc-100"
              />
            </label>

            <label className="flex items-center justify-between gap-4">
              <span className="text-zinc-300">Default library layout</span>
              <select
                value={settings.libraryViewMode}
                onChange={(e) => void update({ libraryViewMode: e.target.value as 'grid' | 'list' })}
                className="h-8 rounded-md border border-zinc-800 bg-surface-950 px-2.5 text-xs text-zinc-100"
              >
                <option value="grid">Grid View</option>
                <option value="list">List View</option>
              </select>
            </label>

            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-zinc-300">
                <Palette className="h-3.5 w-3.5 text-zinc-400" />
                Theme
              </span>
              <span className="text-xs text-zinc-400">Charcoal Dark (Native Windows)</span>
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-surface-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <Keyboard className="h-4 w-4 text-emerald-400" />
            Keyboard Shortcuts
          </h2>
          <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
            {SHORTCUTS.map((sc) => (
              <div
                key={sc.key}
                className="flex items-center justify-between rounded-md border border-zinc-800/70 bg-surface-950/80 px-2.5 py-1.5"
              >
                <span className="text-zinc-400">{sc.action}</span>
                <kbd className="rounded bg-surface-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">
                  {sc.key}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

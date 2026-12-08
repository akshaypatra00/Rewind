import { useState } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type {
  AspectRatioPreset,
  VideoEqualizer,
  VideoRotation,
} from '@native/playback-engine/PlaybackEngine';
import { ipcClient } from '@/services/ipcClient';

interface PlayerEffectsPanelProps {
  onClose: () => void;
}

const DEFAULT_EQ: VideoEqualizer = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  gamma: 0,
};

export function PlayerEffectsPanel({ onClose }: PlayerEffectsPanelProps) {
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>('auto');
  const [rotation, setRotation] = useState<VideoRotation>(0);
  const [zoom, setZoom] = useState<number>(0);
  const [eq, setEq] = useState<VideoEqualizer>(DEFAULT_EQ);
  const [audioDelay, setAudioDelay] = useState<number>(0);
  const [subDelay, setSubDelay] = useState<number>(0);

  const handleAspectChange = (ratio: AspectRatioPreset) => {
    setAspectRatio(ratio);
    void ipcClient.player.setAspectRatio(ratio);
  };

  const handleRotate = () => {
    const next = (((rotation + 90) % 360) as VideoRotation);
    setRotation(next);
    void ipcClient.player.setRotation(next);
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    void ipcClient.player.setZoom(nextZoom);
  };

  const handleEqChange = (key: keyof VideoEqualizer, value: number) => {
    const next = { ...eq, [key]: value };
    setEq(next);
    void ipcClient.player.setEqualizer({ [key]: value });
  };

  const handleResetEq = () => {
    setEq(DEFAULT_EQ);
    void ipcClient.player.setEqualizer(DEFAULT_EQ);
  };

  const handleAudioDelay = (next: number) => {
    const rounded = Number(Math.max(-10, Math.min(10, next)).toFixed(2));
    setAudioDelay(rounded);
    void ipcClient.player.setAudioDelay(rounded);
  };

  const handleSubDelay = (next: number) => {
    const rounded = Number(Math.max(-10, Math.min(10, next)).toFixed(2));
    setSubDelay(rounded);
    void ipcClient.player.setSubtitleDelay(rounded);
  };

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l border-zinc-800/80 bg-surface-950 p-4 text-xs">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
          <SlidersHorizontal className="h-4 w-4 text-accent-400" />
          Effects &amp; Sync
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-zinc-400 hover:bg-surface-800 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
        <div className="space-y-2">
          <p className="font-semibold uppercase tracking-wider text-zinc-500">Geometry</p>

          <label className="flex items-center justify-between">
            <span className="text-zinc-300">Aspect Ratio</span>
            <select
              value={aspectRatio}
              onChange={(e) => handleAspectChange(e.target.value as AspectRatioPreset)}
              className="h-7 rounded border border-zinc-800 bg-surface-900 px-2 text-xs text-zinc-100"
            >
              <option value="auto">Auto</option>
              <option value="16:9">16:9</option>
              <option value="4:3">4:3</option>
              <option value="21:9">21:9</option>
              <option value="1:1">1:1</option>
            </select>
          </label>

          <div className="flex items-center justify-between">
            <span className="text-zinc-300">Rotation ({rotation}°)</span>
            <button
              type="button"
              onClick={handleRotate}
              className="rounded border border-zinc-800 bg-surface-900 px-2.5 py-1 text-zinc-200 hover:bg-surface-800"
            >
              Rotate 90°
            </button>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Zoom</span>
              <span>{Math.round(Math.pow(2, zoom) * 100)}%</span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={1.5}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="w-full accent-accent-500"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-zinc-800/80 pt-4">
          <div className="flex items-center justify-between">
            <p className="font-semibold uppercase tracking-wider text-zinc-500">Video Adjustments</p>
            <button
              type="button"
              onClick={handleResetEq}
              className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          {(['brightness', 'contrast', 'saturation', 'gamma'] as const).map((key) => (
            <label key={key} className="block space-y-1">
              <div className="flex justify-between capitalize text-zinc-300">
                <span>{key}</span>
                <span>{eq[key]}</span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                step={2}
                value={eq[key]}
                onChange={(e) => handleEqChange(key, Number(e.target.value))}
                className="w-full accent-accent-500"
              />
            </label>
          ))}
        </div>

        <div className="space-y-3 border-t border-zinc-800/80 pt-4">
          <p className="font-semibold uppercase tracking-wider text-zinc-500">Track Sync</p>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-zinc-300">
              <span>Audio Delay</span>
              <span className="tabular-nums">{audioDelay.toFixed(2)}s</span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleAudioDelay(audioDelay - 0.1)}
                className="flex-1 rounded border border-zinc-800 bg-surface-900 py-1 hover:bg-surface-800"
              >
                -0.1s
              </button>
              <button
                type="button"
                onClick={() => handleAudioDelay(0)}
                className="rounded border border-zinc-800 bg-surface-900 px-2.5 py-1 hover:bg-surface-800"
              >
                0s
              </button>
              <button
                type="button"
                onClick={() => handleAudioDelay(audioDelay + 0.1)}
                className="flex-1 rounded border border-zinc-800 bg-surface-900 py-1 hover:bg-surface-800"
              >
                +0.1s
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-zinc-300">
              <span>Subtitle Delay</span>
              <span className="tabular-nums">{subDelay.toFixed(2)}s</span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleSubDelay(subDelay - 0.1)}
                className="flex-1 rounded border border-zinc-800 bg-surface-900 py-1 hover:bg-surface-800"
              >
                -0.1s
              </button>
              <button
                type="button"
                onClick={() => handleSubDelay(0)}
                className="rounded border border-zinc-800 bg-surface-900 px-2.5 py-1 hover:bg-surface-800"
              >
                0s
              </button>
              <button
                type="button"
                onClick={() => handleSubDelay(subDelay + 0.1)}
                className="flex-1 rounded border border-zinc-800 bg-surface-900 py-1 hover:bg-surface-800"
              >
                +0.1s
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

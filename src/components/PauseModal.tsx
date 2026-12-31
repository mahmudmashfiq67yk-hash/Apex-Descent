import React from 'react';
import { Home, Play, RotateCcw } from 'lucide-react';
import { GameSettings } from '../game/types';

interface PauseModalProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  settings,
  onUpdateSettings,
  onResume,
  onRestart,
  onQuitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090f]/82 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0c121d] p-5 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <h2 className="font-display text-center text-2xl font-extrabold tracking-wide text-white">
          PAUSED
        </h2>

        {/* Compact Action Buttons */}
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="font-display flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-extrabold tracking-wider text-[#080c12] active:scale-[0.98] hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            RESUME
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] text-xs font-semibold text-white active:scale-[0.98] hover:border-white/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
            <button
              type="button"
              onClick={onQuitToTitle}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] text-xs font-semibold text-white active:scale-[0.98] hover:border-white/25"
            >
              <Home className="h-3.5 w-3.5" />
              Title
            </button>
          </div>
        </div>

        {/* Race & Mobile Settings */}
        <div className="mt-5 flex flex-col gap-2.5 border-t border-white/10 pt-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-white/70">Touch Steering</span>
            <div className="flex rounded-lg bg-white/6 p-0.5">
              {(['buttons', 'drag'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, steerMode: m })}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${
                    settings.steerMode === m
                      ? 'bg-amber-500 text-[#080c12]'
                      : 'text-white/65'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-white/70">Auto Throttle</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ ...settings, autoAccel: !settings.autoAccel })
              }
              className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${
                settings.autoAccel
                  ? 'bg-emerald-500/25 text-emerald-300'
                  : 'bg-white/8 text-white/60'
              }`}
            >
              {settings.autoAccel ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-white/70">Graphics</span>
            <div className="flex rounded-lg bg-white/6 p-0.5">
              {(['high', 'balanced'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, quality: q })}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${
                    settings.quality === q
                      ? 'bg-amber-500 text-[#080c12]'
                      : 'text-white/65'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-white/70">Audio</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ ...settings, muted: !settings.muted })
              }
              className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${
                !settings.muted
                  ? 'bg-emerald-500/25 text-emerald-300'
                  : 'bg-white/8 text-white/60'
              }`}
            >
              {settings.muted ? 'Muted' : 'On'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

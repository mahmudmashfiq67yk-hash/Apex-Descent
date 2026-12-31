import React from 'react';
import { Play, Wrench, Trophy, Volume2, VolumeX } from 'lucide-react';
import {
  TRACK_LIST,
  TrackId,
  VEHICLE_SPECS,
  VehicleId,
  formatTime,
} from '../game/types';

interface TitleScreenProps {
  selectedTrack: TrackId;
  vehicleId: VehicleId;
  credits: number;
  muted: boolean;
  bestTime: number | null;
  onSelectTrack: (id: TrackId) => void;
  onStartRace: () => void;
  onOpenGarage: () => void;
  onOpenLeaderboard: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedTrack,
  vehicleId,
  credits,
  muted,
  bestTime,
  onSelectTrack,
  onStartRace,
  onOpenGarage,
  onOpenLeaderboard,
  onToggleMute,
}) => {
  const activeTrack =
    TRACK_LIST.find((t) => t.id === selectedTrack) ?? TRACK_LIST[0];
  const vehicle = VEHICLE_SPECS[vehicleId];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top quiet scrim for title contrast without blocking the 3D car */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#070b12]/80 via-[#070b12]/35 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-[#070b12]/90 via-[#070b12]/50 to-transparent" />

      {/* Top Bar: Bespoke SVG Wordmark + Quiet Utility */}
      <div className="relative z-10 flex items-start justify-between px-5 pt-safe sm:px-8 sm:pt-6">
        <div className="flex flex-col gap-1.5">
          {/* Bespoke inline SVG Title Lockup */}
          <svg
            viewBox="0 0 380 64"
            className="h-11 w-auto sm:h-14 drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]"
            role="img"
            aria-label="Apex Descent"
          >
            <defs>
              <linearGradient id="apexAccent" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#ef4444" />
              </linearGradient>
            </defs>
            {/* Geometric mountain chevron mark */}
            <path
              d="M4 50 L24 12 L38 38 L46 24 L62 50 Z"
              fill="url(#apexAccent)"
            />
            <path
              d="M24 12 L31 26 L22 30 L17 24 Z"
              fill="rgba(255,255,255,0.85)"
            />
            <path
              d="M4 54 L62 54"
              stroke="rgba(255,255,255,0.38)"
              strokeWidth="2.5"
            />
            <text
              x="76"
              y="34"
              fill="#f8fafc"
              fontFamily="Oxanium, sans-serif"
              fontWeight="800"
              fontSize="33"
              letterSpacing="2.5"
            >
              APEX
            </text>
            <text
              x="76"
              y="56"
              fill="#f59e0b"
              fontFamily="Oxanium, sans-serif"
              fontWeight="700"
              fontSize="20"
              letterSpacing="7.5"
            >
              DESCENT
            </text>
          </svg>
          <div className="flex items-center gap-2 text-xs font-medium text-white/75 pl-1">
            <span>{vehicle.name}</span>
            <span aria-hidden="true" className="text-white/35">·</span>
            <span className="tabular-nums text-amber-400">
              {credits.toLocaleString()} CR
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#0c121c]/85 text-white/90 transition-transform active:scale-95 hover:border-white/30"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Bottom Launch Dock */}
      <div className="relative z-10 flex flex-col gap-3 px-4 pb-safe sm:px-8 sm:pb-7">
        {/* Track Selector Segmented Strip */}
        <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-[#0a0f18]/85 p-1">
            {TRACK_LIST.map((t) => {
              const active = t.id === selectedTrack;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrack(t.id)}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:px-3.5 ${
                    active
                      ? 'bg-amber-500 text-[#090d14]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {t.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-white/75 sm:justify-end">
            <span>{activeTrack.region}</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span>{activeTrack.difficulty}</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span className="tabular-nums text-white/90">
              {bestTime !== null ? `PB ${formatTime(bestTime)}` : `Gold ${formatTime(activeTrack.goldTime)}`}
            </span>
          </div>
        </div>

        {/* Primary Action Row */}
        <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center gap-2.5">
          <button
            type="button"
            onClick={onStartRace}
            className="font-display flex h-13 flex-[2] items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 text-base font-extrabold tracking-wider text-[#080c12] shadow-[0_8px_28px_rgba(245,158,11,0.35)] transition-transform active:scale-[0.98] hover:bg-amber-400"
          >
            <Play className="h-5 w-5 fill-current" />
            RACE
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="flex h-13 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0e1522]/90 px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] hover:border-white/30"
          >
            <Wrench className="h-4 w-4 text-amber-400" />
            <span className="whitespace-nowrap">Garage</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex h-13 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0e1522]/90 px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] hover:border-white/30"
          >
            <Trophy className="h-4 w-4 text-cyan-400" />
            <span className="whitespace-nowrap">Ranks</span>
          </button>
        </div>

        {/* Single flat control hint */}
        <p className="text-center text-[11px] font-medium tracking-wide text-white/55">
          A / D or Touch Steer · Space Nitro · S Brake / Drift · C Camera · Esc Pause
        </p>
      </div>
    </div>
  );
};

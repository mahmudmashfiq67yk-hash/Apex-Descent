import React, { useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GameSettings,
  HudSnapshot,
  InputState,
  formatDelta,
  formatTime,
} from '../game/types';

interface RaceHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onInputChange: (next: Partial<InputState>) => void;
  onPause: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
}

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  settings,
  onInputChange,
  onPause,
  onToggleMute,
  onCycleCamera,
}) => {
  const dragOriginRef = useRef<{ id: number; x: number } | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);

  const nitroPct = Math.round(hud.nitro * 100);
  const nitroRadius = 31;
  const nitroCirc = 2 * Math.PI * nitroRadius;
  const nitroDashOffset = nitroCirc * (1 - hud.nitro);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = { id: e.pointerId, x: e.clientX };
    setDragOffsetPx(0);
    onInputChange({ useAnalogSteer: true, analogSteer: 0 });
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current || dragOriginRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const maxRange = 64;
    const norm = Math.max(-1, Math.min(1, dx / maxRange));
    setDragOffsetPx(norm * 36);
    onInputChange({ useAnalogSteer: true, analogSteer: norm });
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current || dragOriginRef.current.id !== e.pointerId) return;
    dragOriginRef.current = null;
    setDragOffsetPx(0);
    onInputChange({ useAnalogSteer: false, analogSteer: 0 });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden">
      {/* Subtle radial edge vignette during active Nitro for pure speed sensation */}
      {hud.nitroActive && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{
            background:
              'radial-gradient(circle at center, rgba(6,182,212,0) 52%, rgba(6,182,212,0.18) 100%)',
          }}
        />
      )}

      {/* Top Perimeter Status Clusters */}
      <div className="flex items-start justify-between px-3 pt-safe sm:px-6 sm:pt-4">
        {/* Top-Left: Live Rank, Progress Bar & Split Delta */}
        <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-[#080d15]/78 px-3 py-2">
          <div className="flex items-baseline gap-2.5">
            <div className="font-display flex items-baseline gap-0.5 leading-none">
              <span className="text-[11px] font-semibold text-white/55">P</span>
              <span className="text-2xl font-extrabold tabular-nums text-amber-400">
                {hud.rankLive}
              </span>
              <span className="text-xs font-semibold tabular-nums text-white/45">
                /{hud.totalRacers}
              </span>
            </div>
            <div className="h-4 w-px bg-white/15" />
            <span className="font-display text-sm font-bold tabular-nums text-white">
              {hud.distanceMeters}
              <span className="text-[11px] font-medium text-white/50">
                /{hud.totalMeters}m
              </span>
            </span>
          </div>

          <div className="h-1.5 w-36 overflow-hidden rounded-full bg-white/15 sm:w-44">
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-75"
              style={{ width: `${Math.min(100, Math.round(hud.progress * 100))}%` }}
            />
          </div>

          {hud.splitDeltaSec !== null && (
            <div
              className={`text-[11px] font-bold tabular-nums ${
                hud.splitDeltaSec <= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatDelta(hud.splitDeltaSec)} vs pace
            </div>
          )}
        </div>

        {/* Top-Right: Timer, Smash/Drift Counters & Utility Buttons */}
        <div className="flex items-start gap-2">
          <div className="flex flex-col items-end gap-0.5 rounded-xl border border-white/10 bg-[#080d15]/78 px-3 py-2">
            <span className="font-display text-xl font-extrabold leading-none tabular-nums text-white sm:text-2xl">
              {formatTime(hud.elapsedSec)}
            </span>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-white/65">
              <span className="tabular-nums">{hud.smashes} smash</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="tabular-nums text-cyan-300">
                {hud.driftScore + hud.currentDriftPoints} pts
              </span>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col gap-1.5 sm:flex-row">
            <button
              type="button"
              onClick={onCycleCamera}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#080d15]/82 text-white/85 active:scale-95"
              aria-label="Switch camera"
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#080d15]/82 text-white/85 active:scale-95 sm:flex"
              aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {settings.muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onPause}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#080d15]/82 text-white active:scale-95"
              aria-label="Pause race"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Center Transient Countdown / Event Toast (never obstructs road permanently) */}
      <div className="pointer-events-none relative flex flex-1 flex-col items-center justify-start pt-8 sm:pt-12">
        {hud.phase === 'countdown' && hud.countdownValue > 0 && (
          <div className="font-display text-8xl font-extrabold tabular-nums text-amber-400 drop-shadow-[0_6px_28px_rgba(0,0,0,0.8)] sm:text-9xl">
            {hud.countdownValue}
          </div>
        )}

        {hud.eventLabel && hud.phase === 'racing' && (
          <div
            key={hud.eventSeq}
            className="font-display rounded-lg bg-[#080d15]/78 px-4 py-1 text-lg font-extrabold tracking-wider text-amber-400 shadow-lg sm:text-xl"
          >
            {hud.eventLabel}
          </div>
        )}

        {hud.drafting && (
          <div className="mt-1.5 font-display text-xs font-extrabold tracking-widest text-amber-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            SLIPSTREAM · +NOS
          </div>
        )}

        {hud.drifting && hud.currentDriftPoints >= 30 && (
          <div className="mt-2 font-display text-sm font-bold tabular-nums text-cyan-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            DRIFT +{hud.currentDriftPoints}
          </div>
        )}

        {hud.comboCount >= 2 && (
          <div className="mt-1.5 flex items-center gap-2">
            <span className="font-display text-xs font-bold tabular-nums text-orange-400">
              COMBO x{hud.comboCount}
            </span>
            <div className="h-1 w-14 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-orange-400"
                style={{ width: `${Math.round(hud.comboTimer * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Zone: Touch Controls + Central Speed/Gear/Nitro Cluster */}
      <div className="flex items-end justify-between px-3 pb-safe sm:px-6 sm:pb-5">
        {/* Left Thumb Zone: Steering Controls */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          {settings.steerMode === 'drag' ? (
            <div
              onPointerDown={handleDragStart}
              onPointerMove={handleDragMove}
              onPointerUp={handleDragEnd}
              onPointerCancel={handleDragEnd}
              className="relative flex h-18 w-36 items-center justify-center rounded-2xl border border-white/18 bg-[#080d15]/62 active:border-amber-400/70 sm:h-20 sm:w-40"
              aria-label="Drag left or right to steer"
            >
              <div className="h-1 w-20 rounded-full bg-white/20" />
              <div
                className="absolute flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-500/30 transition-transform duration-75"
                style={{ transform: `translateX(${dragOffsetPx}px)` }}
              >
                <div className="h-3 w-3 rounded-full bg-amber-400" />
              </div>
              <span className="pointer-events-none absolute bottom-1 text-[9px] font-semibold tracking-wider text-white/45">
                STEER
              </span>
            </div>
          ) : (
            <>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onInputChange({ steerLeft: true, useAnalogSteer: false });
                }}
                onPointerUp={() => onInputChange({ steerLeft: false })}
                onPointerCancel={() => onInputChange({ steerLeft: false })}
                onLostPointerCapture={() => onInputChange({ steerLeft: false })}
                className="flex h-17 w-17 items-center justify-center rounded-2xl border border-white/20 bg-[#080d15]/68 text-white active:scale-95 active:border-amber-400 active:bg-amber-500/30 sm:h-16 sm:w-16"
                aria-label="Steer left"
              >
                <ChevronLeft className="h-9 w-9" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onInputChange({ steerRight: true, useAnalogSteer: false });
                }}
                onPointerUp={() => onInputChange({ steerRight: false })}
                onPointerCancel={() => onInputChange({ steerRight: false })}
                onLostPointerCapture={() => onInputChange({ steerRight: false })}
                className="flex h-17 w-17 items-center justify-center rounded-2xl border border-white/20 bg-[#080d15]/68 text-white active:scale-95 active:border-amber-400 active:bg-amber-500/30 sm:h-16 sm:w-16"
                aria-label="Steer right"
              >
                <ChevronRight className="h-9 w-9" />
              </button>
            </>
          )}
        </div>

        {/* Center Compact Digital Instrument Cluster */}
        <div className="mb-1 flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-[#080d15]/80 px-3.5 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-extrabold leading-none tabular-nums text-white sm:text-4xl">
              {hud.speedKmh}
            </span>
            <div className="flex flex-col items-start leading-tight">
              <span className="font-display text-xs font-bold tabular-nums text-amber-400">
                G{hud.gear}
              </span>
              <span className="text-[9px] font-semibold tracking-wider text-white/50">
                KM/H
              </span>
            </div>
          </div>
          {/* Linear Nitro Bar */}
          <div className="flex w-28 items-center gap-1.5 sm:w-36">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  hud.nitroActive ? 'bg-cyan-300' : 'bg-cyan-500'
                }`}
                style={{ width: `${nitroPct}%` }}
              />
            </div>
            <span className="text-[10px] font-bold tabular-nums text-cyan-300">
              {nitroPct}
            </span>
          </div>
        </div>

        {/* Right Thumb Zone: Brake/Drift & Radial Nitro Trigger */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onInputChange({ brake: true });
            }}
            onPointerUp={() => onInputChange({ brake: false })}
            onPointerCancel={() => onInputChange({ brake: false })}
            onLostPointerCapture={() => onInputChange({ brake: false })}
            className="flex h-15 w-15 flex-col items-center justify-center rounded-2xl border border-rose-400/35 bg-[#1b0d12]/78 text-[10px] font-bold tracking-wider text-rose-200 active:scale-95 active:border-rose-400 active:bg-rose-500/40 sm:h-16 sm:w-16"
            aria-label="Brake and drift"
          >
            DRIFT
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onInputChange({ nitro: true });
            }}
            onPointerUp={() => onInputChange({ nitro: false })}
            onPointerCancel={() => onInputChange({ nitro: false })}
            onLostPointerCapture={() => onInputChange({ nitro: false })}
            className={`relative flex h-18 w-18 items-center justify-center rounded-full border transition-transform active:scale-95 sm:h-19 sm:w-19 ${
              hud.nitroActive
                ? 'border-cyan-200 bg-cyan-500/45 shadow-[0_0_24px_rgba(34,211,238,0.65)]'
                : 'border-cyan-400/40 bg-[#081722]/82'
            }`}
            aria-label="Activate nitro boost"
          >
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
              viewBox="0 0 72 72"
            >
              <circle
                cx="36"
                cy="36"
                r={nitroRadius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="4.5"
              />
              <circle
                cx="36"
                cy="36"
                r={nitroRadius}
                fill="none"
                stroke={hud.nitroActive ? '#a5f3fc' : '#22d3ee'}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={nitroCirc}
                strokeDashoffset={nitroDashOffset}
              />
            </svg>
            <div className="flex flex-col items-center">
              <Flame
                className={`h-5 w-5 ${
                  hud.nitro > 0.05 ? 'text-cyan-300' : 'text-white/30'
                }`}
              />
              <span className="text-[9px] font-extrabold tracking-wider text-white">
                NOS
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

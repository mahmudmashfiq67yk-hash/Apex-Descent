import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, Play } from 'lucide-react';
import {
  NITRO_COLOR_OPTIONS,
  PAINT_OPTIONS,
  PaintFinish,
  RIM_FINISH_OPTIONS,
  RimStyle,
  SpoilerStyle,
  UPGRADE_COSTS,
  UpgradeLevels,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  VehicleCustomization,
  VehicleId,
  getEffectiveSpecs,
} from '../game/types';

type GarageTab = 'vehicle' | 'paint' | 'aero' | 'upgrades';

interface GarageModalProps {
  credits: number;
  unlockedVehicles: VehicleId[];
  customization: VehicleCustomization;
  onUpdateCustomization: (next: VehicleCustomization) => void;
  onBuyVehicle: (id: VehicleId) => void;
  onBuyUpgrade: (stat: keyof UpgradeLevels) => void;
  onBack: () => void;
  onRace: () => void;
}

const RIM_STYLES: { id: RimStyle; label: string }[] = [
  { id: 'twin_spoke', label: 'Twin Spoke' },
  { id: 'aero_dish', label: 'Aero Dish' },
  { id: 'multi_mesh', label: 'Multi Mesh' },
];

const SPOILERS: { id: SpoilerStyle; label: string }[] = [
  { id: 'none', label: 'Clean Deck' },
  { id: 'lip', label: 'Street Lip' },
  { id: 'gt_wing', label: 'Carbon GT' },
];

const FINISHES: { id: PaintFinish; label: string }[] = [
  { id: 'gloss', label: 'Gloss' },
  { id: 'matte', label: 'Matte' },
  { id: 'pearl', label: 'Pearl' },
];

export const GarageModal: React.FC<GarageModalProps> = ({
  credits,
  unlockedVehicles,
  customization,
  onUpdateCustomization,
  onBuyVehicle,
  onBuyUpgrade,
  onBack,
  onRace,
}) => {
  const [tab, setTab] = useState<GarageTab>('vehicle');
  const activeSpec = VEHICLE_SPECS[customization.vehicleId];
  const upgrades = customization.upgrades[customization.vehicleId];
  const eff = getEffectiveSpecs(customization.vehicleId, upgrades);

  const speedPct = Math.min(100, Math.round(((eff.topSpeed - 52) / 30) * 100));
  const accelPct = Math.min(100, Math.round(((eff.accel - 16) / 18) * 100));
  const gripPct = Math.min(100, Math.round(((eff.handling - 0.85) / 0.72) * 100));
  const nitroPct = Math.min(100, Math.round(((eff.nitroDuration - 2.4) / 2.8) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 pt-safe sm:px-6 sm:pt-5">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-[#0a0f18]/90 px-3.5 text-sm font-semibold text-white transition-transform active:scale-95 hover:border-white/30"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-[#0a0f18]/90 px-4 py-2">
          <span className="font-display text-sm font-bold text-white">
            {activeSpec.name}
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="tabular-nums text-sm font-bold text-amber-400">
            {credits.toLocaleString()} CR
          </span>
        </div>

        <button
          type="button"
          onClick={onRace}
          className="pointer-events-auto font-display flex h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-extrabold tracking-wide text-[#080c12] transition-transform active:scale-95 hover:bg-amber-400"
        >
          <Play className="h-4 w-4 fill-current" />
          RACE
        </button>
      </div>

      {/* Subtle drag hint floating over empty sky area */}
      <div className="pointer-events-none mb-auto mt-2 text-center">
        <span className="text-[11px] font-medium text-white/55">
          Drag car to rotate 360°
        </span>
      </div>

      {/* Bottom Consolidated Customization Dock (leaves center 3D car clear!) */}
      <div className="pointer-events-auto mx-auto mb-safe w-full max-w-4xl px-3 sm:px-5 sm:pb-4">
        <div className="overflow-hidden rounded-2xl border border-white/12 bg-[#0a0f18]/92 shadow-[0_14px_42px_rgba(0,0,0,0.65)]">
          {/* Tab Bar + Live Stat Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-1 rounded-lg bg-white/6 p-1">
              {(
                [
                  { id: 'vehicle', label: 'Vehicle' },
                  { id: 'paint', label: 'Paint' },
                  { id: 'aero', label: 'Wheels & Aero' },
                  { id: 'upgrades', label: 'Upgrades' },
                ] as { id: GarageTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-amber-500 text-[#080c12]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Compact Live Stat Bars */}
            <div className="hidden items-center gap-3 md:flex">
              {[
                { label: 'SPD', pct: speedPct },
                { label: 'ACC', pct: accelPct },
                { label: 'GRP', pct: gripPct },
                { label: 'NOS', pct: nitroPct },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold tracking-wider text-white/55">
                    {s.label}
                  </span>
                  <div className="h-1.5 w-12 overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-200"
                      style={{ width: `${s.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Tab Controls */}
          <div className="p-3 sm:p-4">
            {tab === 'vehicle' && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {VEHICLE_ORDER.map((vid) => {
                  const spec = VEHICLE_SPECS[vid];
                  const unlocked = unlockedVehicles.includes(vid);
                  const selected = customization.vehicleId === vid;
                  const canAfford = credits >= spec.cost;
                  return (
                    <button
                      key={vid}
                      type="button"
                      onClick={() => {
                        if (unlocked) {
                          onUpdateCustomization({ ...customization, vehicleId: vid });
                        } else if (canAfford) {
                          onBuyVehicle(vid);
                        }
                      }}
                      className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                        selected
                          ? 'border-amber-500 bg-amber-500/12'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                      } ${!unlocked && !canAfford ? 'opacity-55' : ''}`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white">
                          {spec.name}
                        </span>
                        {selected ? (
                          <Check className="h-4 w-4 text-amber-400" />
                        ) : unlocked ? (
                          <span className="text-[11px] font-medium text-white/50">
                            Owned
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 tabular-nums text-[11px] font-bold text-amber-400">
                            <Lock className="h-3 w-3" />
                            {spec.cost}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-white/55">
                        {spec.classLabel} · {Math.round(spec.baseTopSpeed * 3.6)} km/h
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'paint' && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {PAINT_OPTIONS.map((p) => {
                    const active = customization.paintId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onUpdateCustomization({ ...customization, paintId: p.id })
                        }
                        className={`flex h-11 items-center gap-2 rounded-xl border px-3 transition-transform active:scale-95 ${
                          active
                            ? 'border-amber-400 bg-white/12'
                            : 'border-white/12 bg-white/[0.03] hover:border-white/25'
                        }`}
                        title={p.name}
                      >
                        <span
                          className="h-5 w-5 rounded-full border border-white/25"
                          style={{ backgroundColor: p.hex }}
                        />
                        <span className="hidden text-xs font-medium text-white/85 lg:inline">
                          {p.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-white/6 p-1">
                  {FINISHES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization({ ...customization, finish: f.id })
                      }
                      className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                        customization.finish === f.id
                          ? 'bg-white text-[#090d14]'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'aero' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-white/55">
                    Rim Style
                  </span>
                  <div className="flex gap-1 rounded-lg bg-white/6 p-1">
                    {RIM_STYLES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          onUpdateCustomization({ ...customization, rimStyle: r.id })
                        }
                        className={`flex-1 whitespace-nowrap rounded-md px-2 py-2 text-[11px] font-semibold transition-colors ${
                          customization.rimStyle === r.id
                            ? 'bg-amber-500 text-[#090d14]'
                            : 'text-white/70 hover:text-white'
                        }`}
                      >
                        {r.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-white/55">
                    Rear Spoiler
                  </span>
                  <div className="flex gap-1 rounded-lg bg-white/6 p-1">
                    {SPOILERS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          onUpdateCustomization({ ...customization, spoiler: s.id })
                        }
                        className={`flex-1 whitespace-nowrap rounded-md px-2 py-2 text-[11px] font-semibold transition-colors ${
                          customization.spoiler === s.id
                            ? 'bg-amber-500 text-[#090d14]'
                            : 'text-white/70 hover:text-white'
                        }`}
                      >
                        {s.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-white/55">
                    Rim Finish & Nitro
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {RIM_FINISH_OPTIONS.map((rf) => (
                        <button
                          key={rf.id}
                          type="button"
                          onClick={() =>
                            onUpdateCustomization({
                              ...customization,
                              rimFinishId: rf.id,
                            })
                          }
                          className={`h-9 w-9 rounded-lg border transition-transform active:scale-95 ${
                            customization.rimFinishId === rf.id
                              ? 'border-amber-400 scale-105'
                              : 'border-white/15'
                          }`}
                          style={{ backgroundColor: rf.hex }}
                          title={rf.name}
                          aria-label={rf.name}
                        />
                      ))}
                    </div>
                    <div className="h-6 w-px bg-white/15" />
                    <div className="flex gap-1.5">
                      {NITRO_COLOR_OPTIONS.map((nc) => (
                        <button
                          key={nc.id}
                          type="button"
                          onClick={() =>
                            onUpdateCustomization({
                              ...customization,
                              nitroColorId: nc.id,
                            })
                          }
                          className={`h-9 w-9 rounded-lg border transition-transform active:scale-95 ${
                            customization.nitroColorId === nc.id
                              ? 'border-white scale-105'
                              : 'border-white/15'
                          }`}
                          style={{ backgroundColor: nc.outerHex }}
                          title={nc.name}
                          aria-label={nc.name}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    { key: 'engine', label: 'Engine & Drive', desc: 'Top speed & acceleration' },
                    { key: 'handling', label: 'Suspension & Grip', desc: 'Turn-in & drift control' },
                    { key: 'nitro', label: 'Nitro System', desc: 'Boost thrust & tank capacity' },
                  ] as { key: keyof UpgradeLevels; label: string; desc: string }[]
                ).map((u) => {
                  const lvl = upgrades[u.key];
                  const isMax = lvl >= 4;
                  const cost = isMax ? 0 : UPGRADE_COSTS[lvl];
                  const canAfford = !isMax && credits >= cost;
                  return (
                    <div
                      key={u.key}
                      className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-white">
                            {u.label}
                          </div>
                          <div className="text-[11px] text-white/50">{u.desc}</div>
                        </div>
                        <span className="tabular-nums text-[11px] font-semibold text-white/75">
                          Lv {lvl}/4
                        </span>
                      </div>
                      <div className="flex gap-1">
                        {[0, 1, 2, 3].map((pip) => (
                          <div
                            key={pip}
                            className={`h-1.5 flex-1 rounded-full ${
                              pip < lvl ? 'bg-amber-400' : 'bg-white/12'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyUpgrade(u.key)}
                        className={`h-9 w-full rounded-lg text-xs font-bold transition-colors ${
                          isMax
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : canAfford
                            ? 'bg-amber-500 text-[#080c12] hover:bg-amber-400'
                            : 'bg-white/8 text-white/35'
                        }`}
                      >
                        {isMax ? 'Maxed' : `Upgrade · ${cost} CR`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

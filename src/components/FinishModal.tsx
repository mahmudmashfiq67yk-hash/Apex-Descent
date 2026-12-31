import React from 'react';
import {
  ArrowRight,
  Medal,
  RotateCcw,
  Trophy,
  Wrench,
} from 'lucide-react';
import {
  RaceResult,
  TRACK_LIST,
  TRACK_MAP,
  formatTime,
} from '../game/types';

interface FinishModalProps {
  result: RaceResult;
  onRaceAgain: () => void;
  onNextTrack: () => void;
  onOpenGarage: () => void;
  onOpenLeaderboard: () => void;
}

export const FinishModal: React.FC<FinishModalProps> = ({
  result,
  onRaceAgain,
  onNextTrack,
  onOpenGarage,
  onOpenLeaderboard,
}) => {
  const track = TRACK_MAP[result.trackId];
  const currentIdx = TRACK_LIST.findIndex((t) => t.id === result.trackId);
  const nextTrack = TRACK_LIST[(currentIdx + 1) % TRACK_LIST.length];

  const medalStyle =
    result.medal === 'gold'
      ? { color: 'text-amber-300', label: 'GOLD MEDAL' }
      : result.medal === 'silver'
      ? { color: 'text-slate-200', label: 'SILVER MEDAL' }
      : result.medal === 'bronze'
      ? { color: 'text-orange-400', label: 'BRONZE MEDAL' }
      : { color: 'text-white/60', label: 'FINISH' };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090f]/78 p-3 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/14 bg-[#0b111c] p-5 shadow-[0_24px_64px_rgba(0,0,0,0.8)] sm:p-6">
        <div className="flex flex-col items-center text-center">
          <div className={`flex items-center gap-1.5 text-xs font-extrabold tracking-widest ${medalStyle.color}`}>
            <Medal className="h-4 w-4" />
            <span>{medalStyle.label}</span>
          </div>

          <h2 className="font-display mt-1 text-4xl font-extrabold tabular-nums text-white sm:text-5xl">
            {formatTime(result.timeSec)}
          </h2>

          <div className="mt-1 flex items-center gap-2 text-xs text-white/65">
            <span>{track.name}</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span className="font-bold text-amber-400 tabular-nums">
              Rank #{result.rank}
            </span>
            {result.isNewBest && (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span className="font-bold text-emerald-400">New Best</span>
              </>
            )}
          </div>
        </div>

        {/* Key Run Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-center">
          <div>
            <div className="text-[10px] font-medium text-white/50">Top Speed</div>
            <div className="font-display text-lg font-bold tabular-nums text-white">
              {result.topSpeedKmh}
              <span className="ml-0.5 text-[10px] font-normal text-white/50">km/h</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-white/50">Smashed</div>
            <div className="font-display text-lg font-bold tabular-nums text-amber-400">
              {result.smashes}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-white/50">Drift Pts</div>
            <div className="font-display text-lg font-bold tabular-nums text-cyan-300">
              {result.driftScore}
            </div>
          </div>
        </div>

        {/* 6-Car Race Pack Standings */}
        {result.standings && result.standings.length > 0 && (
          <div className="mt-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2">
            <div className="mb-1 text-[10px] font-semibold tracking-wider text-white/45">
              RACE STANDINGS
            </div>
            <div className="flex flex-col gap-0.5 text-xs">
              {result.standings.map((s) => (
                <div
                  key={`${s.rank}-${s.driver}`}
                  className={`flex items-center justify-between rounded-md px-1.5 py-0.5 ${
                    s.isPlayer
                      ? 'bg-amber-500/18 font-bold text-amber-200'
                      : 'text-white/75'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-display w-4 tabular-nums text-white/50">
                      {s.rank}
                    </span>
                    <span>{s.driver}</span>
                  </div>
                  <span className="font-display tabular-nums text-[11px] text-white/60">
                    {s.rank === 1 ? 'LEADER' : `+${s.gapSec.toFixed(2)}s`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Credits Breakdown */}
        <div className="mt-4 flex flex-col gap-1.5 border-t border-white/10 pt-3 text-xs">
          <div className="flex justify-between text-white/65">
            <span>Finish & Medal Bonus</span>
            <span className="tabular-nums">
              +{result.breakdown.finishBonus + result.breakdown.medalBonus}
            </span>
          </div>
          <div className="flex justify-between text-white/65">
            <span>Destructible & Drift Bonus</span>
            <span className="tabular-nums">
              +{result.breakdown.smashBonus + result.breakdown.driftBonus}
            </span>
          </div>
          {result.breakdown.recordBonus > 0 && (
            <div className="flex justify-between text-emerald-400">
              <span>New Personal Record</span>
              <span className="tabular-nums">+{result.breakdown.recordBonus}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between border-t border-white/8 pt-2 text-sm font-bold text-amber-400">
            <span>Credits Earned</span>
            <span className="font-display tabular-nums">
              +{result.creditsEarned} CR
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRaceAgain}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-bold text-white active:scale-[0.98] hover:border-white/30"
            >
              <RotateCcw className="h-4 w-4" />
              Race Again
            </button>
            <button
              type="button"
              onClick={onNextTrack}
              className="font-display flex h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-500 text-xs font-extrabold tracking-wider text-[#080c12] active:scale-[0.98] hover:bg-amber-400"
            >
              {nextTrack.name.split(' ')[0]}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] text-xs font-semibold text-white/85 hover:border-white/25"
            >
              <Wrench className="h-3.5 w-3.5 text-amber-400" />
              Garage
            </button>
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] text-xs font-semibold text-white/85 hover:border-white/25"
            >
              <Trophy className="h-3.5 w-3.5 text-cyan-400" />
              Ranks
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { ArrowLeft, Medal, Play, Trophy } from 'lucide-react';
import {
  LeaderboardEntry,
  TRACK_LIST,
  TrackId,
  VEHICLE_SPECS,
  formatTime,
} from '../game/types';

interface LeaderboardModalProps {
  selectedTrack: TrackId;
  driverName: string;
  leaderboards: Record<TrackId, LeaderboardEntry[]>;
  onSelectTrack: (id: TrackId) => void;
  onChangeDriverName: (name: string) => void;
  onBack: () => void;
  onRace: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  selectedTrack,
  driverName,
  leaderboards,
  onSelectTrack,
  onChangeDriverName,
  onBack,
  onRace,
}) => {
  const track = TRACK_LIST.find((t) => t.id === selectedTrack) ?? TRACK_LIST[0];
  const entries = leaderboards[selectedTrack] ?? [];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b12]/82 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0c121d] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-white transition-transform active:scale-95 hover:border-white/25"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
                <Trophy className="h-5 w-5 text-amber-400" />
                Track Leaderboards
              </h2>
              <p className="text-xs text-white/55">
                {track.region} · {track.lengthMeters}m · {track.elevationDropMeters}m drop
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRace}
            className="font-display flex h-10 items-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-extrabold tracking-wider text-[#080c12] transition-transform active:scale-95 hover:bg-amber-400"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            RACE
          </button>
        </div>

        {/* Track Tabs & Driver Name */}
        <div className="flex flex-col gap-3 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex gap-1 rounded-lg bg-white/6 p-1">
            {TRACK_LIST.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTrack(t.id)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  t.id === selectedTrack
                    ? 'bg-amber-500 text-[#080c12]'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {t.name.split(' ')[0]}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-white/60">
            <span>Callsign</span>
            <input
              type="text"
              value={driverName}
              maxLength={14}
              onChange={(e) => onChangeDriverName(e.target.value)}
              className="h-9 w-32 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 text-xs font-semibold text-white outline-none focus:border-amber-400"
              placeholder="Driver 01"
            />
          </label>
        </div>

        {/* Medal Target Strip */}
        <div className="flex items-center justify-around border-b border-white/8 bg-white/[0.02] px-4 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-amber-300 tabular-nums">
            <Medal className="h-3.5 w-3.5" />
            Gold {formatTime(track.goldTime)}
          </span>
          <span className="flex items-center gap-1.5 text-slate-300 tabular-nums">
            <Medal className="h-3.5 w-3.5" />
            Silver {formatTime(track.silverTime)}
          </span>
          <span className="flex items-center gap-1.5 text-orange-400 tabular-nums">
            <Medal className="h-3.5 w-3.5" />
            Bronze {formatTime(track.bronzeTime)}
          </span>
        </div>

        {/* Leaderboard Table */}
        <div className="game-scroll flex-1 overflow-y-auto px-3 py-2 sm:px-6">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/8 text-[11px] font-medium text-white/45">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Driver</th>
                <th className="hidden py-2 pr-2 sm:table-cell">Car</th>
                <th className="py-2 pr-2 text-right">Top km/h</th>
                <th className="hidden py-2 pr-2 text-right sm:table-cell">Smash</th>
                <th className="py-2 text-right">Time</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, idx) => (
                <tr
                  key={entry.id}
                  className={`border-b border-white/[0.05] ${
                    entry.isPlayer
                      ? 'bg-amber-500/12 text-amber-200'
                      : 'text-white/85'
                  }`}
                >
                  <td className="py-2.5 pr-2 font-display font-bold tabular-nums text-white/60">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 pr-2 font-semibold">
                    {entry.driver}
                    {entry.isPlayer && (
                      <span className="ml-1.5 text-[10px] font-semibold text-amber-400">
                        You
                      </span>
                    )}
                  </td>
                  <td className="hidden py-2.5 pr-2 text-xs text-white/55 sm:table-cell">
                    {VEHICLE_SPECS[entry.vehicleId]?.name ?? entry.vehicleId}
                  </td>
                  <td className="py-2.5 pr-2 text-right tabular-nums text-white/75">
                    {entry.topSpeedKmh}
                  </td>
                  <td className="hidden py-2.5 pr-2 text-right tabular-nums text-white/70 sm:table-cell">
                    {entry.smashes}
                  </td>
                  <td className="py-2.5 text-right font-display font-bold tabular-nums">
                    {formatTime(entry.timeSec)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

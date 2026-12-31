import {
  LeaderboardEntry,
  SaveData,
  TRACK_MAP,
  TrackId,
  VehicleId,
} from './types';

const STORAGE_KEY = 'apex_descent_save_v1';

function createSeededLeaderboards(): Record<TrackId, LeaderboardEntry[]> {
  return {
    alpenglow: [
      { id: 'r-a1', driver: 'L. Moreau', timeSec: 34.42, vehicleId: 'scorpion', topSpeedKmh: 268, smashes: 18, driftScore: 2450, score: 11850, isPlayer: false, createdAt: 1700000001000 },
      { id: 'r-a2', driver: 'K. Takahashi', timeSec: 36.18, vehicleId: 'valkyrie', topSpeedKmh: 254, smashes: 14, driftScore: 2120, score: 10940, isPlayer: false, createdAt: 1700000002000 },
      { id: 'r-a3', driver: 'M. Brenner', timeSec: 38.75, vehicleId: 'kodiak', topSpeedKmh: 241, smashes: 19, driftScore: 1890, score: 10220, isPlayer: false, createdAt: 1700000003000 },
      { id: 'r-a4', driver: 'S. Lindqvist', timeSec: 41.34, vehicleId: 'valkyrie', topSpeedKmh: 233, smashes: 11, driftScore: 1480, score: 9120, isPlayer: false, createdAt: 1700000004000 },
      { id: 'r-a5', driver: 'A. Conti', timeSec: 44.82, vehicleId: 'kodiak', topSpeedKmh: 221, smashes: 9, driftScore: 1150, score: 8340, isPlayer: false, createdAt: 1700000005000 },
    ],
    redrock: [
      { id: 'r-r1', driver: 'D. Alvarez', timeSec: 38.65, vehicleId: 'scorpion', topSpeedKmh: 274, smashes: 21, driftScore: 2780, score: 12640, isPlayer: false, createdAt: 1700000001000 },
      { id: 'r-r2', driver: 'H. Sato', timeSec: 40.91, vehicleId: 'kodiak', topSpeedKmh: 252, smashes: 20, driftScore: 2540, score: 11810, isPlayer: false, createdAt: 1700000002000 },
      { id: 'r-r3', driver: 'E. Mercer', timeSec: 43.48, vehicleId: 'valkyrie', topSpeedKmh: 246, smashes: 15, driftScore: 2010, score: 10680, isPlayer: false, createdAt: 1700000003000 },
      { id: 'r-r4', driver: 'R. Kowalski', timeSec: 46.84, vehicleId: 'valkyrie', topSpeedKmh: 236, smashes: 13, driftScore: 1620, score: 9640, isPlayer: false, createdAt: 1700000004000 },
      { id: 'r-r5', driver: 'J. Okafor', timeSec: 50.12, vehicleId: 'kodiak', topSpeedKmh: 224, smashes: 10, driftScore: 1240, score: 8690, isPlayer: false, createdAt: 1700000005000 },
    ],
    timberline: [
      { id: 'r-t1', driver: 'N. Novak', timeSec: 41.28, vehicleId: 'scorpion', topSpeedKmh: 278, smashes: 24, driftScore: 3120, score: 13520, isPlayer: false, createdAt: 1700000001000 },
      { id: 'r-t2', driver: 'T. Fujimoto', timeSec: 43.95, vehicleId: 'kodiak', topSpeedKmh: 258, smashes: 22, driftScore: 2790, score: 12540, isPlayer: false, createdAt: 1700000002000 },
      { id: 'r-t3', driver: 'C. Vance', timeSec: 47.04, vehicleId: 'valkyrie', topSpeedKmh: 249, smashes: 17, driftScore: 2240, score: 11260, isPlayer: false, createdAt: 1700000003000 },
      { id: 'r-t4', driver: 'P. Rossi', timeSec: 50.88, vehicleId: 'valkyrie', topSpeedKmh: 238, smashes: 14, driftScore: 1760, score: 9980, isPlayer: false, createdAt: 1700000004000 },
      { id: 'r-t5', driver: 'G. Halvorsen', timeSec: 54.41, vehicleId: 'kodiak', topSpeedKmh: 228, smashes: 11, driftScore: 1420, score: 9040, isPlayer: false, createdAt: 1700000005000 },
    ],
  };
}

export function createDefaultSave(): SaveData {
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return {
    driverName: 'Driver 01',
    credits: 600,
    unlockedVehicles: ['valkyrie'],
    customization: {
      vehicleId: 'valkyrie',
      paintId: 'rosso',
      finish: 'gloss',
      rimStyle: 'twin_spoke',
      rimFinishId: 'silver',
      spoiler: 'gt_wing',
      nitroColorId: 'ion',
      upgrades: {
        valkyrie: { engine: 0, handling: 0, nitro: 0 },
        kodiak: { engine: 0, handling: 0, nitro: 0 },
        scorpion: { engine: 0, handling: 0, nitro: 0 },
      },
    },
    selectedTrack: 'alpenglow',
    settings: {
      muted: false,
      steerMode: 'buttons',
      autoAccel: isTouch,
      cameraMode: 'chase',
      quality: 'high',
      haptics: true,
    },
    leaderboards: createSeededLeaderboards(),
  };
}

export function loadSaveData(): SaveData {
  const fallback = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...fallback,
      ...parsed,
      unlockedVehicles: Array.isArray(parsed.unlockedVehicles) && parsed.unlockedVehicles.length > 0
        ? (parsed.unlockedVehicles as VehicleId[])
        : fallback.unlockedVehicles,
      customization: {
        ...fallback.customization,
        ...(parsed.customization ?? {}),
        upgrades: {
          ...fallback.customization.upgrades,
          ...(parsed.customization?.upgrades ?? {}),
        },
      },
      settings: {
        ...fallback.settings,
        ...(parsed.settings ?? {}),
      },
      leaderboards: {
        ...fallback.leaderboards,
        ...(parsed.leaderboards ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

export function getPlayerBestTime(data: SaveData, trackId: TrackId): number | null {
  const entries = data.leaderboards[trackId] ?? [];
  const playerEntries = entries.filter((e) => e.isPlayer);
  if (playerEntries.length === 0) return null;
  return Math.min(...playerEntries.map((e) => e.timeSec));
}

export function getTrackTargetTime(data: SaveData, trackId: TrackId): number {
  const best = getPlayerBestTime(data, trackId);
  if (best !== null) return best;
  return TRACK_MAP[trackId].silverTime;
}

export function insertLeaderboardEntry(
  data: SaveData,
  trackId: TrackId,
  entry: Omit<LeaderboardEntry, 'id' | 'createdAt' | 'isPlayer'>
): { updated: SaveData; rank: number } {
  const current = [...(data.leaderboards[trackId] ?? [])];
  const fullEntry: LeaderboardEntry = {
    ...entry,
    id: `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    isPlayer: true,
    createdAt: Date.now(),
  };
  current.push(fullEntry);
  current.sort((a, b) => a.timeSec - b.timeSec);
  const rank = current.findIndex((e) => e.id === fullEntry.id) + 1;
  // Keep top 12 entries while preserving player's personal best
  const trimmed = current.slice(0, 12);
  return {
    updated: {
      ...data,
      leaderboards: {
        ...data.leaderboards,
        [trackId]: trimmed,
      },
    },
    rank,
  };
}

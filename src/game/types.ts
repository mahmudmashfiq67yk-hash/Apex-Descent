export type GamePhase =
  | 'title'
  | 'garage'
  | 'leaderboard'
  | 'countdown'
  | 'racing'
  | 'paused'
  | 'finished';

export type TrackId = 'alpenglow' | 'redrock' | 'timberline';

export type VehicleId = 'valkyrie' | 'kodiak' | 'scorpion';

export type PaintFinish = 'gloss' | 'matte' | 'pearl';

export type RimStyle = 'twin_spoke' | 'aero_dish' | 'multi_mesh';

export type SpoilerStyle = 'none' | 'lip' | 'gt_wing';

export type CameraMode = 'chase' | 'bumper' | 'wide';

export type SteerMode = 'buttons' | 'drag';

export type GraphicsQuality = 'high' | 'balanced';

export interface UpgradeLevels {
  engine: number; // 0..4
  handling: number; // 0..4
  nitro: number; // 0..4
}

export interface VehicleCustomization {
  vehicleId: VehicleId;
  paintId: string;
  finish: PaintFinish;
  rimStyle: RimStyle;
  rimFinishId: string;
  spoiler: SpoilerStyle;
  nitroColorId: string;
  upgrades: Record<VehicleId, UpgradeLevels>;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  classLabel: string;
  description: string;
  baseTopSpeed: number; // m/s (1 m/s = 3.6 km/h)
  baseAccel: number; // m/s^2
  baseHandling: number; // lateral steering responsiveness
  baseDriftGrip: number; // drift retention
  baseNitroPower: number; // m/s^2 bonus
  baseNitroDuration: number; // seconds full tank
  bodyWidth: number;
  bodyLength: number;
  bodyHeight: number;
  wheelBase: number;
  trackWidth: number;
  wheelRadius: number;
  groundClearance: number;
  cost: number; // 0 for starter
}

export interface PaintOption {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
}

export interface RimFinishOption {
  id: string;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export interface NitroColorOption {
  id: string;
  name: string;
  coreHex: string;
  outerHex: string;
  lightHex: string;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  region: string;
  difficulty: 'Flowing' | 'Technical' | 'Extreme';
  lengthMeters: number;
  elevationDropMeters: number;
  roadWidth: number;
  goldTime: number;
  silverTime: number;
  bronzeTime: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunIntensity: number;
  sunDirection: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogDensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  asphaltTint: string;
  shoulderColor: string;
  curbA: string;
  curbB: string;
  terrainA: string;
  terrainB: string;
  cliffColor: string;
  foliageA: string;
  foliageB: string;
  hasNightLights: boolean;
  seed: number;
}

export interface LeaderboardEntry {
  id: string;
  driver: string;
  timeSec: number;
  vehicleId: VehicleId;
  topSpeedKmh: number;
  smashes: number;
  driftScore: number;
  score: number;
  isPlayer: boolean;
  createdAt: number;
}

export interface GameSettings {
  muted: boolean;
  steerMode: SteerMode;
  autoAccel: boolean;
  cameraMode: CameraMode;
  quality: GraphicsQuality;
  haptics: boolean;
}

export interface SaveData {
  driverName: string;
  credits: number;
  unlockedVehicles: VehicleId[];
  customization: VehicleCustomization;
  selectedTrack: TrackId;
  settings: GameSettings;
  leaderboards: Record<TrackId, LeaderboardEntry[]>;
}

export interface RaceResult {
  trackId: TrackId;
  vehicleId: VehicleId;
  timeSec: number;
  bestBefore: number | null;
  isNewBest: boolean;
  medal: 'gold' | 'silver' | 'bronze' | 'none';
  rank: number;
  topSpeedKmh: number;
  smashes: number;
  driftScore: number;
  airTimeSec: number;
  totalScore: number;
  creditsEarned: number;
  breakdown: {
    finishBonus: number;
    medalBonus: number;
    smashBonus: number;
    driftBonus: number;
    recordBonus: number;
  };
  standings?: {
    rank: number;
    driver: string;
    vehicleId: VehicleId;
    isPlayer: boolean;
    gapSec: number;
  }[];
}

export interface HudSnapshot {
  phase: GamePhase;
  countdownValue: number; // 3, 2, 1, 0 ('GO!')
  speedKmh: number;
  gear: number;
  rpmRatio: number;
  nitro: number; // 0..1
  nitroActive: boolean;
  drifting: boolean;
  drafting: boolean;
  airborne: boolean;
  elapsedSec: number;
  progress: number; // 0..1
  distanceMeters: number;
  totalMeters: number;
  splitDeltaSec: number | null; // vs target/best
  smashes: number;
  comboCount: number;
  comboTimer: number; // 0..1
  driftScore: number;
  currentDriftPoints: number;
  rankLive: number;
  totalRacers: number;
  eventLabel: string | null;
  eventSeq: number;
  checkpointSeq: number;
  wrongSideWarning: boolean;
}

export interface InputState {
  steerLeft: boolean;
  steerRight: boolean;
  analogSteer: number; // -1..1 (used by drag mode)
  useAnalogSteer: boolean;
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
}

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie GT',
    classLabel: 'Grand Tourer',
    description: 'Balanced wide-body coupe with crisp turn-in and strong downhill composure.',
    baseTopSpeed: 64, // 230 km/h
    baseAccel: 22,
    baseHandling: 1.0,
    baseDriftGrip: 1.0,
    baseNitroPower: 18,
    baseNitroDuration: 3.1,
    bodyWidth: 2.02,
    bodyLength: 4.55,
    bodyHeight: 1.18,
    wheelBase: 2.75,
    trackWidth: 1.76,
    wheelRadius: 0.36,
    groundClearance: 0.2,
    cost: 0,
  },
  kodiak: {
    id: 'kodiak',
    name: 'Kodiak RS',
    classLabel: 'Alpine Rally',
    description: 'High-grip AWD hatch engineered for brutal hairpins, jumps, and crate smashing.',
    baseTopSpeed: 61, // 220 km/h
    baseAccel: 25.5,
    baseHandling: 1.2,
    baseDriftGrip: 1.16,
    baseNitroPower: 17,
    baseNitroDuration: 3.4,
    bodyWidth: 1.98,
    bodyLength: 4.18,
    bodyHeight: 1.38,
    wheelBase: 2.58,
    trackWidth: 1.74,
    wheelRadius: 0.39,
    groundClearance: 0.27,
    cost: 1200,
  },
  scorpion: {
    id: 'scorpion',
    name: 'Scorpion Evo',
    classLabel: 'Descent Prototype',
    description: 'Low-drag aero wedge built for extreme terminal velocity and extended nitro surges.',
    baseTopSpeed: 69, // 248 km/h
    baseAccel: 24,
    baseHandling: 1.08,
    baseDriftGrip: 0.94,
    baseNitroPower: 22,
    baseNitroDuration: 3.6,
    bodyWidth: 2.1,
    bodyLength: 4.78,
    bodyHeight: 1.06,
    wheelBase: 2.86,
    trackWidth: 1.84,
    wheelRadius: 0.37,
    groundClearance: 0.16,
    cost: 2800,
  },
};

export const VEHICLE_ORDER: VehicleId[] = ['valkyrie', 'kodiak', 'scorpion'];

export const PAINT_OPTIONS: PaintOption[] = [
  { id: 'rosso', name: 'Rosso Corsa', hex: '#c8232c', accentHex: '#f59e0b' },
  { id: 'alpine', name: 'Alpine White', hex: '#eceff4', accentHex: '#ef4444' },
  { id: 'glacier', name: 'Glacier Blue', hex: '#1e6bb8', accentHex: '#38bdf8' },
  { id: 'amber', name: 'Solar Amber', hex: '#e07a16', accentHex: '#fde047' },
  { id: 'emerald', name: 'Racing Green', hex: '#115e42', accentHex: '#f59e0b' },
  { id: 'obsidian', name: 'Obsidian Slate', hex: '#232832', accentHex: '#ef4444' },
];

export const RIM_FINISH_OPTIONS: RimFinishOption[] = [
  { id: 'silver', name: 'Brushed Silver', hex: '#d4dae2', metalness: 0.92, roughness: 0.22 },
  { id: 'gold', name: 'Satin Gold', hex: '#c9a14a', metalness: 0.9, roughness: 0.28 },
  { id: 'gunmetal', name: 'Matte Gunmetal', hex: '#3e4550', metalness: 0.8, roughness: 0.38 },
];

export const NITRO_COLOR_OPTIONS: NitroColorOption[] = [
  { id: 'ion', name: 'Ion Cyan', coreHex: '#e0faff', outerHex: '#06b6d4', lightHex: '#22d3ee' },
  { id: 'solar', name: 'Solar Amber', coreHex: '#fff7d6', outerHex: '#f97316', lightHex: '#fb923c' },
  { id: 'crimson', name: 'Crimson Flare', coreHex: '#ffe4e6', outerHex: '#e11d48', lightHex: '#fb7185' },
];

export const TRACK_LIST: TrackDefinition[] = [
  {
    id: 'alpenglow',
    name: 'Alpenglow Pass',
    region: 'Swiss Alps',
    difficulty: 'Flowing',
    lengthMeters: 1850,
    elevationDropMeters: 215,
    roadWidth: 15.5,
    goldTime: 35.5,
    silverTime: 40.5,
    bronzeTime: 47.0,
    skyTop: '#244b7a',
    skyMid: '#6f9cc4',
    skyHorizon: '#f2c191',
    sunColor: '#ffd9a8',
    sunIntensity: 2.8,
    sunDirection: [-0.55, 0.38, -0.74],
    hemiSky: '#a8d0f8',
    hemiGround: '#4a5538',
    hemiIntensity: 1.05,
    fogColor: '#dfb893',
    fogDensity: 0.0028,
    rimColor: '#98c8ff',
    rimIntensity: 0.75,
    exposure: 1.08,
    asphaltTint: '#363940',
    shoulderColor: '#7a756c',
    curbA: '#c92f2f',
    curbB: '#f2efe9',
    terrainA: '#4e6739',
    terrainB: '#6a6658',
    cliffColor: '#5c5955',
    foliageA: '#284a2d',
    foliageB: '#3a5f32',
    hasNightLights: false,
    seed: 101,
  },
  {
    id: 'redrock',
    name: 'Redrock Gorge',
    region: 'Utah Canyon',
    difficulty: 'Technical',
    lengthMeters: 2050,
    elevationDropMeters: 245,
    roadWidth: 14.5,
    goldTime: 39.5,
    silverTime: 45.0,
    bronzeTime: 52.0,
    skyTop: '#1d5d9b',
    skyMid: '#6da5d9',
    skyHorizon: '#f6d5a9',
    sunColor: '#fff0d1',
    sunIntensity: 3.1,
    sunDirection: [0.42, 0.62, -0.66],
    hemiSky: '#b7dafc',
    hemiGround: '#8b4f2b',
    hemiIntensity: 0.98,
    fogColor: '#e7c39c',
    fogDensity: 0.0026,
    rimColor: '#ffd2a0',
    rimIntensity: 0.65,
    exposure: 1.06,
    asphaltTint: '#3b3733',
    shoulderColor: '#b57b52',
    curbA: '#d97706',
    curbB: '#f8f5ef',
    terrainA: '#a65d37',
    terrainB: '#854428',
    cliffColor: '#7b3922',
    foliageA: '#5f6f3b',
    foliageB: '#7a6f3f',
    hasNightLights: false,
    seed: 202,
  },
  {
    id: 'timberline',
    name: 'Timberline Dusk',
    region: 'Pacific Ridge',
    difficulty: 'Extreme',
    lengthMeters: 2200,
    elevationDropMeters: 280,
    roadWidth: 14.0,
    goldTime: 42.5,
    silverTime: 48.0,
    bronzeTime: 56.0,
    skyTop: '#0b162c',
    skyMid: '#1f365c',
    skyHorizon: '#cf6d49',
    sunColor: '#ff9659',
    sunIntensity: 2.1,
    sunDirection: [0.28, 0.17, -0.94],
    hemiSky: '#4e73b0',
    hemiGround: '#1e2722',
    hemiIntensity: 0.85,
    fogColor: '#363b52',
    fogDensity: 0.0038,
    rimColor: '#5690e8',
    rimIntensity: 0.95,
    exposure: 1.16,
    asphaltTint: '#232730',
    shoulderColor: '#484d56',
    curbA: '#e11d48',
    curbB: '#e5e7eb',
    terrainA: '#23352a',
    terrainB: '#2b2d34',
    cliffColor: '#2f343f',
    foliageA: '#172b20',
    foliageB: '#20382c',
    hasNightLights: true,
    seed: 303,
  },
];

export const TRACK_MAP: Record<TrackId, TrackDefinition> = {
  alpenglow: TRACK_LIST[0],
  redrock: TRACK_LIST[1],
  timberline: TRACK_LIST[2],
};

export const UPGRADE_COSTS = [350, 700, 1200, 2000];

export function getEffectiveSpecs(
  vehicleId: VehicleId,
  upgrades: UpgradeLevels
): {
  topSpeed: number;
  accel: number;
  handling: number;
  driftGrip: number;
  nitroPower: number;
  nitroDuration: number;
} {
  const base = VEHICLE_SPECS[vehicleId];
  return {
    topSpeed: base.baseTopSpeed + upgrades.engine * 2.8,
    accel: base.baseAccel + upgrades.engine * 2.1,
    handling: base.baseHandling + upgrades.handling * 0.09,
    driftGrip: base.baseDriftGrip + upgrades.handling * 0.07,
    nitroPower: base.baseNitroPower + upgrades.nitro * 2.2,
    nitroDuration: base.baseNitroDuration + upgrades.nitro * 0.42,
  };
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.floor((clamped * 100) % 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

export function formatDelta(delta: number): string {
  const sign = delta <= 0 ? '-' : '+';
  return `${sign}${Math.abs(delta).toFixed(2)}s`;
}

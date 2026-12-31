import { useCallback, useEffect, useRef, useState } from 'react';
import { ApexDescentEngine } from './game/engine';
import {
  getPlayerBestTime,
  getTrackTargetTime,
  insertLeaderboardEntry,
  loadSaveData,
  persistSaveData,
} from './game/storage';
import {
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  RaceResult,
  SaveData,
  TRACK_LIST,
  TrackId,
  UPGRADE_COSTS,
  UpgradeLevels,
  VEHICLE_SPECS,
  VehicleCustomization,
  VehicleId,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { GarageModal } from './components/GarageModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { RaceHud } from './components/RaceHud';
import { PauseModal } from './components/PauseModal';
import { FinishModal } from './components/FinishModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  countdownValue: 3,
  speedKmh: 0,
  gear: 1,
  rpmRatio: 0.2,
  nitro: 0.7,
  nitroActive: false,
  drifting: false,
  drafting: false,
  airborne: false,
  elapsedSec: 0,
  progress: 0,
  distanceMeters: 0,
  totalMeters: 1800,
  splitDeltaSec: null,
  smashes: 0,
  comboCount: 0,
  comboTimer: 0,
  driftScore: 0,
  currentDriftPoints: 0,
  rankLive: 6,
  totalRacers: 6,
  eventLabel: null,
  eventSeq: 0,
  checkpointSeq: 0,
  wrongSideWarning: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApexDescentEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [phase, setPhase] = useState<GamePhase>('title');
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<RaceResult | null>(null);

  const commitSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  // Initialize isolated Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const initSave = saveRef.current;

    const targetTime = getTrackTargetTime(initSave, initSave.selectedTrack);
    const rivalTimes = (initSave.leaderboards[initSave.selectedTrack] ?? []).map(
      (e) => e.timeSec
    );

    const engine = new ApexDescentEngine(
      mount,
      initSave.selectedTrack,
      initSave.customization,
      initSave.settings,
      targetTime,
      rivalTimes,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
        },
        onRaceFinish: (rawResult) => {
          const currentSave = saveRef.current;
          const prevBest = getPlayerBestTime(currentSave, rawResult.trackId);
          const isNewBest = prevBest === null || rawResult.timeSec < prevBest;
          const recordBonus = isNewBest ? 200 : 0;

          const { updated, rank } = insertLeaderboardEntry(
            currentSave,
            rawResult.trackId,
            {
              driver: currentSave.driverName.trim() || 'Driver 01',
              timeSec: rawResult.timeSec,
              vehicleId: rawResult.vehicleId,
              topSpeedKmh: rawResult.topSpeedKmh,
              smashes: rawResult.smashes,
              driftScore: rawResult.driftScore,
              score: rawResult.totalScore,
            }
          );

          const totalEarned = rawResult.creditsEarned + recordBonus;
          const finalSave: SaveData = {
            ...updated,
            credits: updated.credits + totalEarned,
          };
          saveRef.current = finalSave;
          persistSaveData(finalSave);
          setSave(finalSave);

          setLastResult({
            ...rawResult,
            bestBefore: prevBest,
            isNewBest,
            rank: rawResult.rank || rank,
            creditsEarned: totalEarned,
            breakdown: {
              ...rawResult.breakdown,
              recordBonus,
            },
          });
        },
      },
      initSave.leaderboards[initSave.selectedTrack] ?? []
    );

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard bindings & window blur safety
  useEffect(() => {
    const heldKeys = new Set<string>();

    const syncKeyboard = () => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setInput({
        steerLeft: heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'),
        steerRight: heldKeys.has('ArrowRight') || heldKeys.has('KeyD'),
        throttle: heldKeys.has('ArrowUp') || heldKeys.has('KeyW'),
        brake: heldKeys.has('ArrowDown') || heldKeys.has('KeyS'),
        nitro:
          heldKeys.has('Space') ||
          heldKeys.has('ShiftLeft') ||
          heldKeys.has('ShiftRight'),
        useAnalogSteer: false,
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      engineRef.current?.unlockAudio();
      const code = e.code;

      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (code === 'Enter' || code === 'Space') {
        if (phaseRef.current === 'title') {
          const cur = saveRef.current;
          engineRef.current?.startRace(cur.leaderboards[cur.selectedTrack]);
          return;
        }
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (phaseRef.current === 'racing' || phaseRef.current === 'countdown') {
          engineRef.current?.pauseRace();
        } else if (phaseRef.current === 'paused') {
          engineRef.current?.resumeRace();
        } else if (phaseRef.current === 'garage' || phaseRef.current === 'leaderboard') {
          engineRef.current?.setPhase('title');
        }
        return;
      }

      if (code === 'KeyR' && (phaseRef.current === 'racing' || phaseRef.current === 'paused' || phaseRef.current === 'finished')) {
        const cur = saveRef.current;
        engineRef.current?.startRace(cur.leaderboards[cur.selectedTrack]);
        return;
      }

      if (code === 'KeyC' && (phaseRef.current === 'racing' || phaseRef.current === 'countdown')) {
        const nextCam = engineRef.current?.cycleCameraMode();
        if (nextCam) {
          commitSave((prev) => ({
            ...prev,
            settings: { ...prev.settings, cameraMode: nextCam },
          }));
        }
        return;
      }

      if (code === 'KeyM') {
        commitSave((prev) => {
          const nextSettings = { ...prev.settings, muted: !prev.settings.muted };
          engineRef.current?.setSettings(nextSettings);
          return { ...prev, settings: nextSettings };
        });
        return;
      }

      if (!heldKeys.has(code)) {
        heldKeys.add(code);
        syncKeyboard();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (heldKeys.has(e.code)) {
        heldKeys.delete(e.code);
        syncKeyboard();
      }
    };

    const handleBlur = () => {
      heldKeys.clear();
      engineRef.current?.clearInputs();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [commitSave]);

  const handleSelectTrack = useCallback(
    (trackId: TrackId) => {
      engineRef.current?.playUiClick();
      commitSave((prev) => {
        const next = { ...prev, selectedTrack: trackId };
        const target = getTrackTargetTime(next, trackId);
        const rivals = (next.leaderboards[trackId] ?? []).map((e) => e.timeSec);
        engineRef.current?.setTrack(
          trackId,
          target,
          rivals,
          next.leaderboards[trackId] ?? []
        );
        return next;
      });
    },
    [commitSave]
  );

  const handleStartRace = useCallback(() => {
    engineRef.current?.playUiClick();
    const cur = saveRef.current;
    engineRef.current?.startRace(cur.leaderboards[cur.selectedTrack]);
  }, []);

  const handleNextTrack = useCallback(() => {
    engineRef.current?.playUiClick();
    const cur = saveRef.current;
    const idx = TRACK_LIST.findIndex((t) => t.id === cur.selectedTrack);
    const nextTrack = TRACK_LIST[(idx + 1) % TRACK_LIST.length].id;
    commitSave((prev) => {
      const next = { ...prev, selectedTrack: nextTrack };
      const target = getTrackTargetTime(next, nextTrack);
      const rivals = (next.leaderboards[nextTrack] ?? []).map((e) => e.timeSec);
      engineRef.current?.setTrack(
        nextTrack,
        target,
        rivals,
        next.leaderboards[nextTrack] ?? []
      );
      engineRef.current?.startRace(next.leaderboards[nextTrack]);
      return next;
    });
  }, [commitSave]);

  const handleUpdateCustomization = useCallback(
    (nextCustom: VehicleCustomization) => {
      engineRef.current?.playUiClick();
      commitSave((prev) => ({ ...prev, customization: nextCustom }));
      engineRef.current?.setCustomization(nextCustom);
    },
    [commitSave]
  );

  const handleBuyVehicle = useCallback(
    (vehicleId: VehicleId) => {
      const spec = VEHICLE_SPECS[vehicleId];
      engineRef.current?.playUiClick();
      commitSave((prev) => {
        if (prev.unlockedVehicles.includes(vehicleId) || prev.credits < spec.cost) {
          return prev;
        }
        const nextCustom: VehicleCustomization = {
          ...prev.customization,
          vehicleId,
        };
        engineRef.current?.setCustomization(nextCustom);
        return {
          ...prev,
          credits: prev.credits - spec.cost,
          unlockedVehicles: [...prev.unlockedVehicles, vehicleId],
          customization: nextCustom,
        };
      });
    },
    [commitSave]
  );

  const handleBuyUpgrade = useCallback(
    (stat: keyof UpgradeLevels) => {
      engineRef.current?.playUiClick();
      commitSave((prev) => {
        const vid = prev.customization.vehicleId;
        const curLevels = prev.customization.upgrades[vid];
        const lvl = curLevels[stat];
        if (lvl >= 4) return prev;
        const cost = UPGRADE_COSTS[lvl];
        if (prev.credits < cost) return prev;
        const nextCustom: VehicleCustomization = {
          ...prev.customization,
          upgrades: {
            ...prev.customization.upgrades,
            [vid]: { ...curLevels, [stat]: lvl + 1 },
          },
        };
        engineRef.current?.setCustomization(nextCustom);
        return {
          ...prev,
          credits: prev.credits - cost,
          customization: nextCustom,
        };
      });
    },
    [commitSave]
  );

  const handleUpdateSettings = useCallback(
    (nextSettings: GameSettings) => {
      engineRef.current?.playUiClick();
      engineRef.current?.setSettings(nextSettings);
      commitSave((prev) => ({ ...prev, settings: nextSettings }));
    },
    [commitSave]
  );

  const handleToggleMute = useCallback(() => {
    commitSave((prev) => {
      const nextSettings = { ...prev.settings, muted: !prev.settings.muted };
      engineRef.current?.setSettings(nextSettings);
      return { ...prev, settings: nextSettings };
    });
  }, [commitSave]);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.playUiClick();
    const nextCam = engineRef.current?.cycleCameraMode();
    if (nextCam) {
      commitSave((prev) => ({
        ...prev,
        settings: { ...prev.settings, cameraMode: nextCam },
      }));
    }
  }, [commitSave]);

  const handleInputChange = useCallback((next: Partial<InputState>) => {
    engineRef.current?.unlockAudio();
    engineRef.current?.setInput(next);
  }, []);

  const currentBestTime = getPlayerBestTime(save, save.selectedTrack);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b1018]">
      {/* Isolated WebGL canvas mount so React re-renders never disrupt 60fps loop */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Apex Descent 3D Racing Viewport"
      />

      {phase === 'title' && (
        <TitleScreen
          selectedTrack={save.selectedTrack}
          vehicleId={save.customization.vehicleId}
          credits={save.credits}
          muted={save.settings.muted}
          bestTime={currentBestTime}
          onSelectTrack={handleSelectTrack}
          onStartRace={handleStartRace}
          onOpenGarage={() => engineRef.current?.setPhase('garage')}
          onOpenLeaderboard={() => engineRef.current?.setPhase('leaderboard')}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase === 'garage' && (
        <GarageModal
          credits={save.credits}
          unlockedVehicles={save.unlockedVehicles}
          customization={save.customization}
          onUpdateCustomization={handleUpdateCustomization}
          onBuyVehicle={handleBuyVehicle}
          onBuyUpgrade={handleBuyUpgrade}
          onBack={() => engineRef.current?.setPhase('title')}
          onRace={handleStartRace}
        />
      )}

      {phase === 'leaderboard' && (
        <LeaderboardModal
          selectedTrack={save.selectedTrack}
          driverName={save.driverName}
          leaderboards={save.leaderboards}
          onSelectTrack={handleSelectTrack}
          onChangeDriverName={(name) =>
            commitSave((prev) => ({ ...prev, driverName: name }))
          }
          onBack={() => engineRef.current?.setPhase('title')}
          onRace={handleStartRace}
        />
      )}

      {(phase === 'countdown' || phase === 'racing') && (
        <RaceHud
          hud={hud}
          settings={save.settings}
          onInputChange={handleInputChange}
          onPause={() => engineRef.current?.pauseRace()}
          onToggleMute={handleToggleMute}
          onCycleCamera={handleCycleCamera}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          settings={save.settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => engineRef.current?.resumeRace()}
          onRestart={handleStartRace}
          onQuitToTitle={() => engineRef.current?.setPhase('title')}
        />
      )}

      {phase === 'finished' && lastResult && (
        <FinishModal
          result={lastResult}
          onRaceAgain={handleStartRace}
          onNextTrack={handleNextTrack}
          onOpenGarage={() => engineRef.current?.setPhase('garage')}
          onOpenLeaderboard={() => engineRef.current?.setPhase('leaderboard')}
        />
      )}
    </div>
  );
}

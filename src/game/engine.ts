import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  LeaderboardEntry,
  NITRO_COLOR_OPTIONS,
  PAINT_OPTIONS,
  RIM_FINISH_OPTIONS,
  RaceResult,
  TRACK_MAP,
  TrackId,
  VEHICLE_SPECS,
  VehicleCustomization,
  VehicleId,
  getEffectiveSpecs,
} from './types';
import { buildVehicle, CarRig } from './carBuilder';
import { buildTrack, BuiltTrack, TrackSample } from './track';
import { ParticlePool } from './particles';
import { createSkyDomeMaterial } from './textures';
import { ProceduralAudio } from './audio';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onRaceFinish: (result: RaceResult) => void;
}

const _sample: TrackSample = {
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bankAngle: 0,
  curvature: 0,
};
const _lookMat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _camDesired = new THREE.Vector3();
const _camLookDesired = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _carWorldPos = new THREE.Vector3();
const _carVelVec = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rivalSample: TrackSample = {
  point: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bankAngle: 0,
  curvature: 0,
};
const _rivalWorldPos = new THREE.Vector3();
const _rivalVelVec = new THREE.Vector3();

interface RivalCar {
  driver: string;
  vehicleId: VehicleId;
  rig: CarRig;
  labelSprite: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  s: number;
  gridS: number;
  lateral: number;
  gridLateral: number;
  targetLateral: number;
  lateralVel: number;
  speed: number;
  baseSpeed: number;
  wheelSpinAngle: number;
  steerVisual: number;
  bodyRoll: number;
  bodyPitch: number;
  nitroActive: boolean;
  nitroTimer: number;
  nitroCooldown: number;
  laneTimer: number;
  braking: boolean;
  finished: boolean;
  finishTime: number | null;
  bumpCooldown: number;
  personality: number; // -1..1 pace/aggressiveness offset
  disposed?: boolean;
}

const RIVAL_PAINT_CYCLE = ['glacier', 'alpine', 'amber', 'emerald', 'obsidian'];
const RIVAL_RIM_CYCLE = ['silver', 'gold', 'gunmetal'];
const RIVAL_SPOILER_CYCLE: VehicleCustomization['spoiler'][] = ['gt_wing', 'lip', 'gt_wing', 'none', 'lip'];
const RIVAL_RIM_STYLE_CYCLE: VehicleCustomization['rimStyle'][] = ['multi_mesh', 'twin_spoke', 'aero_dish'];

function createRivalLabelSprite(driver: string, accentHex: string): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 64);
  // Crisp compact dark backing bar + color indicator stripe
  ctx.fillStyle = 'rgba(8, 12, 20, 0.84)';
  ctx.beginPath();
  ctx.roundRect(14, 10, 228, 36, 10);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Small downward chevron pointing at rival car roof
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(120, 48);
  ctx.lineTo(136, 48);
  ctx.lineTo(128, 60);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(driver, 128, 29);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.8, 1);
  sprite.position.set(0, 2.35, 0);
  return { sprite, texture };
}

export class ApexDescentEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private headlightSpot: THREE.SpotLight;
  private headlightTarget: THREE.Object3D;
  private skyMesh: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private pmremEnv: THREE.WebGLRenderTarget;

  private track: BuiltTrack | null = null;
  private car: CarRig | null = null;
  private rivalsGroup: THREE.Group;
  private rivals: RivalCar[] = [];
  private particles: ParticlePool;
  private audio: ProceduralAudio;

  private phase: GamePhase = 'title';
  private trackId: TrackId;
  private customization: VehicleCustomization;
  private settings: GameSettings;
  private targetTimeSec: number;
  private rivalTimes: number[] = [];
  private rivalRoster: LeaderboardEntry[] = [];

  private input: InputState = {
    steerLeft: false,
    steerRight: false,
    analogSteer: 0,
    useAnalogSteer: false,
    throttle: false,
    brake: false,
    nitro: false,
  };

  // Simulation state
  private s = 26;
  private lateral = 0;
  private lateralVel = 0;
  private speed = 0;
  private headingSlip = 0;
  private steerVisual = 0;
  private wheelSpinAngle = 0;
  private airborne = false;
  private airY = 0;
  private airVelY = 0;
  private airTimeAccum = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private chassisBounce = 0;

  private nitro = 0.65; // Start with healthy charge for instant fun
  private nitroActive = false;
  private boostPadTimer = 0;

  private elapsedSec = 0;
  private countdownTimer = 3.0;
  private lastCountdownInt = 4;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private topSpeedKmh = 0;
  private smashes = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private driftScore = 0;
  private currentDriftPoints = 0;
  private drifting = false;
  private drafting = false;
  private lastRank = 6;
  private carBumpCooldown = 0;
  private smokeAccum = 0;
  private sparkAccum = 0;
  private railScrapeCooldown = 0;
  private passedCheckpoints = new Set<number>();
  private checkpointSeq = 0;
  private eventLabel: string | null = null;
  private eventTimer = 0;
  private eventSeq = 0;
  private splitDeltaSec: number | null = null;

  // Camera orbit / garage state
  private garageOrbitYaw = -0.68;
  private garageOrbitTargetYaw = -0.68;
  private garageOrbitPitch = 0.22;
  private titleOrbitAngle = 0;
  private fovCurrent = 62;
  private isDraggingGarage = false;
  private lastDragX = 0;

  // Loop & lifecycle
  private frameId = 0;
  private lastFrameTime = 0;
  private totalTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialTrackId: TrackId,
    initialCustomization: VehicleCustomization,
    initialSettings: GameSettings,
    targetTimeSec: number,
    rivalTimes: number[],
    callbacks: EngineCallbacks,
    initialLeaderboard: LeaderboardEntry[] = []
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.trackId = initialTrackId;
    this.customization = structuredClone(initialCustomization);
    this.settings = { ...initialSettings };
    this.targetTimeSec = targetTimeSec;
    this.rivalTimes = [...rivalTimes];
    this.rivalRoster = [...initialLeaderboard];

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, this.settings.quality === 'high' ? 2 : 1.35)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.3, 620);

    // Mandatory RoomEnvironment for realistic metallic/clearcoat automotive reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremEnv.texture;
    pmremGenerator.dispose();

    // Balanced 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight('#a8d0f8', '#4a5538', 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffd9a8', 2.8);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#98c8ff', 0.75);
    this.scene.add(this.rimLight);

    // Dynamic vehicle headlights for dusk courses
    this.headlightSpot = new THREE.SpotLight('#fff3d4', 0, 75, Math.PI / 5.5, 0.55, 1.3);
    this.headlightTarget = new THREE.Object3D();
    this.scene.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    // Rival pack container (hidden in Garage so solo showcase stays clean)
    this.rivalsGroup = new THREE.Group();
    this.scene.add(this.rivalsGroup);

    // Pooled debris/smoke/spark particle manager
    this.particles = new ParticlePool();
    this.scene.add(this.particles.group);

    // Procedural Web Audio synthesizer
    this.audio = new ProceduralAudio();
    this.audio.setMuted(this.settings.muted);

    // Build initial track, player car & competing AI pack
    this.rebuildTrack(this.trackId);
    this.rebuildCar();
    this.rebuildRivals();
    this.resetCarToStart();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.lastFrameTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.phase === 'garage') {
      this.isDraggingGarage = true;
      this.lastDragX = e.clientX;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingGarage || this.phase !== 'garage') return;
    const dx = e.clientX - this.lastDragX;
    this.lastDragX = e.clientX;
    this.garageOrbitTargetYaw -= dx * 0.0085;
  };

  private handlePointerUp = () => {
    this.isDraggingGarage = false;
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private rebuildTrack(trackId: TrackId): void {
    this.trackId = trackId;
    const def = TRACK_MAP[trackId];

    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
    }
    if (this.skyMesh) {
      this.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      this.skyMat?.dispose();
    }

    // Atmosphere & lighting matching track mood
    this.renderer.toneMappingExposure = def.exposure;
    this.scene.background = new THREE.Color(def.fogColor);
    this.scene.fog = new THREE.FogExp2(def.fogColor, def.fogDensity);

    this.hemiLight.color.set(def.hemiSky);
    this.hemiLight.groundColor.set(def.hemiGround);
    this.hemiLight.intensity = def.hemiIntensity;

    this.sunLight.color.set(def.sunColor);
    this.sunLight.intensity = def.sunIntensity;

    this.rimLight.color.set(def.rimColor);
    this.rimLight.intensity = def.rimIntensity;
    this.rimLight.position.set(-def.sunDirection[0] * 40, 28, -def.sunDirection[2] * 40);

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(520, 24, 16);
    this.skyMat = createSkyDomeMaterial(def);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyMesh);

    this.track = buildTrack(
      def,
      this.maxAnisotropy,
      this.settings.quality === 'high' && !this.isSoftwareGl
    );
    this.scene.add(this.track.group);

    this.headlightSpot.intensity = def.hasNightLights ? 46 : 0;
  }

  private rebuildCar(): void {
    const def = TRACK_MAP[this.trackId];
    if (this.car) {
      this.scene.remove(this.car.root);
      this.car.dispose();
    }
    this.car = buildVehicle(
      this.customization,
      this.maxAnisotropy,
      this.isSoftwareGl,
      def.hasNightLights
    );
    this.scene.add(this.car.root);
    this.updateCarTransform();
  }

  private disposeRivals(): void {
    for (const r of this.rivals) {
      this.rivalsGroup.remove(r.rig.root);
      r.rig.dispose();
      r.labelTex.dispose();
      (r.labelSprite.material as THREE.SpriteMaterial).dispose();
    }
    this.rivals = [];
  }

  private rebuildRivals(): void {
    this.disposeRivals();
    if (!this.track) return;
    const def = this.track.def;

    // Pick 5 AI drivers from the track's leaderboard roster (non-player entries first)
    const fallbackDrivers: { driver: string; vehicleId: VehicleId; timeSec: number }[] = [
      { driver: 'L. Moreau', vehicleId: 'scorpion', timeSec: def.goldTime },
      { driver: 'K. Takahashi', vehicleId: 'valkyrie', timeSec: def.goldTime + 2.1 },
      { driver: 'M. Brenner', vehicleId: 'kodiak', timeSec: def.silverTime - 1.2 },
      { driver: 'S. Lindqvist', vehicleId: 'valkyrie', timeSec: def.silverTime + 1.8 },
      { driver: 'A. Conti', vehicleId: 'kodiak', timeSec: def.bronzeTime - 1.5 },
    ];
    const aiEntries = this.rivalRoster.filter((e) => !e.isPlayer);
    const chosen: { driver: string; vehicleId: VehicleId; timeSec: number }[] = [];
    for (let i = 0; i < 5; i++) {
      if (aiEntries[i]) {
        chosen.push({
          driver: aiEntries[i].driver,
          vehicleId: aiEntries[i].vehicleId,
          timeSec: aiEntries[i].timeSec,
        });
      } else {
        chosen.push(fallbackDrivers[i]);
      }
    }

    // Staggered 2x3 starting grid beside & ahead of the player (player starts at s=26, lat=-2.4)
    const gridSlots: [number, number][] = [
      [44, -2.5], // P1 front-left
      [41, 2.5],  // P2 front-right
      [35, -2.5], // P3 mid-left
      [32, 2.5],  // P4 mid-right
      [26, 2.6],  // P5 right beside player!
    ];

    const raceDist = Math.max(800, this.track.totalLength - 68);
    chosen.forEach((info, idx) => {
      // Pick distinct paint color that contrasts against the player's car
      let paintId = RIVAL_PAINT_CYCLE[idx % RIVAL_PAINT_CYCLE.length];
      if (paintId === this.customization.paintId) {
        paintId = RIVAL_PAINT_CYCLE[(idx + 1) % RIVAL_PAINT_CYCLE.length];
      }
      const paintOpt = PAINT_OPTIONS.find((p) => p.id === paintId) ?? PAINT_OPTIONS[0];
      const rimFinishId = RIVAL_RIM_CYCLE[idx % RIVAL_RIM_CYCLE.length];
      const nitroColorId = NITRO_COLOR_OPTIONS[idx % NITRO_COLOR_OPTIONS.length].id;

      const rivalCustom: VehicleCustomization = {
        vehicleId: info.vehicleId,
        paintId,
        finish: idx % 3 === 1 ? 'pearl' : idx % 3 === 2 ? 'matte' : 'gloss',
        rimStyle: RIVAL_RIM_STYLE_CYCLE[idx % RIVAL_RIM_STYLE_CYCLE.length],
        rimFinishId,
        spoiler: RIVAL_SPOILER_CYCLE[idx % RIVAL_SPOILER_CYCLE.length],
        nitroColorId,
        upgrades: {
          valkyrie: { engine: 1, handling: 1, nitro: 1 },
          kodiak: { engine: 1, handling: 1, nitro: 1 },
          scorpion: { engine: 1, handling: 1, nitro: 1 },
        },
      };

      // Validate RIM_FINISH_OPTIONS import is used cleanly
      void RIM_FINISH_OPTIONS;

      const rig = buildVehicle(
        rivalCustom,
        this.maxAnisotropy,
        this.isSoftwareGl,
        def.hasNightLights
      );
      const { sprite, texture } = createRivalLabelSprite(info.driver, paintOpt.hex);
      rig.root.add(sprite);
      this.rivalsGroup.add(rig.root);

      const [gridS, gridLat] = gridSlots[idx];
      const baseSpeed = THREE.MathUtils.clamp(raceDist / Math.max(24, info.timeSec), 42, 65);

      this.rivals.push({
        driver: info.driver,
        vehicleId: info.vehicleId,
        rig,
        labelSprite: sprite,
        labelTex: texture,
        s: gridS,
        gridS,
        lateral: gridLat,
        gridLateral: gridLat,
        targetLateral: gridLat,
        lateralVel: 0,
        speed: 0,
        baseSpeed,
        wheelSpinAngle: 0,
        steerVisual: 0,
        bodyRoll: 0,
        bodyPitch: 0,
        nitroActive: false,
        nitroTimer: 0,
        nitroCooldown: 3.5 + idx * 1.4,
        laneTimer: 1.5 + idx * 0.7,
        braking: false,
        finished: false,
        finishTime: null,
        bumpCooldown: 0,
        personality: (idx - 2) * 0.28,
      });
    });

    this.resetRivalsToGrid();
  }

  private resetRivalsToGrid(): void {
    for (const r of this.rivals) {
      r.s = r.gridS;
      r.lateral = r.gridLateral;
      r.targetLateral = r.gridLateral;
      r.lateralVel = 0;
      r.speed = 0;
      r.steerVisual = 0;
      r.bodyRoll = 0;
      r.bodyPitch = 0;
      r.nitroActive = false;
      r.nitroTimer = 0;
      r.nitroCooldown = 2.8 + Math.random() * 3.5;
      r.laneTimer = 1.2 + Math.random() * 2.0;
      r.braking = false;
      r.finished = false;
      r.finishTime = null;
      r.bumpCooldown = 0;
      r.rig.nitroFlames.visible = false;
      r.rig.nitroLight.intensity = 0;
      this.positionRivalVisual(r);
    }
    this.rivalsGroup.visible = this.phase !== 'garage';
  }

  private positionRivalVisual(r: RivalCar): void {
    if (!this.track) return;
    this.track.sampleAt(r.s, _rivalSample);
    _rivalWorldPos
      .copy(_rivalSample.point)
      .addScaledVector(_rivalSample.right, r.lateral);
    r.rig.root.position.copy(_rivalWorldPos);

    _tmpV1.copy(_rivalSample.tangent).negate();
    _tmpV2.copy(_rivalSample.up);
    _tmpV3.copy(_rivalSample.right);
    _lookMat.makeBasis(_tmpV3, _tmpV2, _tmpV1);
    _targetQuat.setFromRotationMatrix(_lookMat);
    const slip = THREE.MathUtils.clamp(-r.lateralVel * 0.018, -0.22, 0.22);
    _euler.set(0, slip, 0);
    _targetQuat.multiply(new THREE.Quaternion().setFromEuler(_euler));
    r.rig.root.quaternion.copy(_targetQuat);

    r.rig.chassis.rotation.z = -r.bodyRoll;
    r.rig.chassis.rotation.x = r.bodyPitch;
    r.rig.wheelSteerPivots[0].rotation.y = -r.steerVisual * 0.38;
    r.rig.wheelSteerPivots[1].rotation.y = -r.steerVisual * 0.38;
    for (const node of r.rig.wheelSpinNodes) {
      node.rotation.x = -r.wheelSpinAngle;
    }

    const brakeInt = r.braking ? 3.8 : this.track.def.hasNightLights ? 1.8 : 1.0;
    for (const bm of r.rig.brakeLightMats) {
      bm.emissiveIntensity = brakeInt;
    }

    r.rig.nitroFlames.visible = r.nitroActive;
    if (r.nitroActive) {
      const f = 0.85 + Math.random() * 0.4;
      r.rig.nitroFlames.scale.set(0.95, 0.95, f * 1.15);
      r.rig.nitroLight.intensity = 4.2 * f;
    } else {
      r.rig.nitroLight.intensity = 0;
    }

    // Show clean compact nameplate only ahead of / close to the player during active racing
    const distAhead = r.s - this.s;
    r.labelSprite.visible =
      (this.phase === 'racing' || this.phase === 'countdown') &&
      distAhead > -6 &&
      distAhead < 115;
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public playUiClick(): void {
    this.audio.unlock();
    this.audio.playUiClick();
  }

  public setInput(next: Partial<InputState>): void {
    Object.assign(this.input, next);
  }

  public clearInputs(): void {
    this.input.steerLeft = false;
    this.input.steerRight = false;
    this.input.analogSteer = 0;
    this.input.useAnalogSteer = false;
    this.input.throttle = false;
    this.input.brake = false;
    this.input.nitro = false;
  }

  public setSettings(settings: GameSettings): void {
    const qualityChanged = settings.quality !== this.settings.quality;
    this.settings = { ...settings };
    this.audio.setMuted(settings.muted);
    if (qualityChanged) {
      this.renderer.setPixelRatio(
        this.isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio, settings.quality === 'high' ? 2 : 1.35)
      );
    }
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'bumper', 'wide'];
    const idx = (order.indexOf(this.settings.cameraMode) + 1) % order.length;
    this.settings.cameraMode = order[idx];
    return this.settings.cameraMode;
  }

  public setTrack(
    trackId: TrackId,
    targetTimeSec: number,
    rivalTimes: number[],
    leaderboardEntries?: LeaderboardEntry[]
  ): void {
    this.targetTimeSec = targetTimeSec;
    this.rivalTimes = [...rivalTimes];
    if (leaderboardEntries) {
      this.rivalRoster = [...leaderboardEntries];
    }
    if (trackId !== this.trackId) {
      this.rebuildTrack(trackId);
      this.rebuildCar();
    }
    this.rebuildRivals();
    this.resetCarToStart();
  }

  public setCustomization(customization: VehicleCustomization): void {
    this.customization = structuredClone(customization);
    this.rebuildCar();
  }

  public setPhase(phase: GamePhase): void {
    this.audio.unlock();
    this.phase = phase;
    this.rivalsGroup.visible = phase !== 'garage';
    if (phase === 'garage') {
      this.garageOrbitTargetYaw = -0.68;
      this.resetCarToStart();
    } else if (phase === 'title') {
      this.resetCarToStart();
      this.resetRivalsToGrid();
    }
    if (phase !== 'racing') {
      this.audio.updateContinuous(false, 0, false, 0, false);
    }
    this.callbacks.onPhaseChange(phase);
    this.emitHud();
  }

  public startRace(leaderboardEntries?: LeaderboardEntry[]): void {
    this.audio.unlock();
    if (leaderboardEntries) {
      this.rivalTimes = leaderboardEntries.map((e) => e.timeSec);
      this.rivalRoster = [...leaderboardEntries];
      this.rebuildRivals();
    } else {
      this.resetRivalsToGrid();
    }
    this.rivalsGroup.visible = true;
    this.resetCarToStart();
    this.track?.resetProps();
    this.particles.clear();
    this.phase = 'countdown';
    this.countdownTimer = 2.85;
    this.lastCountdownInt = 4;
    this.elapsedSec = 0;
    this.topSpeedKmh = 0;
    this.smashes = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.driftScore = 0;
    this.currentDriftPoints = 0;
    this.drifting = false;
    this.drafting = false;
    this.lastRank = this.rivals.length + 1;
    this.carBumpCooldown = 0;
    this.airTimeAccum = 0;
    this.nitro = 0.7;
    this.nitroActive = false;
    this.boostPadTimer = 0;
    this.splitDeltaSec = null;
    this.eventLabel = null;
    this.eventTimer = 0;
    this.passedCheckpoints.clear();
    this.callbacks.onPhaseChange('countdown');
    this.emitHud();
  }

  public pauseRace(): void {
    if (this.phase !== 'racing' && this.phase !== 'countdown') return;
    this.phase = 'paused';
    this.clearInputs();
    this.audio.updateContinuous(false, 0, false, 0, false);
    this.callbacks.onPhaseChange('paused');
    this.emitHud();
  }

  public resumeRace(): void {
    if (this.phase !== 'paused') return;
    this.phase = this.countdownTimer > 0 ? 'countdown' : 'racing';
    this.lastFrameTime = performance.now();
    this.callbacks.onPhaseChange(this.phase);
    this.emitHud();
  }

  private resetCarToStart(): void {
    this.s = 26;
    this.lateral = this.phase === 'garage' ? 0 : -2.5;
    this.lateralVel = 0;
    this.speed = 0;
    this.headingSlip = 0;
    this.steerVisual = 0;
    this.airborne = false;
    this.airY = 0;
    this.airVelY = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.chassisBounce = 0;
    this.shakeIntensity = 0;
    this.hitstopTimer = 0;
    this.drifting = false;
    if (this.car) {
      this.car.nitroFlames.visible = false;
      this.car.nitroLight.intensity = 0;
    }
    this.updateCarTransform();
    this.snapCameraToCurrentMode();
  }

  private snapCameraToCurrentMode(): void {
    if (!this.track) return;
    this.track.sampleAt(this.s, _sample);
    _carWorldPos
      .copy(_sample.point)
      .addScaledVector(_sample.right, this.lateral);
    if (this.phase === 'garage') {
      this.camera.position.set(
        _carWorldPos.x + Math.sin(this.garageOrbitYaw) * 6.4,
        _carWorldPos.y + 2.35,
        _carWorldPos.z + Math.cos(this.garageOrbitYaw) * 6.4
      );
      _camLookCurrent.set(_carWorldPos.x, _carWorldPos.y + 0.72, _carWorldPos.z);
      this.camera.lookAt(_camLookCurrent);
    } else {
      _camDesired
        .copy(_carWorldPos)
        .addScaledVector(_sample.tangent, -9.2)
        .addScaledVector(_sample.up, 3.85);
      _camLookDesired
        .copy(_carWorldPos)
        .addScaledVector(_sample.tangent, 11.0)
        .addScaledVector(_sample.up, 1.0);
      this.camera.position.copy(_camDesired);
      _camLookCurrent.copy(_camLookDesired);
      this.camera.lookAt(_camLookCurrent);
    }
  }

  private triggerEvent(label: string): void {
    this.eventLabel = label;
    this.eventTimer = 1.3;
    this.eventSeq++;
  }

  private triggerHaptic(ms: number): void {
    if (!this.settings.haptics) return;
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore unsupported haptic devices
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.totalTime += dt;

    // Brief simulation hitstop for heavy smash/boulder impact punch
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = dt * 0.14;
    }

    if (this.track) {
      this.track.updateDynamic(this.totalTime, simDt);
    }

    if (this.phase === 'countdown') {
      this.updateCountdown(dt);
    } else if (this.phase === 'racing') {
      this.updateRacePhysics(simDt);
      this.updateRivals(simDt);
      this.resolveCarCollisions(simDt);
    } else if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.24;
      this.audio.updateContinuous(false, 0, false, 0, false);
    } else if (this.phase === 'garage') {
      this.garageOrbitYaw = THREE.MathUtils.damp(
        this.garageOrbitYaw,
        this.garageOrbitTargetYaw,
        8,
        dt
      );
      if (!this.isDraggingGarage) {
        this.garageOrbitTargetYaw += dt * 0.18;
      }
      this.audio.updateContinuous(false, 0, false, 0, false);
    } else if (this.phase === 'finished') {
      // Smooth post-finish coast down for player and rivals!
      this.speed = THREE.MathUtils.damp(this.speed, 12, 1.4, dt);
      this.s = Math.min(this.track ? this.track.totalLength - 8 : this.s, this.s + this.speed * dt);
      this.lateral = THREE.MathUtils.damp(this.lateral, 0, 2.5, dt);
      this.nitroActive = false;
      this.drafting = false;
      this.updateCarTransform();
      for (const r of this.rivals) {
        r.speed = THREE.MathUtils.damp(r.speed, 14, 1.4, dt);
        r.s = Math.min(this.track ? this.track.totalLength - 6 : r.s, r.s + r.speed * dt);
        r.wheelSpinAngle += (r.speed / VEHICLE_SPECS[r.vehicleId].wheelRadius) * dt;
        r.nitroActive = false;
        this.positionRivalVisual(r);
      }
      this.audio.updateContinuous(false, 0, false, 0, false);
    }

    this.particles.update(simDt);
    this.updateCamera(dt);
    this.updateLightingRig();

    // Keep sky centered on camera so horizon never clips
    if (this.skyMesh) {
      this.skyMesh.position.copy(this.camera.position);
    }

    if (this.eventTimer > 0) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.eventLabel = null;
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD emissions (~20Hz) so React never slows the 60fps loop
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private updateCountdown(dt: number): void {
    this.countdownTimer -= dt;
    const displayInt = Math.ceil(this.countdownTimer);
    if (displayInt < this.lastCountdownInt && displayInt >= 0) {
      this.lastCountdownInt = displayInt;
      if (displayInt >= 1 && displayInt <= 3) {
        this.audio.playCountdown(false);
        this.chassisBounce = -0.05; // Engine blip squat
      }
    }

    // Rev audio anticipation during countdown
    const rev = 0.25 + Math.abs(Math.sin(this.totalTime * 6)) * 0.28;
    this.audio.updateContinuous(true, rev, false, 0, false);
    this.chassisBounce = THREE.MathUtils.damp(this.chassisBounce, 0, 9, dt);
    this.updateCarTransform();

    if (this.countdownTimer <= 0) {
      this.phase = 'racing';
      this.audio.playCountdown(true);
      this.speed = 11; // Crisp launch surge
      this.chassisBounce = -0.09;
      for (const r of this.rivals) {
        r.speed = 9 + Math.random() * 4.5;
      }
      this.callbacks.onPhaseChange('racing');
      this.triggerEvent('GO!');
      this.emitHud();
    }
  }

  private updateRacePhysics(dt: number): void {
    if (!this.track || !this.car) return;

    const upgrades = this.customization.upgrades[this.customization.vehicleId];
    const eff = getEffectiveSpecs(this.customization.vehicleId, upgrades);
    const halfRoad = this.track.def.roadWidth * 0.5;

    this.elapsedSec += dt;

    // Sample road geometry under car
    this.track.sampleAt(this.s, _sample);
    const slopeDown = Math.max(0, -_sample.tangent.y); // positive downhill grade

    // Resolve steering input (-1 left .. +1 right)
    let steerInput = 0;
    if (this.input.useAnalogSteer) {
      steerInput = THREE.MathUtils.clamp(this.input.analogSteer, -1, 1);
    } else {
      if (this.input.steerLeft) steerInput -= 1;
      if (this.input.steerRight) steerInput += 1;
    }

    const wantThrottle =
      this.input.throttle || (this.settings.autoAccel && !this.input.brake);
    const wantBrake = this.input.brake;

    // Nitro logic
    const canNitro = this.input.nitro && this.nitro > 0.03;
    if (canNitro && !this.nitroActive) {
      this.triggerHaptic(22);
    }
    this.nitroActive = canNitro;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt / eff.nitroDuration);
    } else {
      // Gentle baseline regeneration so players always feel tactical flow
      this.nitro = Math.min(1, this.nitro + dt * 0.022);
    }

    if (this.boostPadTimer > 0) {
      this.boostPadTimer = Math.max(0, this.boostPadTimer - dt);
    }

    const boostActive = this.nitroActive || this.boostPadTimer > 0;
    const maxAllowedSpeed =
      eff.topSpeed *
      (1 + slopeDown * 0.8) *
      (boostActive ? 1.24 : 1.0) *
      (this.drafting ? 1.09 : 1.0);

    // Longitudinal acceleration (gravity assists downhill!)
    const gravityAccel = 6.2 + slopeDown * 28.0;
    if (wantBrake) {
      this.speed -= 34 * dt;
    } else if (wantThrottle || boostActive) {
      const accel =
        eff.accel * (0.58 + (1 - Math.min(1, this.speed / maxAllowedSpeed)) * 0.72) +
        gravityAccel * 0.45 +
        (this.nitroActive ? eff.nitroPower : 0) +
        (this.boostPadTimer > 0 ? 22 : 0) +
        (this.drafting ? 5.5 : 0);
      this.speed += accel * dt;
    } else {
      // Natural downhill coasting momentum
      this.speed += (gravityAccel * 0.36 - this.speed * 0.14) * dt;
    }

    // Gentle aerodynamic drag above max speed
    if (this.speed > maxAllowedSpeed) {
      this.speed = THREE.MathUtils.damp(this.speed, maxAllowedSpeed, 2.2, dt);
    }
    this.speed = THREE.MathUtils.clamp(this.speed, 8, 92);

    const speedKmh = this.speed * 3.6;
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;

    // Lateral steering + centrifugal push on downhill corners
    const speedNorm = THREE.MathUtils.clamp(this.speed / 45, 0.35, 1.4);
    const turnForce = steerInput * 34 * eff.handling * speedNorm;
    const centrifugal = -_sample.curvature * this.speed * this.speed * 0.052;
    const brakeDriftBoost = wantBrake && Math.abs(steerInput) > 0.15 ? 1.38 : 1.0;

    this.lateralVel += (turnForce * brakeDriftBoost + centrifugal) * dt;
    const lateralDamp =
      this.airborne
        ? 1.5
        : (wantBrake ? 2.4 : 4.2) * eff.driftGrip;
    this.lateralVel = THREE.MathUtils.damp(this.lateralVel, 0, lateralDamp, dt);
    this.lateral += this.lateralVel * dt;

    // Drift detection & rewards (lateral slip generates smoke + nitro charge!)
    const absLatVel = Math.abs(this.lateralVel);
    this.drifting =
      !this.airborne &&
      this.speed > 26 &&
      ((absLatVel > 6.8 && Math.abs(steerInput) > 0.15) ||
        (wantBrake && absLatVel > 4.2));

    if (this.drifting) {
      const rate = Math.round(absLatVel * 14);
      this.currentDriftPoints += rate * dt;
      this.nitro = Math.min(1, this.nitro + dt * 0.14);
    } else if (this.currentDriftPoints > 0) {
      if (this.currentDriftPoints >= 65) {
        const banked = Math.round(this.currentDriftPoints);
        this.driftScore += banked;
        if (banked >= 220) {
          this.triggerEvent(`DRIFT +${banked}`);
        }
      }
      this.currentDriftPoints = 0;
    }

    // Visual slip angle, wheel steer, suspension roll & pitch
    this.steerVisual = THREE.MathUtils.damp(this.steerVisual, steerInput, 12, dt);
    const targetSlip = THREE.MathUtils.clamp(-this.lateralVel * 0.022, -0.34, 0.34);
    this.headingSlip = THREE.MathUtils.damp(this.headingSlip, targetSlip, 8, dt);
    this.bodyRoll = THREE.MathUtils.damp(
      this.bodyRoll,
      THREE.MathUtils.clamp(this.lateralVel * 0.0085, -0.1, 0.1),
      9,
      dt
    );
    const targetPitch = this.nitroActive
      ? -0.045
      : wantBrake
      ? 0.048
      : -0.015;
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 7, dt);
    this.chassisBounce = THREE.MathUtils.damp(this.chassisBounce, 0, 10, dt);

    // Guardrail collision & metallic spark bounce
    const railLimit = halfRoad - 1.18;
    if (this.railScrapeCooldown > 0) this.railScrapeCooldown -= dt;

    if (Math.abs(this.lateral) > railLimit) {
      const side = Math.sign(this.lateral);
      this.lateral = side * railLimit;
      if (Math.abs(this.lateralVel) > 2.2) {
        this.lateralVel = -side * Math.max(3.5, Math.abs(this.lateralVel) * 0.36);
        this.speed *= 0.94;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
        if (this.railScrapeCooldown <= 0) {
          this.railScrapeCooldown = 0.16;
          this.audio.playRailScrape();
          this.triggerHaptic(18);
          _tmpV1
            .copy(_sample.point)
            .addScaledVector(_sample.right, side * (halfRoad - 0.1))
            .add(new THREE.Vector3(0, 0.65, 0));
          _carVelVec.copy(_sample.tangent).multiplyScalar(this.speed);
          this.particles.spawnSparks(_tmpV1, _carVelVec, 0xffd166, 9);
        }
      } else {
        this.lateralVel = 0;
      }
    }

    // Subtle downhill crest air-time on steep drops at very high speed
    const prevS = this.s;
    this.s += this.speed * dt;
    this.wheelSpinAngle += (this.speed / VEHICLE_SPECS[this.customization.vehicleId].wheelRadius) * dt;

    if (!this.airborne && this.speed > 56) {
      this.track.sampleAt(this.s + 3, _sample);
      const nextSlope = -_sample.tangent.y;
      if (nextSlope - slopeDown > 0.045) {
        this.airborne = true;
        this.airVelY = 3.8 + (this.speed - 56) * 0.09;
      }
    }
    if (this.airborne) {
      this.airTimeAccum += dt;
      this.airVelY -= 16.5 * dt;
      this.airY += this.airVelY * dt;
      if (this.airY <= 0) {
        this.airY = 0;
        this.airVelY = 0;
        this.airborne = false;
        this.chassisBounce = -0.14;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        this.nitro = Math.min(1, this.nitro + 0.08);
      }
    }

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt * 0.34);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
      }
    }

    // Update car transform before spawning exhaust/drift particles & checking collisions
    this.updateCarTransform();

    // Tire smoke & sparks during drift or nitro
    this.smokeAccum += dt;
    if (this.drifting && this.smokeAccum >= 0.032) {
      this.smokeAccum = 0;
      const spec = VEHICLE_SPECS[this.customization.vehicleId];
      for (const sx of [-spec.trackWidth * 0.45, spec.trackWidth * 0.45]) {
        _tmpV1
          .copy(_carWorldPos)
          .addScaledVector(_sample.right, sx)
          .addScaledVector(_sample.tangent, -spec.wheelBase * 0.42);
        this.particles.spawnSmoke(_tmpV1, 0xe8edf2, 0.85);
      }
    } else if (this.nitroActive && this.smokeAccum >= 0.04) {
      this.smokeAccum = 0;
      _tmpV1.copy(_carWorldPos).addScaledVector(_sample.tangent, -2.5);
      _tmpV1.y += 0.35;
      _carVelVec.copy(_sample.tangent).multiplyScalar(-this.speed * 0.35);
      this.particles.spawnSparks(_tmpV1, _carVelVec, 0x38bdf8, 3);
    }

    // Speed pad / destructible / hazard collision checks
    this.checkPropCollisions(prevS);

    // Check sector checkpoints for live split delta
    for (let i = 0; i < this.track.checkpointS.length; i++) {
      const cpS = this.track.checkpointS[i];
      if (!this.passedCheckpoints.has(i) && this.s >= cpS) {
        this.passedCheckpoints.add(i);
        const expectedTime = this.targetTimeSec * (cpS / this.track.totalLength);
        this.splitDeltaSec = this.elapsedSec - expectedTime;
        this.checkpointSeq++;
        this.triggerEvent(
          `SECTOR ${i + 1} · ${this.splitDeltaSec <= 0 ? '-' : '+'}${Math.abs(
            this.splitDeltaSec
          ).toFixed(2)}s`
        );
      }
    }

    // Update continuous Web Audio synth
    const gear = Math.min(6, Math.max(1, Math.floor(speedKmh / 44) + 1));
    const rpmRatio = THREE.MathUtils.clamp(
      ((speedKmh % 44) / 44) * 0.7 + 0.25 + (gear - 1) * 0.06,
      0.15,
      1.15
    );
    this.audio.updateContinuous(
      true,
      rpmRatio,
      this.nitroActive,
      this.drifting ? Math.min(1, absLatVel / 14) : 0,
      this.airborne
    );

    // Check finish line!
    if (this.s >= this.track.totalLength - 42) {
      this.finishRace();
    }
  }

  private updateRivals(dt: number): void {
    if (!this.track) return;
    const halfRoad = this.track.def.roadWidth * 0.5;
    const laneLimit = halfRoad - 1.9;
    const finishS = this.track.totalLength - 42;

    this.drafting = false;

    for (const r of this.rivals) {
      if (r.bumpCooldown > 0) r.bumpCooldown = Math.max(0, r.bumpCooldown - dt);

      this.track.sampleAt(r.s, _rivalSample);
      const slopeDown = Math.max(0, -_rivalSample.tangent.y);

      // Gentle dynamic pack rubber-banding keeps racing thrilling & wheel-to-wheel
      const gap = this.s - r.s; // positive = player is ahead of rival
      let rubberBand = 0;
      if (gap > 95) rubberBand = Math.min(11, (gap - 95) * 0.085);
      else if (gap > 35) rubberBand = (gap - 35) * 0.04;
      else if (gap < -95) rubberBand = Math.max(-9.5, (gap + 95) * 0.07);
      else if (gap < -38) rubberBand = (gap + 38) * 0.035;

      // Occasional AI nitro burst on straight sections
      if (r.nitroTimer > 0) {
        r.nitroTimer = Math.max(0, r.nitroTimer - dt);
        r.nitroActive = r.nitroTimer > 0;
      } else {
        r.nitroCooldown -= dt;
        if (r.nitroCooldown <= 0 && Math.abs(_rivalSample.curvature) < 0.08) {
          r.nitroTimer = 1.1 + Math.random() * 0.9;
          r.nitroCooldown = 5.5 + Math.random() * 4.5;
          r.nitroActive = true;
        }
      }

      // Corner braking logic for authentic tail-light flashes
      r.braking = Math.abs(_rivalSample.curvature) > 0.14 && r.speed > r.baseSpeed * 0.85;
      const targetSpeed =
        (r.baseSpeed + slopeDown * 38 + rubberBand) *
        (r.nitroActive ? 1.16 : 1.0) *
        (r.braking ? 0.91 : 1.0);

      r.speed = THREE.MathUtils.damp(r.speed, Math.max(20, Math.min(78, targetSpeed)), 1.65, dt);

      const prevS = r.s;
      r.s += r.speed * dt;
      r.wheelSpinAngle += (r.speed / VEHICLE_SPECS[r.vehicleId].wheelRadius) * dt;

      // Mark finish time if rival crosses line first
      if (!r.finished && r.s >= finishS) {
        r.finished = true;
        r.finishTime = this.elapsedSec;
      }

      // Lane weaving & boulder avoidance lookahead
      r.laneTimer -= dt;
      if (r.laneTimer <= 0) {
        r.laneTimer = 1.8 + Math.random() * 2.4;
        const apexBias = -Math.sign(_rivalSample.curvature) * laneLimit * 0.45;
        r.targetLateral = THREE.MathUtils.clamp(
          apexBias + (Math.random() - 0.5) * laneLimit * 1.1,
          -laneLimit,
          laneLimit
        );
      }

      let avoidLat = r.targetLateral;
      for (const p of this.track.props) {
        if (!p.active || p.kind !== 'boulder') continue;
        const ahead = p.s - r.s;
        if (ahead > 0 && ahead < 28 && Math.abs(avoidLat - p.lateral) < 3.2) {
          avoidLat = p.lateral > 0 ? p.lateral - 4.4 : p.lateral + 4.4;
          avoidLat = THREE.MathUtils.clamp(avoidLat, -laneLimit, laneLimit);
        }
      }

      const steerErr = avoidLat - r.lateral;
      const desiredLatVel = THREE.MathUtils.clamp(steerErr * 2.9, -11, 11);
      r.lateralVel = THREE.MathUtils.damp(r.lateralVel, desiredLatVel, 5.2, dt);
      r.lateral = THREE.MathUtils.clamp(r.lateral + r.lateralVel * dt, -laneLimit - 0.5, laneLimit + 0.5);

      r.steerVisual = THREE.MathUtils.damp(
        r.steerVisual,
        THREE.MathUtils.clamp(r.lateralVel / 10, -1, 1),
        9,
        dt
      );
      r.bodyRoll = THREE.MathUtils.damp(
        r.bodyRoll,
        THREE.MathUtils.clamp(r.lateralVel * 0.008, -0.09, 0.09),
        8,
        dt
      );
      r.bodyPitch = THREE.MathUtils.damp(
        r.bodyPitch,
        r.nitroActive ? -0.04 : r.braking ? 0.045 : -0.01,
        7,
        dt
      );

      // AI rivals smash crates/cones/barrels/barricades they plow through!
      for (const p of this.track.props) {
        if (!p.active) continue;
        if (p.s < prevS - 2.0 || p.s > r.s + 2.4) continue;
        if (p.kind === 'boost_pad') {
          if (Math.abs(r.lateral - p.lateral) < p.radius + 0.8) {
            r.nitroTimer = Math.max(r.nitroTimer, 0.7);
            r.nitroActive = true;
          }
          continue;
        }
        if (p.kind === 'nitro_can' || p.kind === 'boulder') continue;
        if (Math.abs(r.lateral - p.lateral) < p.radius + 0.85) {
          p.active = false;
          if (p.mesh) p.mesh.visible = false;
          _rivalVelVec.copy(_rivalSample.tangent).multiplyScalar(r.speed);
          const col =
            p.kind === 'crate'
              ? 0xb87a3d
              : p.kind === 'barricade'
              ? 0xf59e0b
              : p.kind === 'barrel'
              ? 0xdc2626
              : 0xff5c1b;
          this.particles.spawnSmashBurst(p.position, _rivalVelVec, col, 8);
        }
      }

      // Check player drafting / slipstream behind this rival
      const distAheadOfPlayer = r.s - this.s;
      if (
        !this.airborne &&
        distAheadOfPlayer > 5.0 &&
        distAheadOfPlayer < 21.0 &&
        Math.abs(r.lateral - this.lateral) < 2.25 &&
        this.speed > 28
      ) {
        this.drafting = true;
        this.nitro = Math.min(1, this.nitro + dt * 0.09);
      }

      this.positionRivalVisual(r);
    }

    // Track real-time overtakes!
    const { rank } = this.computeLiveRank();
    if (this.elapsedSec > 1.8 && rank < this.lastRank) {
      this.triggerEvent(`OVERTAKE · P${rank}`);
      this.nitro = Math.min(1, this.nitro + 0.08);
    }
    this.lastRank = rank;
  }

  private resolveCarCollisions(dt: number): void {
    if (this.carBumpCooldown > 0) this.carBumpCooldown = Math.max(0, this.carBumpCooldown - dt);

    // 1. Player <-> AI rival door-to-door & bumper collisions
    const halfRoad = this.track ? this.track.def.roadWidth * 0.5 : 7.5;
    for (const r of this.rivals) {
      const ds = r.s - this.s;
      const dl = r.lateral - this.lateral;
      if (Math.abs(ds) < 4.5 && Math.abs(dl) < 2.15) {
        if (Math.abs(dl) > 1.15 || Math.abs(ds) < 3.1) {
          // Side-by-side door rub / push apart
          const pushSign = dl >= 0 ? -1 : 1;
          const overlap = Math.max(0, 2.2 - Math.abs(dl));
          this.lateral = THREE.MathUtils.clamp(
            this.lateral + pushSign * overlap * 0.65,
            -(halfRoad - 1.25),
            halfRoad - 1.25
          );
          r.lateral = THREE.MathUtils.clamp(
            r.lateral - pushSign * overlap * 0.65,
            -(halfRoad - 1.25),
            halfRoad - 1.25
          );
          this.lateralVel += pushSign * 7.5;
          r.lateralVel -= pushSign * 7.5;
        } else if (ds > 0) {
          // Rear-ended rival: nudge them forward, slightly check player speed
          r.speed += 5.5;
          this.speed = Math.max(12, this.speed * 0.94);
          this.s = r.s - 4.5;
        } else {
          // Rival bumped player from behind: mini boost forward!
          this.speed += 4.0;
          r.speed *= 0.93;
        }

        if (this.carBumpCooldown <= 0 && r.bumpCooldown <= 0) {
          this.carBumpCooldown = 0.22;
          r.bumpCooldown = 0.22;
          this.audio.playRailScrape();
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.26);
          this.triggerHaptic(22);
          _tmpV1
            .copy(this.car ? this.car.root.position : _carWorldPos)
            .lerp(r.rig.root.position, 0.5);
          _tmpV1.y += 0.65;
          _carVelVec.copy(_sample.tangent).multiplyScalar(this.speed);
          this.particles.spawnSparks(_tmpV1, _carVelVec, 0xffd166, 9);
        }
      }
    }

    // 2. AI <-> AI gentle lateral separation so pack cars never overlap
    for (let i = 0; i < this.rivals.length; i++) {
      for (let j = i + 1; j < this.rivals.length; j++) {
        const a = this.rivals[i];
        const b = this.rivals[j];
        if (Math.abs(a.s - b.s) < 4.8 && Math.abs(a.lateral - b.lateral) < 2.25) {
          const sign = a.lateral >= b.lateral ? 1 : -1;
          a.lateral += sign * 0.14;
          b.lateral -= sign * 0.14;
        }
      }
    }
  }

  private checkPropCollisions(prevS: number): void {
    if (!this.track) return;
    _carVelVec.copy(_sample.tangent).multiplyScalar(this.speed);

    for (const p of this.track.props) {
      if (!p.active) continue;
      // Fast longitudinal rejection
      if (p.s < prevS - 2.6 || p.s > this.s + 2.8) continue;
      const latDiff = Math.abs(this.lateral - p.lateral);
      if (latDiff > p.radius + 1.15) continue;

      if (p.kind === 'boost_pad') {
        if (!p.triggered) {
          p.triggered = true;
          this.boostPadTimer = 1.05;
          this.nitro = Math.min(1, this.nitro + 0.12);
          this.audio.playBoostPad();
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.26);
          this.triggerHaptic(28);
          this.triggerEvent('BOOST PAD');
        }
        continue;
      }

      if (p.kind === 'nitro_can') {
        p.active = false;
        if (p.mesh) p.mesh.visible = false;
        this.nitro = Math.min(1, this.nitro + 0.34);
        this.audio.playNitroPickup();
        this.particles.spawnSparks(p.position, _carVelVec, 0x22d3ee, 14);
        this.triggerHaptic(20);
        this.triggerEvent('NITRO +34%');
        continue;
      }

      // Destructibles & boulders
      p.active = false;
      if (p.mesh) p.mesh.visible = false;

      if (p.kind === 'crate') {
        this.registerSmash();
        this.audio.playWoodSmash(1.0);
        this.particles.spawnSmashBurst(p.position, _carVelVec, 0xb87a3d, 15);
        this.particles.spawnSmoke(p.position, 0xd4b895, 1.1);
        this.nitro = Math.min(1, this.nitro + 0.08);
        this.speed *= 0.992;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        this.triggerHaptic(25);
      } else if (p.kind === 'barricade') {
        this.registerSmash();
        this.audio.playWoodSmash(1.3);
        this.particles.spawnSmashBurst(p.position, _carVelVec, 0xf59e0b, 18);
        this.particles.spawnSparks(p.position, _carVelVec, 0xffe066, 8);
        this.nitro = Math.min(1, this.nitro + 0.12);
        this.speed *= 0.97;
        this.hitstopTimer = 0.038;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
        this.triggerHaptic(45);
      } else if (p.kind === 'barrel') {
        this.registerSmash();
        this.audio.playWoodSmash(1.1);
        this.particles.spawnSmashBurst(p.position, _carVelVec, 0xdc2626, 12);
        this.particles.spawnSparks(p.position, _carVelVec, 0xff9f1c, 10);
        this.nitro = Math.min(1, this.nitro + 0.1);
        this.speed *= 0.985;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
        this.triggerHaptic(32);
      } else if (p.kind === 'cone') {
        this.registerSmash();
        this.audio.playConePop();
        this.particles.spawnSmashBurst(p.position, _carVelVec, 0xff5c1b, 6);
        this.nitro = Math.min(1, this.nitro + 0.04);
      } else if (p.kind === 'boulder') {
        // Heavy hazard penalty!
        this.audio.playHeavyImpact();
        this.particles.spawnSmashBurst(p.position, _carVelVec, 0x6b7280, 12);
        this.particles.spawnSparks(p.position, _carVelVec, 0xff6b35, 16);
        this.speed = Math.max(14, this.speed * 0.56);
        this.lateralVel += (this.lateral >= p.lateral ? 1 : -1) * 14;
        this.comboCount = 0;
        this.comboTimer = 0;
        this.hitstopTimer = 0.065;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
        this.triggerHaptic(90);
        this.triggerEvent('ROCK IMPACT!');
      }
    }
  }

  private registerSmash(): void {
    this.smashes++;
    this.comboCount++;
    this.comboTimer = 1.0;
    if (this.comboCount >= 3) {
      this.triggerEvent(`SMASH x${this.comboCount}`);
    }
  }

  private finishRace(): void {
    if (!this.track) return;
    // Bank any remaining active drift points
    if (this.currentDriftPoints > 0) {
      this.driftScore += Math.round(this.currentDriftPoints);
      this.currentDriftPoints = 0;
    }
    this.phase = 'finished';
    this.clearInputs();
    this.nitroActive = false;
    this.audio.playFinish();
    this.triggerHaptic(60);

    const def = this.track.def;
    let medal: RaceResult['medal'] = 'none';
    if (this.elapsedSec <= def.goldTime) medal = 'gold';
    else if (this.elapsedSec <= def.silverTime) medal = 'silver';
    else if (this.elapsedSec <= def.bronzeTime) medal = 'bronze';

    const finishBonus = 250;
    const medalBonus =
      medal === 'gold' ? 500 : medal === 'silver' ? 320 : medal === 'bronze' ? 180 : 60;
    const smashBonus = this.smashes * 18;
    const driftBonus = Math.round(this.driftScore * 0.16);
    const totalScore =
      Math.max(1000, Math.round(11500 - this.elapsedSec * 140)) +
      this.smashes * 120 +
      this.driftScore;

    // Build accurate 6-car pack standings from live positions & finish times
    const finishS = this.track.totalLength - 42;
    const combined: {
      driver: string;
      vehicleId: VehicleId;
      isPlayer: boolean;
      estTime: number;
    }[] = [
      {
        driver: 'You',
        vehicleId: this.customization.vehicleId,
        isPlayer: true,
        estTime: this.elapsedSec,
      },
      ...this.rivals.map((r) => ({
        driver: r.driver,
        vehicleId: r.vehicleId,
        isPlayer: false,
        estTime:
          r.finished && r.finishTime !== null
            ? r.finishTime
            : this.elapsedSec + Math.max(0.15, (finishS - r.s) / Math.max(20, r.speed)),
      })),
    ];
    combined.sort((a, b) => a.estTime - b.estTime);
    const leaderTime = combined[0].estTime;
    const standings = combined.map((c, idx) => ({
      rank: idx + 1,
      driver: c.driver,
      vehicleId: c.vehicleId,
      isPlayer: c.isPlayer,
      gapSec: Math.max(0, c.estTime - leaderTime),
    }));
    const playerStandingRank = standings.find((s) => s.isPlayer)?.rank ?? 1;

    const result: RaceResult = {
      trackId: this.trackId,
      vehicleId: this.customization.vehicleId,
      timeSec: this.elapsedSec,
      bestBefore: null,
      isNewBest: false,
      medal,
      rank: playerStandingRank,
      topSpeedKmh: Math.round(this.topSpeedKmh),
      smashes: this.smashes,
      driftScore: Math.round(this.driftScore),
      airTimeSec: this.airTimeAccum,
      totalScore,
      creditsEarned: finishBonus + medalBonus + smashBonus + driftBonus,
      breakdown: {
        finishBonus,
        medalBonus,
        smashBonus,
        driftBonus,
        recordBonus: 0,
      },
      standings,
    };

    this.callbacks.onRaceFinish(result);
    this.callbacks.onPhaseChange('finished');
    this.emitHud();
  }

  private updateCarTransform(): void {
    if (!this.track || !this.car) return;
    this.track.sampleAt(this.s, _sample);
    _carWorldPos
      .copy(_sample.point)
      .addScaledVector(_sample.right, this.lateral)
      .addScaledVector(_sample.up, this.airY);

    this.car.root.position.copy(_carWorldPos);

    // Orient car with -Z facing forward along track tangent
    _tmpV1.copy(_sample.tangent).negate(); // local +Z points backward
    _tmpV2.copy(_sample.up);
    _tmpV3.copy(_sample.right);
    _lookMat.makeBasis(_tmpV3, _tmpV2, _tmpV1);
    _targetQuat.setFromRotationMatrix(_lookMat);

    // Add slip yaw during drifts
    _euler.set(0, this.headingSlip, 0);
    _targetQuat.multiply(new THREE.Quaternion().setFromEuler(_euler));
    this.car.root.quaternion.copy(_targetQuat);

    // Chassis suspension roll, pitch & bounce
    this.car.chassis.rotation.z = -this.bodyRoll;
    this.car.chassis.rotation.x = this.bodyPitch;
    this.car.chassis.position.y = this.chassisBounce;

    // Ground contact shadow stays flush on asphalt even during crests/jumps
    this.car.contactShadow.position.y = 0.04 - this.airY * 0.96;
    const shadowScale = Math.max(0.55, 1 - this.airY * 0.14);
    this.car.contactShadow.scale.set(shadowScale, 1, shadowScale);

    // Front wheel steering & all-wheel rotation
    this.car.wheelSteerPivots[0].rotation.y = -this.steerVisual * 0.42;
    this.car.wheelSteerPivots[1].rotation.y = -this.steerVisual * 0.42;
    for (const node of this.car.wheelSpinNodes) {
      node.rotation.x = -this.wheelSpinAngle;
    }

    // Brake light glow response
    const brakeIntensity = this.input.brake
      ? 4.2
      : this.track.def.hasNightLights
      ? 1.8
      : 1.0;
    for (const bm of this.car.brakeLightMats) {
      bm.emissiveIntensity = brakeIntensity;
    }

    // Nitro flames & dynamic exhaust glow
    const showFlames = this.nitroActive || this.boostPadTimer > 0;
    this.car.nitroFlames.visible = showFlames;
    if (showFlames) {
      const flicker = 0.85 + Math.random() * 0.45;
      this.car.nitroFlames.scale.set(
        0.92 + Math.random() * 0.16,
        0.92 + Math.random() * 0.16,
        flicker * (this.nitroActive ? 1.25 : 0.95)
      );
      this.car.nitroLight.intensity = 6.5 * flicker;
    } else {
      this.car.nitroLight.intensity = 0;
    }

    // Dusk headlights follow car direction
    if (this.track.def.hasNightLights) {
      this.headlightSpot.position
        .copy(_carWorldPos)
        .addScaledVector(_sample.up, 1.0)
        .addScaledVector(_sample.tangent, 1.8);
      this.headlightTarget.position
        .copy(_carWorldPos)
        .addScaledVector(_sample.tangent, 36)
        .addScaledVector(_sample.up, -0.4);
    }
  }

  private updateCamera(dt: number): void {
    if (!this.track || !this.car) return;
    this.track.sampleAt(this.s, _sample);
    _carWorldPos
      .copy(_sample.point)
      .addScaledVector(_sample.right, this.lateral);

    let targetFov = 62;

    if (this.phase === 'title') {
      // Sweeping heroic camera showcase at mountain overlook
      const dist = 7.8;
      _camDesired.set(
        _carWorldPos.x + Math.sin(this.titleOrbitAngle) * dist,
        _carWorldPos.y + 2.55 + Math.sin(this.titleOrbitAngle * 0.6) * 0.35,
        _carWorldPos.z + Math.cos(this.titleOrbitAngle) * dist
      );
      _camLookDesired.set(
        _carWorldPos.x,
        _carWorldPos.y + 0.85,
        _carWorldPos.z
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-4 * dt));
      _camLookCurrent.lerp(_camLookDesired, 1 - Math.exp(-5 * dt));
      this.camera.lookAt(_camLookCurrent);
      targetFov = 54;
    } else if (this.phase === 'garage') {
      const dist = 6.15;
      _camDesired.set(
        _carWorldPos.x + Math.sin(this.garageOrbitYaw) * dist,
        _carWorldPos.y + 1.85 + this.garageOrbitPitch * 2.2,
        _carWorldPos.z + Math.cos(this.garageOrbitYaw) * dist
      );
      // Offset look slightly downward so car sits cleanly above bottom garage dock!
      _camLookDesired.set(
        _carWorldPos.x,
        _carWorldPos.y + 0.28,
        _carWorldPos.z
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-9 * dt));
      _camLookCurrent.lerp(_camLookDesired, 1 - Math.exp(-9 * dt));
      this.camera.lookAt(_camLookCurrent);
      targetFov = 48;
    } else {
      const boost = this.nitroActive || this.boostPadTimer > 0;
      const mode = this.settings.cameraMode;
      const backDist =
        mode === 'bumper' ? -0.35 : mode === 'wide' ? 11.4 : 8.6 + (boost ? 1.05 : 0);
      const upDist = mode === 'bumper' ? 1.28 : mode === 'wide' ? 4.85 : 3.55;
      const lookAhead = mode === 'bumper' ? 32 : 13.5;

      _camDesired
        .copy(_carWorldPos)
        .addScaledVector(_sample.tangent, -backDist)
        .addScaledVector(_sample.up, upDist + this.airY * 0.45)
        .addScaledVector(_sample.right, mode === 'bumper' ? 0 : -this.headingSlip * 2.6);

      _camLookDesired
        .copy(_carWorldPos)
        .addScaledVector(_sample.tangent, lookAhead)
        .addScaledVector(_sample.up, mode === 'bumper' ? 0.9 : 1.05 + this.airY * 0.25);

      const followK = mode === 'bumper' ? 24 : 9.5;
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-followK * dt));
      _camLookCurrent.lerp(_camLookDesired, 1 - Math.exp(-12 * dt));

      // Decaying impact/nitro camera shake
      if (this.shakeIntensity > 0.005) {
        this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 0.9;
        this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.65;
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 8.5, dt);
      } else {
        this.shakeIntensity = 0;
      }

      this.camera.lookAt(_camLookCurrent);
      // Subtle banking tilt in turns
      this.camera.rotation.z += THREE.MathUtils.clamp(-this.lateralVel * 0.0022, -0.055, 0.055);

      targetFov =
        (mode === 'bumper' ? 74 : mode === 'wide' ? 66 : 62) +
        THREE.MathUtils.clamp((this.speed - 25) * 0.22, 0, 11) +
        (boost ? 7.5 : 0);
    }

    this.fovCurrent = THREE.MathUtils.damp(this.fovCurrent, targetFov, 7, dt);
    if (Math.abs(this.camera.fov - this.fovCurrent) > 0.08) {
      this.camera.fov = this.fovCurrent;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateLightingRig(): void {
    if (!this.track) return;
    const def = this.track.def;
    const dir = _tmpV1.set(...def.sunDirection).normalize();
    // Anchor directional shadow frustum cleanly on the player car
    this.sunLight.position.copy(_carWorldPos).addScaledVector(dir, 58);
    this.sunLight.target.position.copy(_carWorldPos);
    this.sunLight.target.updateMatrixWorld();
  }

  private computeLiveRank(): { rank: number; total: number } {
    if (this.rivals.length > 0) {
      let aheadCount = 0;
      for (const r of this.rivals) {
        if (r.s > this.s) aheadCount++;
      }
      return { rank: aheadCount + 1, total: this.rivals.length + 1 };
    }
    const total = this.rivalTimes.length + 1;
    if (!this.track || this.elapsedSec <= 0.1) return { rank: total, total };
    const progress = THREE.MathUtils.clamp(
      this.s / Math.max(1, this.track.totalLength - 42),
      0,
      1
    );
    let aheadCount = 0;
    for (const rTime of this.rivalTimes) {
      const rivalProg = THREE.MathUtils.clamp(this.elapsedSec / rTime, 0, 1.2);
      if (rivalProg > progress) aheadCount++;
    }
    return { rank: aheadCount + 1, total };
  }

  private emitHud(): void {
    const totalMeters = this.track ? Math.max(1, this.track.totalLength - 42) : 1800;
    const distanceMeters = Math.min(totalMeters, Math.max(0, this.s - 26));
    const speedKmh = Math.round(this.speed * 3.6);
    const gear = Math.min(6, Math.max(1, Math.floor(speedKmh / 44) + 1));
    const rpmRatio = THREE.MathUtils.clamp(((speedKmh % 44) / 44) * 0.78 + 0.18, 0.1, 1);
    const { rank, total } = this.computeLiveRank();

    this.callbacks.onHudUpdate({
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh,
      gear,
      rpmRatio,
      nitro: this.nitro,
      nitroActive: this.nitroActive || this.boostPadTimer > 0,
      drifting: this.drifting,
      drafting: this.drafting,
      airborne: this.airborne,
      elapsedSec: this.elapsedSec,
      progress: distanceMeters / totalMeters,
      distanceMeters: Math.round(distanceMeters),
      totalMeters: Math.round(totalMeters),
      splitDeltaSec: this.splitDeltaSec,
      smashes: this.smashes,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      driftScore: Math.round(this.driftScore),
      currentDriftPoints: Math.round(this.currentDriftPoints),
      rankLive: rank,
      totalRacers: total,
      eventLabel: this.eventLabel,
      eventSeq: this.eventSeq,
      checkpointSeq: this.checkpointSeq,
      wrongSideWarning: false,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.track?.dispose();
    this.car?.dispose();
    this.disposeRivals();
    this.particles.dispose();
    this.skyMat?.dispose();
    this.skyMesh?.geometry.dispose();
    this.pmremEnv.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}

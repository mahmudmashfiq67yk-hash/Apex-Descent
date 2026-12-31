import * as THREE from 'three';
import {
  NITRO_COLOR_OPTIONS,
  PAINT_OPTIONS,
  RIM_FINISH_OPTIONS,
  VEHICLE_SPECS,
  VehicleCustomization,
} from './types';
import { createCarbonFiberTexture, createContactShadowTexture } from './textures';

export interface CarRig {
  root: THREE.Group;
  chassis: THREE.Group;
  wheelSteerPivots: [THREE.Group, THREE.Group]; // front L, front R
  wheelSpinNodes: THREE.Group[]; // FL, FR, RL, RR
  brakeLightMats: THREE.MeshStandardMaterial[];
  headlightMats: THREE.MeshStandardMaterial[];
  nitroFlames: THREE.Group;
  nitroLight: THREE.PointLight;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

function createExtrudedSideProfile(
  points: [number, number][],
  width: number,
  bevelSize = 0.08
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Center along Z then rotate so profile length runs along -Z (forward) and width along X
  geo.translate(0, 0, -width / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildWheelGroup(
  radius: number,
  width: number,
  tireMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial,
  rotorMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  rimStyle: VehicleCustomization['rimStyle']
): { wheelPivot: THREE.Group; spinNode: THREE.Group } {
  const wheelPivot = new THREE.Group();
  const spinNode = new THREE.Group();
  wheelPivot.add(spinNode);

  // Tire tread cylinder oriented with axle along X
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinNode.add(tire);

  // Rounded sidewall shoulder torus
  const sidewallGeo = new THREE.TorusGeometry(radius * 0.84, width * 0.16, 10, 24);
  sidewallGeo.rotateY(Math.PI / 2);
  const swOut = new THREE.Mesh(sidewallGeo, tireMat);
  swOut.position.x = width * 0.36;
  const swIn = new THREE.Mesh(sidewallGeo, tireMat);
  swIn.position.x = -width * 0.36;
  spinNode.add(swOut, swIn);

  // Metallic rim barrel
  const rimR = radius * 0.68;
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  spinNode.add(barrel);

  // Inner brake rotor disc
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, width * 0.22, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = width * 0.18;
  spinNode.add(rotor);

  // Spoke patterns based on customization
  const faceX = width * 0.43;
  if (rimStyle === 'aero_dish') {
    const dishGeo = new THREE.CylinderGeometry(rimR * 0.96, rimR * 0.82, 0.04, 18);
    dishGeo.rotateZ(Math.PI / 2);
    const dishL = new THREE.Mesh(dishGeo, rimMat);
    dishL.position.x = -faceX * 0.95;
    const dishR = new THREE.Mesh(dishGeo, rimMat);
    dishR.position.x = faceX * 0.95;
    spinNode.add(dishL, dishR);

    const slotGeo = new THREE.BoxGeometry(0.06, rimR * 0.36, 0.05);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const slot = new THREE.Mesh(slotGeo, tireMat);
        slot.position.set(
          side * faceX,
          Math.cos(angle) * rimR * 0.62,
          Math.sin(angle) * rimR * 0.62
        );
        slot.rotation.x = -angle;
        spinNode.add(slot);
      }
    }
  } else {
    const spokeCount = rimStyle === 'multi_mesh' ? 10 : 5;
    const spokeGeo = new THREE.BoxGeometry(
      0.045,
      rimR * 1.85,
      rimStyle === 'multi_mesh' ? 0.036 : 0.055
    );
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI;
      const spokeOut = new THREE.Mesh(spokeGeo, rimMat);
      spokeOut.position.x = faceX * 0.96;
      spokeOut.rotation.x = a;
      const spokeIn = new THREE.Mesh(spokeGeo, rimMat);
      spokeIn.position.x = -faceX * 0.96;
      spokeIn.rotation.x = a;
      spinNode.add(spokeOut, spokeIn);
    }
  }

  // Center lock lug cap
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.28, width * 0.94, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, caliperMat);
  spinNode.add(hub);

  // Static brake caliper inside wheel pivot (does not spin)
  const calGeo = new THREE.BoxGeometry(width * 0.4, radius * 0.32, radius * 0.2);
  const cal = new THREE.Mesh(calGeo, caliperMat);
  cal.position.set(0, radius * 0.14, -radius * 0.36);
  wheelPivot.add(cal);

  return { wheelPivot, spinNode };
}

export function buildVehicle(
  customization: VehicleCustomization,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  hasNightLights: boolean
): CarRig {
  const spec = VEHICLE_SPECS[customization.vehicleId];
  const paintOpt =
    PAINT_OPTIONS.find((p) => p.id === customization.paintId) ?? PAINT_OPTIONS[0];
  const rimOpt =
    RIM_FINISH_OPTIONS.find((r) => r.id === customization.rimFinishId) ??
    RIM_FINISH_OPTIONS[0];
  const nitroOpt =
    NITRO_COLOR_OPTIONS.find((n) => n.id === customization.nitroColorId) ??
    NITRO_COLOR_OPTIONS[0];

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const carbonTex = createCarbonFiberTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  // Calibrated PBR automotive paint
  const paintParams: THREE.MeshPhysicalMaterialParameters = {
    color: new THREE.Color(paintOpt.hex),
    metalness:
      customization.finish === 'matte'
        ? 0.28
        : customization.finish === 'pearl'
        ? 0.72
        : 0.62,
    roughness:
      customization.finish === 'matte'
        ? 0.56
        : customization.finish === 'pearl'
        ? 0.2
        : 0.16,
    clearcoat: customization.finish === 'matte' ? 0.08 : 1.0,
    clearcoatRoughness: customization.finish === 'matte' ? 0.5 : 0.07,
  };
  if (customization.finish === 'pearl') {
    paintParams.iridescence = 0.75;
    paintParams.iridescenceIOR = 1.38;
  }
  const bodyPaintMat = new THREE.MeshPhysicalMaterial(paintParams);

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(paintOpt.accentHex),
    roughness: 0.28,
    metalness: 0.55,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    roughness: 0.42,
    metalness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0d1624'),
    roughness: 0.06,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.78,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#191b1f'),
    roughness: 0.88,
    metalness: 0.04,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimOpt.hex),
    metalness: rimOpt.metalness,
    roughness: rimOpt.roughness,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8e95a0'),
    metalness: 0.9,
    roughness: 0.32,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(paintOpt.accentHex),
    metalness: 0.45,
    roughness: 0.34,
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9aa3b2'),
    metalness: 0.94,
    roughness: 0.24,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff9e6'),
    emissive: new THREE.Color('#fff2cc'),
    emissiveIntensity: hasNightLights ? 3.2 : 1.6,
    roughness: 0.12,
    metalness: 0.1,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#881118'),
    emissive: new THREE.Color('#ff1e2d'),
    emissiveIntensity: hasNightLights ? 1.8 : 1.0,
    roughness: 0.18,
    metalness: 0.1,
  });

  const baseY = spec.groundClearance;
  const halfL = spec.bodyLength * 0.5;
  const halfW = spec.bodyWidth * 0.5;

  // --- 1. Primary sculpted side profile (different silhouette per car!) ---
  let mainProfile: [number, number][];
  let cabinGeo: THREE.BufferGeometry;
  let cabinY = 0;
  let cabinZ = 0;
  let spoilerZ = halfL - 0.24;
  let spoilerY = baseY + spec.bodyHeight * 0.58;

  if (spec.id === 'kodiak') {
    // Tall, compact rally hatch
    mainProfile = [
      [-halfL, baseY + 0.12],
      [-halfL + 0.18, baseY + 0.42],
      [-halfL + 1.05, baseY + 0.58],
      [-0.65, baseY + 0.62],
      [halfL - 0.25, baseY + 0.66],
      [halfL, baseY + 0.52],
      [halfL - 0.06, baseY + 0.12],
      [-halfL + 0.08, baseY + 0.04],
    ];
    cabinGeo = createExtrudedSideProfile(
      [
        [-1.12, 0.0],
        [-0.45, 0.64],
        [1.15, 0.64],
        [1.62, 0.0],
      ],
      spec.bodyWidth * 0.78,
      0.06
    );
    cabinY = baseY + 0.58;
    cabinZ = 0.08;
    spoilerZ = halfL - 0.16;
    spoilerY = baseY + 1.24;
  } else if (spec.id === 'scorpion') {
    // Ultra-low wedge descent prototype
    mainProfile = [
      [-halfL, baseY + 0.06],
      [-halfL + 0.45, baseY + 0.28],
      [-halfL + 1.45, baseY + 0.48],
      [0.2, baseY + 0.52],
      [halfL - 0.4, baseY + 0.58],
      [halfL, baseY + 0.44],
      [halfL - 0.08, baseY + 0.06],
      [-halfL + 0.12, baseY + 0.02],
    ];
    cabinGeo = createExtrudedSideProfile(
      [
        [-1.15, 0.0],
        [-0.18, 0.46],
        [0.72, 0.44],
        [1.42, 0.0],
      ],
      spec.bodyWidth * 0.66,
      0.07
    );
    cabinY = baseY + 0.45;
    cabinZ = 0.02;
    spoilerZ = halfL - 0.2;
    spoilerY = baseY + 0.62;
  } else {
    // Valkyrie GT wide-body alpine coupe
    mainProfile = [
      [-halfL, baseY + 0.1],
      [-halfL + 0.3, baseY + 0.36],
      [-halfL + 1.25, baseY + 0.52],
      [0.35, baseY + 0.56],
      [halfL - 0.35, baseY + 0.6],
      [halfL, baseY + 0.46],
      [halfL - 0.08, baseY + 0.08],
      [-halfL + 0.12, baseY + 0.03],
    ];
    cabinGeo = createExtrudedSideProfile(
      [
        [-1.08, 0.0],
        [-0.36, 0.52],
        [0.64, 0.5],
        [1.45, 0.0],
      ],
      spec.bodyWidth * 0.72,
      0.07
    );
    cabinY = baseY + 0.51;
    cabinZ = 0.16;
    spoilerZ = halfL - 0.22;
    spoilerY = baseY + 0.63;
  }

  // Note: ExtrudeGeometry profile X maps to +Z after rotateY(Math.PI/2), so invert X points if needed:
  // In createExtrudedSideProfile, positive X of shape -> -Z (forward)! So our negative X profile points are rear? Wait:
  // Let's verify: (x, y, z) rotated around +Y by +PI/2 becomes (z, y, -x).
  // So shape x < 0 maps to world z > 0 (REAR), shape x > 0 maps to world z < 0 (FRONT).
  // Flip our profile X so our nose (-halfL above) faces -Z (FORWARD):
  const flippedMain = mainProfile.map(([px, py]): [number, number] => [-px, py]).reverse();
  const bodyGeo = createExtrudedSideProfile(flippedMain, spec.bodyWidth * 0.88, 0.09);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassis.add(bodyMesh);

  // --- 2. Glass cockpit canopy ---
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.position.set(0, cabinY, cabinZ);
  cabinMesh.castShadow = true;
  chassis.add(cabinMesh);

  // Painted roof cap over glass canopy for crisp automotive silhouette
  const roofCapGeo = new THREE.BoxGeometry(
    spec.bodyWidth * (spec.id === 'kodiak' ? 0.72 : 0.58),
    0.07,
    spec.id === 'kodiak' ? 1.55 : spec.id === 'scorpion' ? 0.92 : 1.02
  );
  const roofCap = new THREE.Mesh(roofCapGeo, bodyPaintMat);
  roofCap.position.set(
    0,
    cabinY + (spec.id === 'kodiak' ? 0.66 : spec.id === 'scorpion' ? 0.48 : 0.54),
    spec.id === 'kodiak' ? -0.18 : spec.id === 'scorpion' ? -0.12 : 0.05
  );
  chassis.add(roofCap);

  // Center racing stripe accent along hood & roof
  const stripeGeo = new THREE.BoxGeometry(0.24, 0.025, spec.bodyLength * 0.74);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(0, baseY + 0.55, -0.05);
  stripe.visible = spec.id !== 'kodiak';
  chassis.add(stripe);

  // --- 3. Sculpted wide fender arches & side skirts ---
  const skirtGeo = new THREE.BoxGeometry(spec.bodyWidth + 0.06, 0.14, spec.wheelBase * 0.82);
  const skirt = new THREE.Mesh(skirtGeo, carbonMat);
  skirt.position.set(0, baseY + 0.09, 0);
  skirt.castShadow = true;
  chassis.add(skirt);

  const archGeo = new THREE.BoxGeometry(0.24, 0.34, spec.wheelRadius * 2.15);
  for (const sx of [-1, 1]) {
    for (const sz of [-spec.wheelBase * 0.5, spec.wheelBase * 0.5]) {
      const arch = new THREE.Mesh(archGeo, bodyPaintMat);
      arch.position.set(sx * (halfW - 0.06), baseY + 0.3, sz);
      arch.castShadow = true;
      chassis.add(arch);
    }
  }

  // --- 4. Front aero splitter, intake grille & headlights ---
  const splitterGeo = new THREE.BoxGeometry(spec.bodyWidth + 0.14, 0.06, 0.54);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, baseY + 0.05, -halfL - 0.08);
  splitter.castShadow = true;
  chassis.add(splitter);

  const grilleGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.56, 0.18, 0.12);
  const grille = new THREE.Mesh(grilleGeo, tireMat);
  grille.position.set(0, baseY + 0.18, -halfL - 0.02);
  chassis.add(grille);

  const hlGeo = new THREE.BoxGeometry(0.42, 0.09, 0.12);
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(sx * (halfW * 0.68), baseY + 0.36, -halfL + 0.08);
    hl.rotation.y = sx * -0.18;
    chassis.add(hl);
  }

  // Rally roof light bar for Kodiak RS
  if (spec.id === 'kodiak') {
    const barGeo = new THREE.BoxGeometry(1.1, 0.1, 0.18);
    const bar = new THREE.Mesh(barGeo, carbonMat);
    bar.position.set(0, cabinY + 0.74, -0.78);
    chassis.add(bar);

    const lampGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.12, 12);
    lampGeo.rotateX(Math.PI / 2);
    for (let i = -1.5; i <= 1.5; i += 1) {
      const lamp = new THREE.Mesh(lampGeo, headlightMat);
      lamp.position.set(i * 0.26, cabinY + 0.74, -0.84);
      chassis.add(lamp);
    }
  }

  // Prototype shark-fin aero spine for Scorpion Evo
  if (spec.id === 'scorpion') {
    const finGeo = new THREE.BoxGeometry(0.045, 0.34, 1.48);
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(0, cabinY + 0.3, 1.15);
    chassis.add(fin);
  }

  // --- 5. Side mirrors ---
  const mirrorGeo = new THREE.BoxGeometry(0.22, 0.1, 0.14);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(mirrorGeo, carbonMat);
    m.position.set(sx * (halfW * 0.88), cabinY + 0.14, -0.52);
    chassis.add(m);
  }

  // --- 6. Rear diffuser, full-width LED tail bar & exhausts ---
  const diffGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.9, 0.2, 0.28);
  const diff = new THREE.Mesh(diffGeo, carbonMat);
  diff.position.set(0, baseY + 0.12, halfL + 0.02);
  chassis.add(diff);

  const tailBarGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.82, 0.075, 0.09);
  const tailBar = new THREE.Mesh(tailBarGeo, brakeLightMat);
  tailBar.position.set(0, baseY + 0.44, halfL + 0.03);
  chassis.add(tailBar);

  // Quad/dual brushed steel exhaust pipes
  const exhaustGeo = new THREE.CylinderGeometry(0.068, 0.075, 0.26, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustOffsets = spec.id === 'scorpion' ? [-0.28, 0, 0.28] : [-0.46, -0.3, 0.3, 0.46];
  for (const ex of exhaustOffsets) {
    const pipe = new THREE.Mesh(exhaustGeo, exhaustMat);
    pipe.position.set(ex, baseY + 0.15, halfL + 0.1);
    chassis.add(pipe);
  }

  // --- 7. Customizable rear spoiler ---
  if (customization.spoiler === 'lip') {
    const lipGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.86, 0.09, 0.26);
    const lip = new THREE.Mesh(lipGeo, carbonMat);
    lip.position.set(0, spoilerY + 0.03, spoilerZ + 0.08);
    lip.rotation.x = 0.22;
    lip.castShadow = true;
    chassis.add(lip);
  } else if (customization.spoiler === 'gt_wing') {
    const wingY = spec.id === 'kodiak' ? spoilerY + 0.08 : spoilerY + 0.32;
    const wingGeo = new THREE.BoxGeometry(spec.bodyWidth * 1.06, 0.06, 0.38);
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(0, wingY, spoilerZ + 0.1);
    wing.rotation.x = 0.12;
    wing.castShadow = true;
    chassis.add(wing);

    const endPlateGeo = new THREE.BoxGeometry(0.04, 0.28, 0.44);
    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(endPlateGeo, accentMat);
      plate.position.set(sx * spec.bodyWidth * 0.53, wingY - 0.02, spoilerZ + 0.1);
      chassis.add(plate);

      const pylonGeo = new THREE.BoxGeometry(0.055, wingY - spoilerY + 0.08, 0.22);
      const pylon = new THREE.Mesh(pylonGeo, carbonMat);
      pylon.position.set(
        sx * 0.48,
        (wingY + spoilerY) * 0.5 - 0.02,
        spoilerZ + 0.04
      );
      chassis.add(pylon);
    }
  }

  // --- 8. Nitro flame cones (hidden until nitro engaged) ---
  const nitroFlames = new THREE.Group();
  nitroFlames.visible = false;
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(nitroOpt.outerHex),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(nitroOpt.coreHex),
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const outerConeGeo = new THREE.ConeGeometry(0.14, 1.45, 10);
  outerConeGeo.rotateX(Math.PI / 2);
  outerConeGeo.translate(0, 0, 0.72);
  const coreConeGeo = new THREE.ConeGeometry(0.075, 0.95, 10);
  coreConeGeo.rotateX(Math.PI / 2);
  coreConeGeo.translate(0, 0, 0.46);

  const flameXs = spec.id === 'scorpion' ? [-0.28, 0, 0.28] : [-0.38, 0.38];
  for (const fx of flameXs) {
    const outer = new THREE.Mesh(outerConeGeo, outerFlameMat);
    outer.position.set(fx, baseY + 0.15, halfL + 0.18);
    const core = new THREE.Mesh(coreConeGeo, coreFlameMat);
    core.position.set(fx, baseY + 0.15, halfL + 0.18);
    nitroFlames.add(outer, core);
  }
  chassis.add(nitroFlames);

  const nitroLight = new THREE.PointLight(new THREE.Color(nitroOpt.lightHex), 0, 12, 1.8);
  nitroLight.position.set(0, baseY + 0.35, halfL + 1.0);
  chassis.add(nitroLight);

  // --- 9. Four detailed spinning/steering wheels ---
  const wheelY = spec.wheelRadius;
  const frontZ = -spec.wheelBase * 0.5;
  const rearZ = spec.wheelBase * 0.5;
  const halfTrack = spec.trackWidth * 0.5;
  const tireW = 0.31;

  const fl = buildWheelGroup(spec.wheelRadius, tireW, tireMat, rimMat, rotorMat, caliperMat, customization.rimStyle);
  fl.wheelPivot.position.set(-halfTrack, wheelY, frontZ);
  const fr = buildWheelGroup(spec.wheelRadius, tireW, tireMat, rimMat, rotorMat, caliperMat, customization.rimStyle);
  fr.wheelPivot.position.set(halfTrack, wheelY, frontZ);
  const rl = buildWheelGroup(spec.wheelRadius, tireW * 1.12, tireMat, rimMat, rotorMat, caliperMat, customization.rimStyle);
  rl.wheelPivot.position.set(-halfTrack - 0.02, wheelY, rearZ);
  const rr = buildWheelGroup(spec.wheelRadius, tireW * 1.12, tireMat, rimMat, rotorMat, caliperMat, customization.rimStyle);
  rr.wheelPivot.position.set(halfTrack + 0.02, wheelY, rearZ);

  root.add(fl.wheelPivot, fr.wheelPivot, rl.wheelPivot, rr.wheelPivot);

  // --- 10. Grounded contact shadow plane ---
  const shadowGeo = new THREE.PlaneGeometry(spec.bodyWidth * 1.48, spec.bodyLength * 1.32);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    carbonTex.dispose();
    shadowTex.dispose();
  };

  return {
    root,
    chassis,
    wheelSteerPivots: [fl.wheelPivot, fr.wheelPivot],
    wheelSpinNodes: [fl.spinNode, fr.spinNode, rl.spinNode, rr.spinNode],
    brakeLightMats: [brakeLightMat],
    headlightMats: [headlightMat],
    nitroFlames,
    nitroLight,
    contactShadow,
    dispose,
  };
}

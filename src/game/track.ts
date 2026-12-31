import * as THREE from 'three';
import { TrackDefinition } from './types';
import {
  createCheckeredBannerTexture,
  createHazardStripeTexture,
  createRoadTextures,
  createSpeedPadTexture,
  createTerrainTexture,
  createWoodCrateTexture,
} from './textures';

export type PropKind =
  | 'crate'
  | 'cone'
  | 'barricade'
  | 'barrel'
  | 'nitro_can'
  | 'boulder'
  | 'boost_pad';

export interface TrackProp {
  id: number;
  kind: PropKind;
  s: number; // longitudinal distance along track (meters)
  lateral: number; // lateral offset from center (meters)
  radius: number; // collision radius
  position: THREE.Vector3;
  active: boolean;
  mesh?: THREE.Object3D;
  triggered?: boolean; // for boost pads
  spinPhase: number;
}

export interface TrackSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bankAngle: number;
  curvature: number;
}

export interface BuiltTrack {
  def: TrackDefinition;
  group: THREE.Group;
  totalLength: number;
  props: TrackProp[];
  speedPadMaterials: THREE.MeshBasicMaterial[];
  checkpointS: number[];
  sampleAt: (s: number, out?: TrackSample) => TrackSample;
  resetProps: () => void;
  updateDynamic: (time: number, dt: number) => void;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrack(
  def: TrackDefinition,
  maxAnisotropy: number,
  isHighQuality: boolean
): BuiltTrack {
  const group = new THREE.Group();
  const rand = mulberry32(def.seed * 73 + 11);

  // Build winding downhill centerline control points
  const segCount = 34;
  const controlPoints: THREE.Vector3[] = [];
  let x = 0;
  let y = def.elevationDropMeters;
  let z = 0;

  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    controlPoints.push(new THREE.Vector3(x, y, z));

    // Step forward down -Z with sweeping S-bends, hairpins & canyon straights
    const stepZ = def.lengthMeters / segCount;
    z -= stepZ;

    // Gentle straight launch & finish, dramatic turns in middle
    const env = Math.sin(Math.min(1, t * 1.04) * Math.PI);
    const freq1 = def.id === 'redrock' ? 2.6 : def.id === 'timberline' ? 3.2 : 2.1;
    const freq2 = def.id === 'redrock' ? 5.1 : def.id === 'timberline' ? 6.0 : 4.2;
    const amp = def.id === 'alpenglow' ? 28 : def.id === 'redrock' ? 34 : 38;

    x +=
      (Math.sin(t * Math.PI * freq1 + def.seed * 0.13) * amp +
        Math.sin(t * Math.PI * freq2 + def.seed * 0.27) * (amp * 0.42)) *
      env;

    // Consistent thrilling downhill slope with subtle fast drops & crests
    const baseDrop = def.elevationDropMeters / segCount;
    const wave = Math.sin(t * Math.PI * 5.0) * baseDrop * 0.34;
    y -= baseDrop + wave;
  }

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  // Pre-sample high-resolution frame table for ultra-fast O(1) runtime lookup
  const tableSamples = 420;
  const points: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const rights: THREE.Vector3[] = [];
  const ups: THREE.Vector3[] = [];
  const curvatures: number[] = [];
  const bankAngles: number[] = [];

  const worldUp = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= tableSamples; i++) {
    const u = i / tableSamples;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();
    points.push(pt);
    tangents.push(tan);
    rights.push(right);
    ups.push(up);
    curvatures.push(0);
    bankAngles.push(0);
  }

  // Smooth curvature & gentle banked corners
  for (let i = 1; i < tableSamples; i++) {
    const prev = tangents[i - 1];
    const next = tangents[i + 1];
    const dTan = new THREE.Vector3().subVectors(next, prev);
    const signed = dTan.dot(rights[i]);
    curvatures[i] = signed;
    bankAngles[i] = THREE.MathUtils.clamp(-signed * 1.15, -0.14, 0.14);
  }
  for (let pass = 0; pass < 3; pass++) {
    const copy = [...bankAngles];
    for (let i = 1; i < tableSamples; i++) {
      bankAngles[i] = (copy[i - 1] + copy[i] * 2 + copy[i + 1]) * 0.25;
    }
  }

  // Apply banking to right/up vectors
  for (let i = 0; i <= tableSamples; i++) {
    const q = new THREE.Quaternion().setFromAxisAngle(tangents[i], bankAngles[i]);
    rights[i].applyQuaternion(q).normalize();
    ups[i].applyQuaternion(q).normalize();
  }

  const sampleAt = (s: number, out?: TrackSample): TrackSample => {
    const clamped = THREE.MathUtils.clamp(s, 0, totalLength);
    const f = (clamped / totalLength) * tableSamples;
    const i0 = Math.min(tableSamples - 1, Math.floor(f));
    const i1 = i0 + 1;
    const a = f - i0;

    const target = out ?? {
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      bankAngle: 0,
      curvature: 0,
    };

    target.point.lerpVectors(points[i0], points[i1], a);
    target.tangent.lerpVectors(tangents[i0], tangents[i1], a).normalize();
    target.right.lerpVectors(rights[i0], rights[i1], a).normalize();
    target.up.lerpVectors(ups[i0], ups[i1], a).normalize();
    target.bankAngle = THREE.MathUtils.lerp(bankAngles[i0], bankAngles[i1], a);
    target.curvature = THREE.MathUtils.lerp(curvatures[i0], curvatures[i1], a);
    return target;
  };

  // --- Shared procedural textures & materials ---
  const roadTex = createRoadTextures(def, maxAnisotropy);
  const terrainTex = createTerrainTexture(def, maxAnisotropy);
  const crateTex = createWoodCrateTexture(maxAnisotropy);
  const hazardTex = createHazardStripeTexture('#f59e0b', '#17191d', maxAnisotropy);
  const speedPadTex = createSpeedPadTexture(maxAnisotropy);

  const halfRoad = def.roadWidth * 0.5;
  const roadSegs = isHighQuality ? 300 : 220;

  // --- 1. Main Asphalt Road Ribbon ---
  const rPositions: number[] = [];
  const rUvs: number[] = [];
  const rIndices: number[] = [];
  const tmpS = sampleAt(0);

  for (let i = 0; i <= roadSegs; i++) {
    const s = (i / roadSegs) * totalLength;
    sampleAt(s, tmpS);
    const vCoord = s / 14; // seamless asphalt repeat every 14m

    const leftPt = tmpS.point.clone().addScaledVector(tmpS.right, -halfRoad);
    const rightPt = tmpS.point.clone().addScaledVector(tmpS.right, halfRoad);

    rPositions.push(leftPt.x, leftPt.y, leftPt.z);
    rPositions.push(rightPt.x, rightPt.y, rightPt.z);
    rUvs.push(0, vCoord, 1, vCoord);

    if (i < roadSegs) {
      const idx = i * 2;
      rIndices.push(idx, idx + 1, idx + 2);
      rIndices.push(idx + 1, idx + 3, idx + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPositions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
  roadGeo.setIndex(rIndices);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.roughnessMap,
    bumpMap: roadTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.92,
    metalness: 0.05,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // --- 2. Natural Canyon / Mountain Terrain Skirt extending far beyond the road ---
  const tPositions: number[] = [];
  const tUvs: number[] = [];
  const tColors: number[] = [];
  const tIndices: number[] = [];

  const offsets = [-120, -64, -30, -14, -halfRoad - 1.4, -halfRoad - 0.15, halfRoad + 0.15, halfRoad + 1.4, 14, 30, 64, 120];
  const terrainCols = offsets.length;
  const colA = new THREE.Color(def.terrainA);
  const colB = new THREE.Color(def.cliffColor);
  const colShoulder = new THREE.Color(def.shoulderColor);
  const tmpCol = new THREE.Color();

  for (let i = 0; i <= roadSegs; i++) {
    const s = (i / roadSegs) * totalLength;
    sampleAt(s, tmpS);
    const vCoord = s / 28;
    const isCanyonSide = def.id === 'redrock';

    for (let j = 0; j < terrainCols; j++) {
      const lat = offsets[j];
      const absLat = Math.abs(lat);
      const pt = tmpS.point.clone().addScaledVector(tmpS.right, lat);

      let dy = -0.18;
      if (absLat <= halfRoad + 1.6) {
        dy = -0.12;
        tmpCol.copy(colShoulder);
      } else {
        const edgeDist = absLat - (halfRoad + 1.5);
        const sideSign = lat < 0 ? -1 : 1;
        // Organic ridges on left/right so track feels carved into a dramatic mountain pass!
        const ridgeNoise =
          Math.sin(s * 0.025 + sideSign * 1.4) * 5.5 +
          Math.cos(s * 0.061 + j * 0.9) * 3.1;

        if (isCanyonSide) {
          // Dramatic towering redrock mesa cliffs
          dy = Math.min(46, Math.pow(edgeDist, 1.15) * 0.72) + ridgeNoise;
        } else if (def.id === 'alpenglow') {
          // One side rises toward snowy alpine cliff, other drops slightly to scenic valley ridge
          dy =
            sideSign < 0
              ? edgeDist * 0.42 + ridgeNoise
              : Math.min(24, edgeDist * 0.14 - Math.max(0, edgeDist - 22) * 0.35 + ridgeNoise);
        } else {
          // Timberline forest ravine
          dy = edgeDist * 0.32 + ridgeNoise * 0.85;
        }
        tmpCol.lerpColors(colA, colB, Math.min(1, edgeDist / 48 + Math.sin(s * 0.04) * 0.2));
      }

      pt.y += dy;
      tPositions.push(pt.x, pt.y, pt.z);
      tUvs.push((lat + 120) / 36, vCoord);
      tColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }

    if (i < roadSegs) {
      for (let j = 0; j < terrainCols - 1; j++) {
        // Leave road gap transparent/lowered so it never Z-fights asphalt
        if (j === 5) continue;
        const a = i * terrainCols + j;
        const b = a + 1;
        const c = (i + 1) * terrainCols + j;
        const d = c + 1;
        tIndices.push(a, b, c);
        tIndices.push(b, d, c);
      }
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPositions, 3));
  terrainGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUvs, 2));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(tColors, 3));
  terrainGeo.setIndex(tIndices);
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex.map,
    bumpMap: terrainTex.bumpMap,
    bumpScale: 0.45,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- 3. Instanced Guardrail Posts & Continuous Side Barriers ---
  const railPostCount = Math.floor(totalLength / 8.5) * 2;
  const postGeo = new THREE.BoxGeometry(0.18, 0.95, 0.18);
  const postMat = new THREE.MeshStandardMaterial({
    color: def.hasNightLights ? '#64748b' : '#8b919a',
    metalness: 0.72,
    roughness: 0.42,
  });
  const postInst = new THREE.InstancedMesh(postGeo, postMat, railPostCount);
  postInst.castShadow = false;
  postInst.receiveShadow = true;

  const railReflectorGeo = new THREE.BoxGeometry(0.16, 0.16, 0.12);
  const railReflectorMat = new THREE.MeshStandardMaterial({
    color: def.hasNightLights ? '#ffbe4f' : '#e5e7eb',
    emissive: def.hasNightLights ? '#ff8f1f' : '#333333',
    emissiveIntensity: def.hasNightLights ? 2.4 : 0.2,
    roughness: 0.3,
  });
  const reflectorInst = new THREE.InstancedMesh(railReflectorGeo, railReflectorMat, railPostCount);

  const railBeamPositions: number[] = [];
  const railBeamIndices: number[] = [];
  const railSegs = Math.floor(totalLength / 8.5);
  const dummy = new THREE.Object3D();
  const railOffset = halfRoad + 0.65;

  let pIdx = 0;
  for (let i = 0; i <= railSegs; i++) {
    const s = Math.min(totalLength, i * 8.5);
    sampleAt(s, tmpS);

    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      const basePt = tmpS.point.clone().addScaledVector(tmpS.right, side * railOffset);

      if (i < railSegs) {
        dummy.position.set(basePt.x, basePt.y + 0.45, basePt.z);
        dummy.lookAt(basePt.x + tmpS.tangent.x, basePt.y + 0.45 + tmpS.tangent.y, basePt.z + tmpS.tangent.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(pIdx, dummy.matrix);

        dummy.position.set(basePt.x - tmpS.right.x * side * 0.12, basePt.y + 0.88, basePt.z - tmpS.right.z * side * 0.12);
        dummy.updateMatrix();
        reflectorInst.setMatrixAt(pIdx, dummy.matrix);
        pIdx++;
      }

      // Guardrail horizontal beam strip vertices
      const beamX = basePt.x - tmpS.right.x * side * 0.1;
      const beamY = basePt.y;
      const beamZ = basePt.z - tmpS.right.z * side * 0.1;
      railBeamPositions.push(beamX, beamY + 0.42, beamZ);
      railBeamPositions.push(beamX, beamY + 0.78, beamZ);
    }

    if (i < railSegs) {
      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const idx = (i * 2 + sideIdx) * 2;
        const nIdx = ((i + 1) * 2 + sideIdx) * 2;
        if (sideIdx === 0) {
          railBeamIndices.push(idx, nIdx, idx + 1, idx + 1, nIdx, nIdx + 1);
        } else {
          railBeamIndices.push(idx, idx + 1, nIdx, idx + 1, nIdx + 1, nIdx);
        }
      }
    }
  }
  postInst.count = pIdx;
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  reflectorInst.count = pIdx;
  reflectorInst.instanceMatrix.needsUpdate = true;
  reflectorInst.computeBoundingSphere();
  group.add(postInst, reflectorInst);

  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(railBeamPositions, 3));
  beamGeo.setIndex(railBeamIndices);
  beamGeo.computeVertexNormals();
  const beamMat = new THREE.MeshStandardMaterial({
    color: def.hasNightLights ? '#9aa5b5' : '#c6cbd2',
    metalness: 0.78,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.receiveShadow = true;
  group.add(beamMesh);

  // --- 4. Instanced Natural Environment (Trees / Rocks / Desert Pillars) ---
  const treeCount = isHighQuality ? 260 : 170;
  const rockCount = isHighQuality ? 130 : 80;

  if (def.id !== 'redrock') {
    // Layered Alpine / Timberline Pine Trees (trunk + 2 foliage cones instanced)
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6);
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3726', roughness: 0.92 });
    const pineLowerGeo = new THREE.ConeGeometry(2.6, 5.2, 7);
    pineLowerGeo.translate(0, 4.3, 0);
    const pineUpperGeo = new THREE.ConeGeometry(1.9, 4.6, 7);
    pineUpperGeo.translate(0, 7.1, 0);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0.02,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const lowers = new THREE.InstancedMesh(pineLowerGeo, foliageMat, treeCount);
    const uppers = new THREE.InstancedMesh(pineUpperGeo, foliageMat, treeCount);
    const fColA = new THREE.Color(def.foliageA);
    const fColB = new THREE.Color(def.foliageB);

    for (let i = 0; i < treeCount; i++) {
      const s = 20 + rand() * (totalLength - 40);
      sampleAt(s, tmpS);
      const side = rand() < 0.5 ? -1 : 1;
      const dist = halfRoad + 4.5 + rand() * 34;
      const pt = tmpS.point.clone().addScaledVector(tmpS.right, side * dist);
      // Approximate terrain height match
      const edgeDist = Math.max(0, dist - (halfRoad + 1.5));
      const ridgeNoise =
        Math.sin(s * 0.025 + side * 1.4) * 5.5 + Math.cos(s * 0.061) * 1.2;
      if (def.id === 'alpenglow') {
        pt.y += side < 0 ? edgeDist * 0.42 + ridgeNoise : Math.min(18, edgeDist * 0.14 + ridgeNoise);
      } else {
        pt.y += edgeDist * 0.32 + ridgeNoise * 0.85;
      }
      pt.y -= 0.8;

      const scale = 0.78 + rand() * 0.85;
      dummy.position.copy(pt);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale * (0.9 + rand() * 0.3), scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      lowers.setMatrixAt(i, dummy.matrix);
      uppers.setMatrixAt(i, dummy.matrix);

      tmpCol.lerpColors(fColA, fColB, rand());
      lowers.setColorAt(i, tmpCol);
      tmpCol.offsetHSL(0, 0, 0.04);
      uppers.setColorAt(i, tmpCol);
    }
    trunks.instanceMatrix.needsUpdate = true;
    lowers.instanceMatrix.needsUpdate = true;
    uppers.instanceMatrix.needsUpdate = true;
    if (lowers.instanceColor) lowers.instanceColor.needsUpdate = true;
    if (uppers.instanceColor) uppers.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    lowers.computeBoundingSphere();
    uppers.computeBoundingSphere();
    group.add(trunks, lowers, uppers);
  } else {
    // Redrock Sandstone Buttes & Desert Scrub
    const butteGeo = new THREE.CylinderGeometry(2.6, 5.4, 14, 7);
    butteGeo.translate(0, 7, 0);
    const butteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    const buttes = new THREE.InstancedMesh(butteGeo, butteMat, rockCount);
    const c1 = new THREE.Color('#9e4e2d');
    const c2 = new THREE.Color('#c27246');
    for (let i = 0; i < rockCount; i++) {
      const s = 15 + rand() * (totalLength - 30);
      sampleAt(s, tmpS);
      const side = rand() < 0.5 ? -1 : 1;
      const dist = halfRoad + 14 + rand() * 48;
      const pt = tmpS.point.clone().addScaledVector(tmpS.right, side * dist);
      pt.y += Math.min(28, dist * 0.28) - 2;
      const sc = 0.8 + rand() * 1.9;
      dummy.position.copy(pt);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc * (0.9 + rand() * 0.6), sc * (0.7 + rand() * 1.1), sc);
      dummy.updateMatrix();
      buttes.setMatrixAt(i, dummy.matrix);
      tmpCol.lerpColors(c1, c2, rand());
      buttes.setColorAt(i, tmpCol);
    }
    buttes.instanceMatrix.needsUpdate = true;
    if (buttes.instanceColor) buttes.instanceColor.needsUpdate = true;
    buttes.computeBoundingSphere();
    group.add(buttes);
  }

  // Roadside angular rock clusters for all tracks
  const rockGeo = new THREE.DodecahedronGeometry(1.3, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    flatShading: true,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const rColA = new THREE.Color(def.cliffColor);
  const rColB = new THREE.Color(def.shoulderColor);
  for (let i = 0; i < rockCount; i++) {
    const s = 10 + rand() * (totalLength - 20);
    sampleAt(s, tmpS);
    const side = rand() < 0.5 ? -1 : 1;
    const dist = halfRoad + 2.4 + rand() * 14;
    const pt = tmpS.point.clone().addScaledVector(tmpS.right, side * dist);
    pt.y += 0.35 + (dist - halfRoad) * 0.14;
    const sc = 0.55 + rand() * 1.45;
    dummy.position.copy(pt);
    dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
    dummy.scale.set(sc * 1.2, sc * 0.72, sc);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    tmpCol.lerpColors(rColA, rColB, rand());
    rocks.setColorAt(i, tmpCol);
  }
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  // --- 5. Dusk/Night Roadside Overhead Street Lamps ---
  if (def.hasNightLights) {
    const lampCount = Math.floor(totalLength / 48);
    const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.2, 6);
    lampPoleGeo.translate(0, 3.6, 0);
    const lampArmGeo = new THREE.BoxGeometry(2.2, 0.12, 0.16);
    const lampHeadGeo = new THREE.BoxGeometry(0.65, 0.14, 0.3);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.45 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ffd180' });
    const poles = new THREE.InstancedMesh(lampPoleGeo, poleMat, lampCount);
    const arms = new THREE.InstancedMesh(lampArmGeo, poleMat, lampCount);
    const heads = new THREE.InstancedMesh(lampHeadGeo, glowMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const s = 32 + i * 48;
      sampleAt(s, tmpS);
      const side = i % 2 === 0 ? -1 : 1;
      const pt = tmpS.point.clone().addScaledVector(tmpS.right, side * (halfRoad + 1.25));
      dummy.position.copy(pt);
      dummy.lookAt(pt.x + tmpS.tangent.x, pt.y, pt.z + tmpS.tangent.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        pt.x - tmpS.right.x * side * 1.0,
        pt.y + 7.1,
        pt.z - tmpS.right.z * side * 1.0
      );
      dummy.updateMatrix();
      arms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        pt.x - tmpS.right.x * side * 1.9,
        pt.y + 6.95,
        pt.z - tmpS.right.z * side * 1.9
      );
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    arms.computeBoundingSphere();
    heads.computeBoundingSphere();
    group.add(poles, arms, heads);
  }

  // --- 6. Start, Checkpoint & Finish Overhead Gantries ---
  const createGantry = (sPos: number, label: string, accentHex: string) => {
    const sample = sampleAt(sPos);
    const gantry = new THREE.Group();
    gantry.position.copy(sample.point);
    const lookTarget = sample.point.clone().add(sample.tangent);
    gantry.lookAt(lookTarget);

    const span = def.roadWidth + 2.4;
    const pillarGeo = new THREE.BoxGeometry(0.75, 7.6, 0.75);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#1e2430',
      metalness: 0.72,
      roughness: 0.35,
    });
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-span * 0.5, 3.8, 0);
    leftP.castShadow = true;
    const rightP = new THREE.Mesh(pillarGeo, pillarMat);
    rightP.position.set(span * 0.5, 3.8, 0);
    rightP.castShadow = true;

    const bannerTex = createCheckeredBannerTexture(label, accentHex, maxAnisotropy);
    const bannerGeo = new THREE.BoxGeometry(span + 0.6, 1.95, 0.45);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.42,
      metalness: 0.15,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 7.1, 0);
    banner.castShadow = true;

    // Grounded start/finish line stripe on asphalt
    const lineGeo = new THREE.PlaneGeometry(def.roadWidth - 0.8, 2.1);
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      roughness: 0.78,
    });
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    lineMesh.position.y = 0.04;

    gantry.add(leftP, rightP, banner, lineMesh);
    group.add(gantry);
  };

  const checkpointS = [totalLength * 0.34, totalLength * 0.68];
  createGantry(14, 'START', '#f59e0b');
  createGantry(checkpointS[0], 'SECTOR 1', '#06b6d4');
  createGantry(checkpointS[1], 'SECTOR 2', '#06b6d4');
  createGantry(totalLength - 42, 'FINISH', '#ef4444');

  // --- 7. Destructible Props, Nitro Pickups, Boost Pads & Boulder Hazards ---
  const props: TrackProp[] = [];
  const speedPadMaterials: THREE.MeshBasicMaterial[] = [];

  const crateGeo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
  const crateMat = new THREE.MeshStandardMaterial({
    map: crateTex,
    roughness: 0.82,
    metalness: 0.05,
  });

  const coneGeo = new THREE.ConeGeometry(0.32, 0.92, 10);
  const coneMat = new THREE.MeshStandardMaterial({
    color: '#ff5c1b',
    roughness: 0.45,
    metalness: 0.05,
  });
  const coneBaseGeo = new THREE.BoxGeometry(0.68, 0.09, 0.68);
  const coneStripeGeo = new THREE.CylinderGeometry(0.18, 0.23, 0.16, 10);
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.4 });

  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.12, 12);
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.42,
    metalness: 0.48,
  });

  const barricadeGeo = new THREE.BoxGeometry(3.4, 0.56, 0.24);
  const barricadeMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.55,
    metalness: 0.15,
  });
  const legGeo = new THREE.BoxGeometry(0.14, 1.05, 0.5);
  const legMat = new THREE.MeshStandardMaterial({ color: '#404550', metalness: 0.6, roughness: 0.5 });

  const nitroGeo = new THREE.OctahedronGeometry(0.62, 0);
  const nitroMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 1.85,
    roughness: 0.18,
    metalness: 0.65,
  });
  const nitroRingGeo = new THREE.TorusGeometry(0.88, 0.06, 8, 20);
  const nitroRingMat = new THREE.MeshBasicMaterial({
    color: '#67e8f9',
    transparent: true,
    opacity: 0.78,
  });

  const hazardBoulderGeo = new THREE.DodecahedronGeometry(1.55, 1);
  const hazardBoulderMat = new THREE.MeshStandardMaterial({
    color: def.cliffColor,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });

  let nextId = 1;
  const placeProp = (kind: PropKind, s: number, lateral: number) => {
    const sm = sampleAt(s);
    const pos = sm.point.clone().addScaledVector(sm.right, lateral);
    const obj = new THREE.Group();
    obj.position.copy(pos);
    obj.lookAt(pos.x + sm.tangent.x, pos.y + sm.tangent.y, pos.z + sm.tangent.z);

    let radius = 1.0;

    if (kind === 'crate') {
      const m = new THREE.Mesh(crateGeo, crateMat);
      m.position.y = 0.59;
      m.castShadow = true;
      m.receiveShadow = true;
      obj.add(m);
      radius = 1.1;
    } else if (kind === 'cone') {
      const base = new THREE.Mesh(coneBaseGeo, whiteMat);
      base.position.y = 0.045;
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.y = 0.5;
      cone.castShadow = true;
      const stripe = new THREE.Mesh(coneStripeGeo, whiteMat);
      stripe.position.y = 0.54;
      obj.add(base, cone, stripe);
      radius = 0.85;
    } else if (kind === 'barrel') {
      const m = new THREE.Mesh(barrelGeo, barrelMat);
      m.position.y = 0.56;
      m.castShadow = true;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.435, 0.435, 0.22, 12),
        whiteMat
      );
      band.position.y = 0.56;
      obj.add(m, band);
      radius = 0.95;
    } else if (kind === 'barricade') {
      const board = new THREE.Mesh(barricadeGeo, barricadeMat);
      board.position.y = 0.88;
      board.castShadow = true;
      const legL = new THREE.Mesh(legGeo, legMat);
      legL.position.set(-1.25, 0.52, 0);
      const legR = new THREE.Mesh(legGeo, legMat);
      legR.position.set(1.25, 0.52, 0);
      obj.add(board, legL, legR);
      radius = 1.95;
    } else if (kind === 'nitro_can') {
      const core = new THREE.Mesh(nitroGeo, nitroMat);
      core.position.y = 1.15;
      core.name = 'spin_core';
      const ring = new THREE.Mesh(nitroRingGeo, nitroRingMat);
      ring.position.y = 1.15;
      ring.rotation.x = Math.PI / 2;
      ring.name = 'spin_ring';
      obj.add(core, ring);
      radius = 1.65;
    } else if (kind === 'boulder') {
      const rock = new THREE.Mesh(hazardBoulderGeo, hazardBoulderMat);
      rock.position.y = 1.05;
      rock.scale.set(1.25, 0.92, 1.05);
      rock.rotation.set(rand() * 2, rand() * 3, rand() * 1);
      rock.castShadow = true;
      rock.receiveShadow = true;
      // Bright warning cone in front of boulder facing oncoming drivers
      const warn = new THREE.Mesh(coneGeo, coneMat);
      warn.position.set(0, 0.45, -2.1);
      obj.add(rock, warn);
      radius = 1.75;
    } else if (kind === 'boost_pad') {
      const pGeo = new THREE.PlaneGeometry(3.6, 12);
      pGeo.rotateX(-Math.PI / 2);
      const pMat = new THREE.MeshBasicMaterial({
        map: speedPadTex.clone(),
        transparent: true,
        opacity: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      if (pMat.map) {
        pMat.map.needsUpdate = true;
      }
      speedPadMaterials.push(pMat);
      const pad = new THREE.Mesh(pGeo, pMat);
      pad.position.y = 0.05;
      obj.add(pad);
      radius = 2.6;
    }

    group.add(obj);
    props.push({
      id: nextId++,
      kind,
      s,
      lateral,
      radius,
      position: pos,
      active: true,
      mesh: obj,
      triggered: false,
      spinPhase: rand() * Math.PI * 2,
    });
  };

  // Populate track with fun smash clusters, speed pads, nitro canisters, and telegraphed hazards
  const finishSafeS = totalLength - 110;
  let cursorS = 68;
  while (cursorS < finishSafeS) {
    const progress = cursorS / totalLength;
    const laneLimit = halfRoad - 2.3;
    const roll = rand();

    if (roll < 0.24) {
      // Smashable wood crate stack (risk/reward bonus!)
      const centerLat = (rand() - 0.5) * laneLimit * 1.4;
      placeProp('crate', cursorS, centerLat);
      placeProp('crate', cursorS + 1.5, centerLat + 1.25);
      if (rand() < 0.7) {
        placeProp('crate', cursorS + 1.5, centerLat - 1.25);
      }
      cursorS += 42 + rand() * 24;
    } else if (roll < 0.42) {
      // Destructible hazard barricade across half lane
      const side = rand() < 0.5 ? -1 : 1;
      placeProp('barricade', cursorS, side * (halfRoad * 0.42));
      placeProp('cone', cursorS - 4.2, side * (halfRoad * 0.42));
      cursorS += 48 + rand() * 26;
    } else if (roll < 0.58) {
      // Apex cone & barrel slalom line
      const side = rand() < 0.5 ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        placeProp(k === 1 ? 'barrel' : 'cone', cursorS + k * 4.5, side * (halfRoad * 0.58));
      }
      cursorS += 46 + rand() * 22;
    } else if (roll < 0.73) {
      // Nitro refill canister on daring lane
      const lat = (rand() - 0.5) * laneLimit * 1.55;
      placeProp('nitro_can', cursorS, lat);
      cursorS += 52 + rand() * 24;
    } else if (roll < 0.85) {
      // Luminous Speed Boost Pad!
      const lat = (rand() - 0.5) * laneLimit * 0.9;
      placeProp('boost_pad', cursorS, lat);
      cursorS += 64 + rand() * 26;
    } else {
      // Telegraphed rockfall boulder hazard (ramps slightly with progress)
      const side = rand() < 0.5 ? -1 : 1;
      const lat = side * (halfRoad * (0.28 + rand() * 0.34));
      placeProp('boulder', cursorS, lat);
      // Offer a tempting nitro canister on the opposite safe line
      if (progress > 0.15) {
        placeProp('nitro_can', cursorS + 4, -side * (halfRoad * 0.44));
      }
      cursorS += (58 - progress * 12) + rand() * 22;
    }
  }

  // Guarantee an exhilarating opening boost & crate smash within first few seconds!
  placeProp('boost_pad', 42, 0);
  placeProp('crate', 110, -2.8);
  placeProp('crate', 112, -1.6);
  placeProp('nitro_can', 148, 3.2);

  const resetProps = () => {
    for (const p of props) {
      p.active = true;
      p.triggered = false;
      if (p.mesh) p.mesh.visible = true;
    }
  };

  const updateDynamic = (time: number, dt: number) => {
    // Scroll boost pad chevron textures forward
    for (const mat of speedPadMaterials) {
      if (mat.map) {
        mat.map.offset.y -= dt * 2.2;
      }
    }
    // Gently bob & rotate glowing nitro canisters
    for (const p of props) {
      if (p.kind === 'nitro_can' && p.active && p.mesh) {
        const core = p.mesh.getObjectByName('spin_core');
        const ring = p.mesh.getObjectByName('spin_ring');
        if (core) {
          core.rotation.y = time * 2.4 + p.spinPhase;
          core.position.y = 1.15 + Math.sin(time * 3.5 + p.spinPhase) * 0.18;
        }
        if (ring) {
          ring.rotation.z = time * 2.0 + p.spinPhase;
          ring.rotation.x = Math.PI / 2 + Math.sin(time * 1.8 + p.spinPhase) * 0.35;
          ring.position.y = 1.15 + Math.sin(time * 3.5 + p.spinPhase) * 0.18;
        }
      }
    }
  };

  const dispose = () => {
    roadTex.map.dispose();
    roadTex.roughnessMap.dispose();
    roadTex.bumpMap.dispose();
    terrainTex.map.dispose();
    terrainTex.bumpMap.dispose();
    crateTex.dispose();
    hazardTex.dispose();
    speedPadTex.dispose();
    for (const mat of speedPadMaterials) {
      mat.map?.dispose();
      mat.dispose();
    }
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  };

  return {
    def,
    group,
    totalLength,
    props,
    speedPadMaterials,
    checkpointS,
    sampleAt,
    resetProps,
    updateDynamic,
    dispose,
  };
}

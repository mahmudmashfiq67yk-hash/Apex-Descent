import * as THREE from 'three';
import { TrackDefinition } from './types';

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

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createRoadTextures(
  track: TrackDefinition,
  maxAnisotropy: number
): RoadTextureSet {
  const w = 512;
  const h = 512;
  const rand = mulberry32(track.seed * 17);

  // Albedo canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  // Roughness canvas (linear grayscale: darker = shinier)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  // Bump canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base asphalt fill
  cCtx.fillStyle = track.asphaltTint;
  cCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#cfcfcf'; // matte-ish asphalt (~0.81 roughness)
  rCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Aggregate mineral grain noise
  for (let i = 0; i < 16000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const sz = rand() < 0.8 ? 1.5 : 2.8;
    const v = rand();
    const shade = v > 0.5 ? 255 : 0;
    const alpha = 0.04 + rand() * 0.08;
    cCtx.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
    cCtx.fillRect(x, y, sz, sz);

    const bVal = Math.floor(96 + v * 72);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(x, y, sz, sz);

    const rVal = Math.floor(175 + rand() * 65);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(x, y, sz, sz);
  }

  // Subtle racing line rubber wear streaks (slightly darker + smoother)
  const drawTireTrack = (cx: number, width: number, strength: number) => {
    const grad = cCtx.createLinearGradient(cx - width, 0, cx + width, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, `rgba(10,12,15,${strength})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(cx - width, 0, width * 2, h);

    const rGrad = rCtx.createLinearGradient(cx - width, 0, cx + width, 0);
    rGrad.addColorStop(0, 'rgba(130,130,130,0)');
    rGrad.addColorStop(0.5, 'rgba(115,115,115,0.55)');
    rGrad.addColorStop(1, 'rgba(130,130,130,0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(cx - width, 0, width * 2, h);
  };
  drawTireTrack(w * 0.34, 34, 0.14);
  drawTireTrack(w * 0.66, 34, 0.14);
  drawTireTrack(w * 0.5, 42, 0.08);

  // Subtle tar crack / expansion seam for realism
  cCtx.strokeStyle = 'rgba(15,16,18,0.35)';
  cCtx.lineWidth = 1.5;
  cCtx.beginPath();
  let crackX = w * 0.25;
  cCtx.moveTo(crackX, 0);
  for (let y = 0; y <= h; y += 32) {
    crackX += (rand() - 0.5) * 18;
    cCtx.lineTo(crackX, y);
  }
  cCtx.stroke();

  // Edge rumble curbs (left & right strips: 0..28 and w-28..w)
  const curbW = 28;
  const stripeCount = 4;
  const stripeH = h / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const col = i % 2 === 0 ? track.curbA : track.curbB;
    cCtx.fillStyle = col;
    cCtx.fillRect(0, i * stripeH, curbW, stripeH);
    cCtx.fillRect(w - curbW, i * stripeH, curbW, stripeH);

    // Slight painted gloss on curbs
    rCtx.fillStyle = '#a8a8a8';
    rCtx.fillRect(0, i * stripeH, curbW, stripeH);
    rCtx.fillRect(w - curbW, i * stripeH, curbW, stripeH);

    // Raised curb profile in bump map
    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, i * stripeH + 2, curbW - 2, stripeH - 4);
    bCtx.fillRect(w - curbW + 2, i * stripeH + 2, curbW - 2, stripeH - 4);
  }

  // Crisp solid inner edge lines
  cCtx.fillStyle = 'rgba(244,242,235,0.88)';
  cCtx.fillRect(curbW + 8, 0, 10, h);
  cCtx.fillRect(w - curbW - 18, 0, 10, h);

  // Subtle dashed center lane divider
  cCtx.fillStyle =
    track.id === 'alpenglow'
      ? 'rgba(248,200,82,0.82)'
      : 'rgba(244,244,240,0.78)';
  const dashH = 140;
  for (let y = 30; y < h; y += 256) {
    cCtx.fillRect(w * 0.5 - 5, y, 10, dashH);
  }

  // Subtle weathered speckles over lane paint
  for (let i = 0; i < 650; i++) {
    const y = rand() * h;
    cCtx.fillStyle = `rgba(45,45,48,${rand() * 0.35})`;
    cCtx.fillRect(curbW + 8 + rand() * 10, y, 2, 2);
    cCtx.fillRect(w - curbW - 18 + rand() * 10, y, 2, 2);
    cCtx.fillRect(w * 0.5 - 5 + rand() * 10, y, 2, 2);
  }

  // Subtle dusk reflector dots along center
  if (track.hasNightLights) {
    cCtx.fillStyle = '#fbbf24';
    cCtx.fillRect(w * 0.5 - 3, 22, 6, 8);
    cCtx.fillRect(w * 0.5 - 3, 278, 6, 8);
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(colorCanvas, true),
    roughnessMap: configure(roughCanvas, false),
    bumpMap: configure(bumpCanvas, false),
  };
}

export function createTerrainTexture(
  track: TrackDefinition,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const rand = mulberry32(track.seed * 31 + 7);
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  cCtx.fillStyle = track.terrainA;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const colB = new THREE.Color(track.terrainB);
  const colC = new THREE.Color(track.cliffColor);

  // Soft strata & organic patches
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 34;
    const pick = rand() < 0.72 ? colB : colC;
    cCtx.fillStyle = `rgba(${Math.round(pick.r * 255)},${Math.round(
      pick.g * 255
    )},${Math.round(pick.b * 255)},${0.1 + rand() * 0.22})`;
    cCtx.beginPath();
    cCtx.ellipse(x, y, r, r * (0.45 + rand() * 0.45), rand() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    const bv = Math.floor(85 + rand() * 110);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const shade = rand() > 0.5 ? 255 : 0;
    cCtx.fillStyle = `rgba(${shade},${shade},${shade},0.06)`;
    cCtx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createWoodCrateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(999);

  // Warm timber base
  ctx.fillStyle = '#a46e3b';
  ctx.fillRect(0, 0, size, size);

  // Horizontal planks
  const planks = 4;
  const pH = size / planks;
  for (let i = 0; i < planks; i++) {
    const tint = (rand() - 0.5) * 18;
    ctx.fillStyle = `rgb(${164 + tint},${110 + tint * 0.7},${59 + tint * 0.5})`;
    ctx.fillRect(0, i * pH, size, pH - 2);
    // Grain streaks
    ctx.fillStyle = 'rgba(62,36,14,0.14)';
    for (let g = 0; g < 14; g++) {
      ctx.fillRect(0, i * pH + rand() * (pH - 4), size, 1 + rand() * 2);
    }
    ctx.fillStyle = '#4e2e14';
    ctx.fillRect(0, (i + 1) * pH - 2, size, 2);
  }

  // Diagonal bracing & outer frame
  ctx.strokeStyle = '#734721';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);

  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(size - 22, size - 22);
  ctx.stroke();

  // Iron nails at corners
  ctx.fillStyle = '#2d3138';
  for (const [nx, ny] of [
    [16, 16],
    [size - 16, 16],
    [16, size - 16],
    [size - 16, size - 16],
  ]) {
    ctx.beginPath();
    ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHazardStripeTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, size, 64);
  ctx.fillStyle = colorA;
  for (let x = -64; x < size + 64; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCheckeredBannerTexture(
  label: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e131b';
  ctx.fillRect(0, 0, w, h);

  // Top & bottom checkered border strips
  const cell = 16;
  for (let x = 0; x < w; x += cell) {
    const even = Math.floor(x / cell) % 2 === 0;
    ctx.fillStyle = even ? '#f8fafc' : '#111827';
    ctx.fillRect(x, 0, cell, cell);
    ctx.fillStyle = even ? '#111827' : '#f8fafc';
    ctx.fillRect(x, h - cell, cell, cell);
  }

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, cell, w, 6);
  ctx.fillRect(0, h - cell - 6, w, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 52px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCarbonFiberTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#181b20';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#242933' : '#12151a';
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = alt ? '#1b1f27' : '#2b313c';
      ctx.fillRect(x, y + 4, 7, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSpeedPadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1a26';
  ctx.fillRect(0, 0, w, h);

  // Luminous forward chevrons
  for (let y = 0; y < h; y += 64) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 54);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.55, '#06b6d4');
    grad.addColorStop(1, '#083344');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(12, y + 50);
    ctx.lineTo(w / 2, y + 8);
    ctx.lineTo(w - 12, y + 50);
    ctx.lineTo(w - 28, y + 58);
    ctx.lineTo(w / 2, y + 26);
    ctx.lineTo(28, y + 58);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.14,
    size / 2,
    size / 2,
    size * 0.49
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.58, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createSkyDomeMaterial(track: TrackDefinition): THREE.ShaderMaterial {
  const sunDir = new THREE.Vector3(...track.sunDirection).normalize();
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(track.skyTop) },
      midColor: { value: new THREE.Color(track.skyMid) },
      horizonColor: { value: new THREE.Color(track.skyHorizon) },
      sunColor: { value: new THREE.Color(track.sunColor) },
      sunDir: { value: sunDir },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 14.0) * 0.32;
        col += sunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

import * as THREE from 'three';

interface ParticleItem {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  gravity: number;
  kind: 'shard' | 'smoke' | 'spark' | 'nitro';
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class ParticlePool {
  public readonly group = new THREE.Group();
  private shards: THREE.InstancedMesh;
  private smokes: THREE.InstancedMesh;
  private sparks: THREE.InstancedMesh;
  private shardItems: ParticleItem[] = [];
  private smokeItems: ParticleItem[] = [];
  private sparkItems: ParticleItem[] = [];
  private shardCursor = 0;
  private smokeCursor = 0;
  private sparkCursor = 0;

  constructor(maxShards = 120, maxSmokes = 110, maxSparks = 90) {
    const makeItem = (kind: ParticleItem['kind']): ParticleItem => ({
      active: false,
      life: 0,
      maxLife: 1,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      scale: 1,
      gravity: 18,
      kind,
    });

    // Tumbling 3D wood planks / crate / barrel shards
    const shardGeo = new THREE.BoxGeometry(0.42, 0.14, 0.68);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      metalness: 0.12,
    });
    this.shards = new THREE.InstancedMesh(shardGeo, shardMat, maxShards);
    this.shards.frustumCulled = false;
    this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < maxShards; i++) {
      this.shardItems.push(makeItem('shard'));
      _dummy.position.set(0, -5000, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.shards.setMatrixAt(i, _dummy.matrix);
      this.shards.setColorAt(i, _color.setHex(0xffffff));
    }

    // Tire drift smoke & dust puffs
    const smokeGeo = new THREE.DodecahedronGeometry(0.46, 0);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.smokes = new THREE.InstancedMesh(smokeGeo, smokeMat, maxSmokes);
    this.smokes.frustumCulled = false;
    this.smokes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < maxSmokes; i++) {
      this.smokeItems.push(makeItem('smoke'));
      _dummy.position.set(0, -5000, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.smokes.setMatrixAt(i, _dummy.matrix);
      this.smokes.setColorAt(i, _color.setHex(0xe5e7eb));
    }

    // Sparks / Nitro energy streaks
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.56);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, maxSparks);
    this.sparks.frustumCulled = false;
    this.sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < maxSparks; i++) {
      this.sparkItems.push(makeItem('spark'));
      _dummy.position.set(0, -5000, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.sparks.setMatrixAt(i, _dummy.matrix);
      this.sparks.setColorAt(i, _color.setHex(0xffb703));
    }

    this.group.add(this.shards, this.smokes, this.sparks);
  }

  public spawnSmashBurst(
    origin: THREE.Vector3,
    carVel: THREE.Vector3,
    hexColor: number,
    count = 14
  ): void {
    _color.setHex(hexColor);
    for (let i = 0; i < count; i++) {
      const idx = this.shardCursor;
      this.shardCursor = (this.shardCursor + 1) % this.shardItems.length;
      const p = this.shardItems[idx];
      p.active = true;
      p.life = 0;
      p.maxLife = 0.75 + Math.random() * 0.55;
      p.pos.copy(origin);
      p.pos.x += (Math.random() - 0.5) * 1.1;
      p.pos.y += 0.4 + Math.random() * 0.8;
      p.pos.z += (Math.random() - 0.5) * 1.1;
      p.vel.set(
        carVel.x * 0.55 + (Math.random() - 0.5) * 18,
        4.5 + Math.random() * 11,
        carVel.z * 0.55 + (Math.random() - 0.5) * 18
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16
      );
      p.scale = 0.65 + Math.random() * 0.85;
      p.gravity = 24;
      this.shards.setColorAt(idx, _color);
    }
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }

  public spawnSparks(
    origin: THREE.Vector3,
    baseVel: THREE.Vector3,
    hexColor: number,
    count = 8
  ): void {
    _color.setHex(hexColor);
    for (let i = 0; i < count; i++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkItems.length;
      const p = this.sparkItems[idx];
      p.active = true;
      p.life = 0;
      p.maxLife = 0.22 + Math.random() * 0.22;
      p.pos.copy(origin);
      p.vel.set(
        baseVel.x * 0.35 + (Math.random() - 0.5) * 14,
        2.5 + Math.random() * 8,
        baseVel.z * 0.35 + (Math.random() - 0.5) * 14
      );
      p.rot.set(Math.random() * 3, Math.random() * 3, 0);
      p.rotVel.set(6, 4, 8);
      p.scale = 0.75 + Math.random() * 0.75;
      p.gravity = 16;
      this.sparks.setColorAt(idx, _color);
    }
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
  }

  public spawnSmoke(origin: THREE.Vector3, hexColor: number, scale = 1.0): void {
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeItems.length;
    const p = this.smokeItems[idx];
    p.active = true;
    p.life = 0;
    p.maxLife = 0.45 + Math.random() * 0.28;
    p.pos.copy(origin);
    p.pos.y += 0.2;
    p.vel.set(
      (Math.random() - 0.5) * 2.4,
      1.2 + Math.random() * 1.4,
      (Math.random() - 0.5) * 2.4
    );
    p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    p.rotVel.set(1.2, 1.8, 0.9);
    p.scale = scale;
    p.gravity = -1.5;
    _color.setHex(hexColor);
    this.smokes.setColorAt(idx, _color);
    if (this.smokes.instanceColor) this.smokes.instanceColor.needsUpdate = true;
  }

  public clear(): void {
    const hide = (items: ParticleItem[], inst: THREE.InstancedMesh) => {
      for (let i = 0; i < items.length; i++) {
        items[i].active = false;
        _dummy.position.set(0, -5000, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    hide(this.shardItems, this.shards);
    hide(this.smokeItems, this.smokes);
    hide(this.sparkItems, this.sparks);
  }

  public update(dt: number): void {
    let shardsDirty = false;
    for (let i = 0; i < this.shardItems.length; i++) {
      const p = this.shardItems[i];
      if (!p.active) continue;
      shardsDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -5000, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.rot.x += p.rotVel.x * dt;
        p.rot.y += p.rotVel.y * dt;
        p.rot.z += p.rotVel.z * dt;
        const fade = 1 - p.life / p.maxLife;
        _dummy.position.copy(p.pos);
        _dummy.rotation.copy(p.rot);
        _dummy.scale.setScalar(p.scale * Math.min(1, fade * 1.4));
      }
      _dummy.updateMatrix();
      this.shards.setMatrixAt(i, _dummy.matrix);
    }
    if (shardsDirty) this.shards.instanceMatrix.needsUpdate = true;

    let smokesDirty = false;
    for (let i = 0; i < this.smokeItems.length; i++) {
      const p = this.smokeItems[i];
      if (!p.active) continue;
      smokesDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -5000, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.rot.y += p.rotVel.y * dt;
        const t = p.life / p.maxLife;
        const s = p.scale * (0.6 + t * 1.9) * (1 - t * 0.65);
        _dummy.position.copy(p.pos);
        _dummy.rotation.copy(p.rot);
        _dummy.scale.setScalar(Math.max(0.01, s));
      }
      _dummy.updateMatrix();
      this.smokes.setMatrixAt(i, _dummy.matrix);
    }
    if (smokesDirty) this.smokes.instanceMatrix.needsUpdate = true;

    let sparksDirty = false;
    for (let i = 0; i < this.sparkItems.length; i++) {
      const p = this.sparkItems[i];
      if (!p.active) continue;
      sparksDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -5000, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        const fade = 1 - p.life / p.maxLife;
        _dummy.position.copy(p.pos);
        _dummy.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);
        _dummy.scale.set(p.scale * fade, p.scale * fade, p.scale * (1.2 + fade));
      }
      _dummy.updateMatrix();
      this.sparks.setMatrixAt(i, _dummy.matrix);
    }
    if (sparksDirty) this.sparks.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.shards.geometry.dispose();
    (this.shards.material as THREE.Material).dispose();
    this.smokes.geometry.dispose();
    (this.smokes.material as THREE.Material).dispose();
    this.sparks.geometry.dispose();
    (this.sparks.material as THREE.Material).dispose();
  }
}

// Thin Three.js rendering of ghosts, thrown orbs and flying pumpkins.
// Each kind is one InstancedMesh sized to its pool, so there are three draw calls and nothing is allocated per frame.
import {
  BufferAttribute,
  ConeGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  type BufferGeometry,
  type Scene,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HazardSystem } from './hazards';

function paint(g: BufferGeometry, r: number, gr: number, b: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gr;
    c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

function ghostGeometry(): BufferGeometry {
  const body = new SphereGeometry(1.5, 8, 6);
  body.translate(0, 1.5, 0);
  const tail = new ConeGeometry(1.5, 2.2, 8);
  tail.rotateX(Math.PI);
  tail.translate(0, 0.2, 0);
  const eyeL = new SphereGeometry(0.28, 5, 4);
  eyeL.translate(-0.55, 1.8, 1.25);
  const eyeR = new SphereGeometry(0.28, 5, 4);
  eyeR.translate(0.55, 1.8, 1.25);
  const mouth = new SphereGeometry(0.3, 5, 4);
  mouth.scale(1, 1.4, 0.6);
  mouth.translate(0, 1.0, 1.4);
  const parts = [paint(body, 0.9, 0.95, 1), paint(tail, 0.75, 0.82, 1), paint(eyeL, 0.05, 0.03, 0.12), paint(eyeR, 0.05, 0.03, 0.12), paint(mouth, 0.05, 0.03, 0.12)];
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  for (const p of parts) p.dispose();
  return merged;
}

export class HazardView {
  private readonly ghosts: InstancedMesh;
  private readonly orbs: InstancedMesh;
  private readonly pumpkins: InstancedMesh;
  private readonly dummy = new Object3D();

  constructor(private readonly sys: HazardSystem, private readonly scene: Scene) {
    this.ghosts = new InstancedMesh(ghostGeometry(), new MeshBasicMaterial({ vertexColors: true }), sys.ghosts.length);
    this.orbs = new InstancedMesh(new IcosahedronGeometry(1.1, 0), new MeshBasicMaterial({ color: 0xb06bff }), sys.projectiles.length);
    const pg = new SphereGeometry(1.7, 8, 6);
    pg.scale(1, 0.8, 1);
    pg.translate(0, 1.4, 0);
    this.pumpkins = new InstancedMesh(pg, new MeshBasicMaterial({ color: 0xff7a12 }), sys.pumpkins.length);
    for (const m of [this.ghosts, this.orbs, this.pumpkins]) {
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
    }
  }

  update(time: number): void {
    const d = this.dummy;
    let n = 0;
    for (let i = 0; i < this.sys.ghosts.length; i++) {
      const g = this.sys.ghosts[i];
      if (!g.active) continue;
      d.position.set(g.x, g.y - 1.5, g.z);
      // Face along the orbit direction and sway a little.
      d.rotation.set(0, -g.angle, Math.sin(time * 3 + i) * 0.12);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.ghosts.setMatrixAt(n++, d.matrix);
    }
    this.ghosts.count = n;
    this.ghosts.instanceMatrix.needsUpdate = true;

    n = 0;
    for (let i = 0; i < this.sys.projectiles.length; i++) {
      const p = this.sys.projectiles[i];
      if (!p.active) continue;
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(time * 7, time * 9, 0);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.orbs.setMatrixAt(n++, d.matrix);
    }
    this.orbs.count = n;
    this.orbs.instanceMatrix.needsUpdate = true;

    n = 0;
    for (let i = 0; i < this.sys.pumpkins.length; i++) {
      const p = this.sys.pumpkins[i];
      if (!p.active) continue;
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(0, time * 3 + i, p.landed ? 0 : time * 6);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.pumpkins.setMatrixAt(n++, d.matrix);
    }
    this.pumpkins.count = n;
    this.pumpkins.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.ghosts, this.orbs, this.pumpkins]) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as MeshBasicMaterial).dispose();
      m.dispose();
    }
  }
}

// Particles: one Points object with preallocated buffers (drift sparks, smoke, hit bursts).
import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';

const MAX = 320;
const HIDDEN_Y = -1000;

export const SPARK_COLORS: readonly [number, number, number][] = [
  [0.3, 0.6, 1],
  [1, 0.6, 0.15],
  [0.75, 0.3, 1],
];

export class Fx {
  readonly points: Points;
  private readonly pos = new Float32Array(MAX * 3);
  private readonly col = new Float32Array(MAX * 3);
  private readonly vel = new Float32Array(MAX * 3);
  private readonly life = new Float32Array(MAX);
  private readonly maxLife = new Float32Array(MAX);
  private readonly base = new Float32Array(MAX * 3);
  private readonly grav = new Float32Array(MAX);
  private next = 0;
  private fr = 1;
  private fg = 1;
  private fb = 1;
  private readonly posAttr: BufferAttribute;
  private readonly colAttr: BufferAttribute;

  constructor() {
    const g = new BufferGeometry();
    this.posAttr = new BufferAttribute(this.pos, 3);
    this.colAttr = new BufferAttribute(this.col, 3);
    g.setAttribute('position', this.posAttr);
    g.setAttribute('color', this.colAttr);
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = HIDDEN_Y;
    const m = new PointsMaterial({ size: 0.8, vertexColors: true, sizeAttenuation: true, depthWrite: false, transparent: true });
    this.points = new Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  /** Colour particles fade toward (usually the fog colour). */
  setFade(hex: number): void {
    this.fr = ((hex >> 16) & 255) / 255;
    this.fg = ((hex >> 8) & 255) / 255;
    this.fb = (hex & 255) / 255;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number, gravity: number): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    const j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.base[j] = r; this.base[j + 1] = g; this.base[j + 2] = b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = gravity;
  }

  /** Drift spark at a rear wheel. level 1..3 picks blue, orange, purple. */
  spark(x: number, y: number, z: number, level: number): void {
    const c = SPARK_COLORS[Math.max(0, Math.min(2, level - 1))];
    this.emit(x, y, z, (Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.35 + Math.random() * 0.2, c[0], c[1], c[2], 14);
  }

  smoke(x: number, y: number, z: number): void {
    this.emit(x, y, z, (Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 0.3, 0.85, 0.85, 0.85, 0);
  }

  /** Ring of particles for hits and mini-turbo release. */
  burst(x: number, y: number, z: number, r: number, g: number, b: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 4 + Math.random() * 5;
      this.emit(x, y, z, Math.sin(a) * sp, 3 + Math.random() * 4, Math.cos(a) * sp, 0.5 + Math.random() * 0.3, r, g, b, 12);
    }
  }

  update(dt: number): void {
    for (let i = 0; i < MAX; i++) {
      const j = i * 3;
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = HIDDEN_Y;
        continue;
      }
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < 0.05) {
        this.pos[j + 1] = 0.05;
        this.vel[j + 1] = 0;
      }
      const f = 1 - this.life[i] / this.maxLife[i];
      this.col[j] = this.base[j] + (this.fr - this.base[j]) * f * f;
      this.col[j + 1] = this.base[j + 1] + (this.fg - this.base[j + 1]) * f * f;
      this.col[j + 2] = this.base[j + 2] + (this.fb - this.base[j + 2]) * f * f;
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = HIDDEN_Y;
    this.posAttr.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as PointsMaterial).dispose();
  }
}

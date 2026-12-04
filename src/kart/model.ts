import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface KartModel {
  /** Place and yaw this group. */
  root: Group;
  /** Receives spin, hop and lean. */
  pivot: Group;
  flame: Mesh;
  blob: Mesh;
  setColor(hex: number): void;
}

export const KART_COLORS = [0xe8423c, 0x3b82f6, 0xf5b82e, 0x35c46b, 0xb455e8, 0xff7ab8];

// Shared geometry and materials: every kart reuses these.
let shared: { body: BufferGeometry; detail: BufferGeometry; flame: BufferGeometry; blob: BufferGeometry; detailMat: MeshLambertMaterial; flameMat: MeshBasicMaterial; blobMat: MeshBasicMaterial } | null = null;

function paint(g: BufferGeometry, hex: number): BufferGeometry {
  const c = new Color(hex);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  return g;
}

function getShared() {
  if (shared) return shared;
  // Kart points toward +z.
  const body = mergeGeometries([
    box(1.7, 0.5, 2.8, 0, 0.55, 0),
    box(1.2, 0.4, 1.0, 0, 0.5, 1.6),
    box(1.5, 0.35, 0.9, 0, 0.95, -0.5),
    box(2.2, 0.12, 0.6, 0, 1.45, -1.55),
    box(0.12, 0.5, 0.3, 0.7, 1.15, -1.5),
    box(0.12, 0.5, 0.3, -0.7, 1.15, -1.5),
  ].map((g) => g.toNonIndexed()))!;
  const wheel = (x: number, z: number): BufferGeometry => {
    const g = new CylinderGeometry(0.42, 0.42, 0.4, 10).toNonIndexed();
    g.rotateZ(Math.PI / 2);
    g.translate(x, 0.42, z);
    return paint(g, 0x1c1c22);
  };
  const head = new SphereGeometry(0.34, 8, 6).toNonIndexed();
  head.translate(0, 1.55, -0.35);
  const helmet = new SphereGeometry(0.38, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).toNonIndexed();
  helmet.translate(0, 1.6, -0.35);
  const torso = box(0.6, 0.5, 0.45, 0, 1.2, -0.4);
  const wheel2 = box(0.5, 0.06, 0.5, 0, 1.0, 0.45); // steering wheel
  const detail = mergeGeometries([
    wheel(0.95, 1.0), wheel(-0.95, 1.0), wheel(0.95, -1.0), wheel(-0.95, -1.0),
    paint(head, 0xf2c9a0), paint(helmet, 0xffffff), paint(torso, 0x2b3a67), paint(wheel2, 0x222222),
    paint(box(0.5, 0.18, 0.18, 0.4, 0.35, -1.45), 0x777777),
  ].map((g) => (g.index ? g.toNonIndexed() : g)))!;
  const flame = new ConeGeometry(0.28, 1.4, 6, 1, true);
  flame.rotateX(-Math.PI / 2); // tip toward -z
  flame.translate(0, 0.6, -2.4);
  const blob = new CircleGeometry(1.7, 14);
  blob.rotateX(-Math.PI / 2);
  blob.translate(0, 0.06, 0);
  shared = {
    body, detail, flame, blob,
    detailMat: new MeshLambertMaterial({ vertexColors: true }),
    flameMat: new MeshBasicMaterial({ color: 0xffa21a, transparent: true, opacity: 0.9, depthWrite: false }),
    blobMat: new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  };
  return shared;
}

export function createKartModel(color: number): KartModel {
  const s = getShared();
  const root = new Group();
  const pivot = new Group();
  root.add(pivot);
  const bodyMat = new MeshLambertMaterial({ color });
  pivot.add(new Mesh(s.body, bodyMat));
  pivot.add(new Mesh(s.detail, s.detailMat));
  const flame = new Mesh(s.flame, s.flameMat);
  flame.visible = false;
  pivot.add(flame);
  const blob = new Mesh(s.blob, s.blobMat);
  blob.renderOrder = 1;
  root.add(blob);
  return { root, pivot, flame, blob, setColor: (hex: number) => bodyMat.color.set(hex) };
}

/** Free per-kart materials. Shared geometry stays for the next scene. */
export function disposeKartModel(m: KartModel): void {
  const mesh = m.pivot.children[0] as Mesh;
  (mesh.material as MeshLambertMaterial).dispose();
}

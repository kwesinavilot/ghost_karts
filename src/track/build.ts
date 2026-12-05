import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  Vector3,
  CylinderGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CURB_OUTER, ROAD_HALF_WIDTH, WALL_DISTANCE, WALL_POST_OFFSET } from '../constants';
import { ITEM_OFFSETS, type TrackDef } from './data';
import { placeScenery, mulberry32 } from './scenery';
import { sampleTrack, type TrackSamples } from './sampling';

export interface BuiltTrack {
  def: TrackDef;
  samples: TrackSamples;
  scene: Scene;
  /** World positions of boost pads. */
  pads: { x: number; z: number }[];
  /** World positions of item boxes (15). */
  itemBoxes: { x: number; z: number }[];
  itemMesh: InstancedMesh;
  /** 1 when the box is shown, 0 while it waits to respawn. Written by the game, read each frame. */
  boxVisible: Uint8Array;
  /** Call every frame with the camera position. */
  update(time: number, camX: number, camZ: number): void;
  /** Low-fps fallbacks: fraction of trees drawn (0 to 1) and a fog distance scale. */
  setQuality(treeFraction: number, fogScale: number): void;
  dispose(): void;
}

const TREE_COUNT = 170;
const PUMPKIN_COUNT = 40;
const TOMBSTONE_COUNT = 36;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Accumulates quads with vertex colours into one geometry. */
class QuadBuilder {
  pos: number[] = [];
  col: number[] = [];
  private c = new Color();
  quad(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, hex: number): void {
    // a,b along one edge; c,d the opposite edge (a-d and b-c are neighbours)
    this.c.setHex(hex);
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
    for (let i = 0; i < 6; i++) this.col.push(this.c.r, this.c.g, this.c.b);
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Flat strip between lateral offsets o0..o1 over sample i to i+1 at height y. Faces up. */
function strip(q: QuadBuilder, t: TrackSamples, i: number, o0: number, o1: number, y: number, hex: number): void {
  const j = (i + 1) % t.n;
  // Wound so the normal points up (+y).
  q.quad(
    t.px[i] + t.rx[i] * o0, y, t.pz[i] + t.rz[i] * o0,
    t.px[i] + t.rx[i] * o1, y, t.pz[i] + t.rz[i] * o1,
    t.px[j] + t.rx[j] * o1, y, t.pz[j] + t.rz[j] * o1,
    t.px[j] + t.rx[j] * o0, y, t.pz[j] + t.rz[j] * o0,
    hex,
  );
}

function buildRoadGeometry(t: TrackSamples, roadA: number, roadB: number): BufferGeometry {
  const q = new QuadBuilder();
  for (let i = 0; i < t.n; i++) {
    strip(q, t, i, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.05, Math.floor(i / 10) % 2 === 0 ? roadA : roadB);
    if (Math.floor(i / 3) % 2 === 0) strip(q, t, i, -0.2, 0.2, 0.07, 0xf2f0e0);
    const curb = Math.floor(i / 4) % 2 === 0 ? 0xd8322c : 0xf4f4f4;
    strip(q, t, i, ROAD_HALF_WIDTH, CURB_OUTER, 0.08, curb);
    strip(q, t, i, -CURB_OUTER, -ROAD_HALF_WIDTH, 0.08, curb);
  }
  // Checker strip at sample 0: two rows, 12 columns across the road
  const cols = 12;
  const w = (ROAD_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < 2; r++) {
    const i = r === 0 ? t.n - 1 : 0;
    for (let c = 0; c < cols; c++) {
      strip(q, t, i, -ROAD_HALF_WIDTH + c * w, -ROAD_HALF_WIDTH + (c + 1) * w, 0.09, (c + r) % 2 === 0 ? 0xffffff : 0x151515);
    }
  }
  return q.build();
}

function buildWallRail(t: TrackSamples): BufferGeometry {
  const q = new QuadBuilder();
  for (const side of [-1, 1]) {
    for (let i = 0; i < t.n; i++) {
      const j = (i + 1) % t.n;
      const o = side * WALL_DISTANCE;
      const hex = Math.floor(i / 8) % 2 === 0 ? 0xdfe4ee : 0x9aa3b8;
      q.quad(
        t.px[i] + t.rx[i] * o, 0, t.pz[i] + t.rz[i] * o,
        t.px[j] + t.rx[j] * o, 0, t.pz[j] + t.rz[j] * o,
        t.px[j] + t.rx[j] * o, 0.9, t.pz[j] + t.rz[j] * o,
        t.px[i] + t.rx[i] * o, 0.9, t.pz[i] + t.rz[i] * o,
        hex,
      );
    }
  }
  return q.build();
}

function chevronTexture(): CanvasTexture {
  return canvasTexture(128, 128, (g) => {
    g.fillStyle = '#f5c518';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#8a5a00';
    g.lineWidth = 14;
    g.lineJoin = 'miter';
    for (let k = 0; k < 3; k++) {
      const y = 20 + k * 38;
      g.beginPath();
      g.moveTo(24, y + 26);
      g.lineTo(64, y);
      g.lineTo(104, y + 26);
      g.stroke();
    }
    g.strokeStyle = '#fff3a0';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 122, 122);
  });
}

function questionTexture(): CanvasTexture {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#3aa0ff';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#d8f0ff';
    g.lineWidth = 4;
    g.strokeRect(2, 2, 60, 60);
    g.fillStyle = '#ffffff';
    g.font = 'bold 48px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 32, 36);
  });
}

function checkTexture(a: string, b: string): CanvasTexture {
  const t = canvasTexture(64, 64, (g) => {
    g.fillStyle = a;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = b;
    g.fillRect(0, 0, 32, 32);
    g.fillRect(32, 32, 32, 32);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(240, 240);
  return t;
}

export function buildTrack(def: TrackDef): BuiltTrack {
  const t = sampleTrack(def.points);
  const th = def.theme;
  const scene = new Scene();
  const skyColor = new Color(th.sky);
  scene.background = skyColor;
  scene.fog = new Fog(th.fog, th.fogNear, th.fogFar);
  scene.add(new AmbientLight(th.ambient, th.ambientIntensity));
  const sun = new DirectionalLight(th.sun, th.sunIntensity);
  sun.position.set(60, 100, 40);
  scene.add(sun);

  let cx = 0;
  let cz = 0;
  for (let i = 0; i < t.n; i++) {
    cx += t.px[i] / t.n;
    cz += t.pz[i] / t.n;
  }

  // Ground
  const ground = new Mesh(new PlaneGeometry(2400, 2400), new MeshLambertMaterial({ map: checkTexture(th.grassA, th.grassB) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  scene.add(ground);

  // Road, curbs, centre line, checker strip
  scene.add(new Mesh(buildRoadGeometry(t, th.roadA, th.roadB), new MeshLambertMaterial({ vertexColors: true })));
  scene.add(new Mesh(buildWallRail(t), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })));

  const dummy = new Object3D();

  // Wall posts (instanced)
  const postCount = (t.n / 8) * 2;
  const posts = new InstancedMesh(new BoxGeometry(0.7, 1.6, 0.7), new MeshLambertMaterial({ color: th.night ? 0x8d86b0 : 0xf4f4f4 }), postCount);
  let pi = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < t.n; i += 8) {
      dummy.position.set(t.px[i] + t.rx[i] * side * WALL_POST_OFFSET, 0.8, t.pz[i] + t.rz[i] * side * WALL_POST_OFFSET);
      dummy.rotation.set(0, Math.atan2(t.fx[i], t.fz[i]), 0);
      dummy.updateMatrix();
      posts.setMatrixAt(pi++, dummy.matrix);
    }
  }
  scene.add(posts);

  // Start arch
  {
    const parts: BufferGeometry[] = [];
    const paintBox = (g: BufferGeometry, hex: number): BufferGeometry => {
      const c = new Color(hex);
      const n = g.getAttribute('position').count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        a[i * 3] = c.r;
        a[i * 3 + 1] = c.g;
        a[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new BufferAttribute(a, 3));
      return g;
    };
    const mk = (w: number, h: number, d: number, x: number, y: number, hex: number): void => {
      const g = new BoxGeometry(w, h, d).toNonIndexed();
      g.deleteAttribute('uv');
      g.translate(x, y, 0);
      parts.push(paintBox(g, hex));
    };
    mk(1, 8, 1, -ROAD_HALF_WIDTH - 1.5, 4, 0xd8322c);
    mk(1, 8, 1, ROAD_HALF_WIDTH + 1.5, 4, 0xd8322c);
    mk(ROAD_HALF_WIDTH * 2 + 4, 1.8, 0.8, 0, 8.2, 0xf4f4f4);
    mk(ROAD_HALF_WIDTH * 2 + 4, 0.5, 0.9, 0, 7.2, 0x151515);
    const arch = new Mesh(mergeGeometries(parts)!, new MeshLambertMaterial({ vertexColors: true }));
    arch.position.set(t.px[0], 0, t.pz[0]);
    arch.rotation.y = Math.atan2(t.fx[0], t.fz[0]);
    scene.add(arch);
  }

  // Boost pads
  const pads: { x: number; z: number }[] = [];
  {
    const geos: BufferGeometry[] = [];
    const m = new Matrix4();
    const qt = new Quaternion();
    const up = new Vector3(0, 1, 0);
    for (const p of def.pads) {
      const x = t.px[p.sample] + t.rx[p.sample] * p.offset;
      const z = t.pz[p.sample] + t.rz[p.sample] * p.offset;
      pads.push({ x, z });
      const g = new PlaneGeometry(5, 7);
      g.rotateX(-Math.PI / 2);
      // plane long axis is z; chevrons point toward +v i.e. +z after rotation of the texture
      qt.setFromAxisAngle(up, Math.atan2(t.fx[p.sample], t.fz[p.sample]));
      m.compose(new Vector3(x, 0.11, z), qt, new Vector3(1, 1, 1));
      g.applyMatrix4(m);
      geos.push(g);
    }
    const mat = new MeshBasicMaterial({ map: chevronTexture() });
    scene.add(new Mesh(mergeGeometries(geos)!, mat));
  }

  // Item boxes (instanced, spinning)
  const itemBoxes: { x: number; z: number }[] = [];
  for (const s of def.itemSets) {
    for (const o of ITEM_OFFSETS) itemBoxes.push({ x: t.px[s] + t.rx[s] * o, z: t.pz[s] + t.rz[s] * o });
  }
  const itemMesh = new InstancedMesh(new BoxGeometry(1.8, 1.8, 1.8), new MeshBasicMaterial({ map: questionTexture() }), itemBoxes.length);
  scene.add(itemMesh);

  // Scenery
  const trees = placeScenery(t, TREE_COUNT, def.seed);
  const trunkGeo = new CylinderGeometry(0.5, 0.8, 4, 6);
  trunkGeo.translate(0, 2, 0);
  const trunks = new InstancedMesh(trunkGeo, new MeshLambertMaterial({ color: th.night ? 0x2a2030 : 0x7a4a24 }), trees.length);
  let crowns: InstancedMesh;
  if (th.night) {
    const g = new ConeGeometry(0.25, 5, 4);
    g.rotateZ(0.8);
    g.translate(1.6, 5.5, 0);
    const g2 = new ConeGeometry(0.2, 4, 4);
    g2.rotateZ(-0.9);
    g2.translate(-1.3, 5, 0);
    const g3 = new ConeGeometry(0.2, 3, 4);
    g3.translate(0, 5.5, 0.4);
    crowns = new InstancedMesh(mergeGeometries([g, g2, g3])!, new MeshLambertMaterial({ color: 0x2a2030 }), trees.length);
  } else {
    const g = new IcosahedronGeometry(3, 1);
    g.translate(0, 6, 0);
    crowns = new InstancedMesh(g, new MeshLambertMaterial({ color: 0x2f9e44, flatShading: true }), trees.length);
  }
  trees.forEach((s, i) => {
    const sc = 0.8 + s.r1 * 0.7;
    dummy.position.set(s.x, 0, s.z);
    dummy.rotation.set(0, s.r2 * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunks, crowns);

  let pumpkins: InstancedMesh | null = null;
  if (th.night) {
    const spots = placeScenery(t, PUMPKIN_COUNT, 77, 5, 14, 40).filter((s) => !trees.some((tr) => Math.hypot(tr.x - s.x, tr.z - s.z) < 5));
    const pg = new SphereGeometry(1, 8, 6);
    pg.scale(1, 0.8, 1);
    pg.translate(0, 0.8, 0);
    pumpkins = new InstancedMesh(pg, new MeshBasicMaterial({ color: 0xff8a1f }), spots.length);
    spots.forEach((s, i) => {
      const sc = 0.7 + s.r1 * 0.8;
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.set(0, s.r2 * 6, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pumpkins!.setMatrixAt(i, dummy.matrix);
    });
    scene.add(pumpkins);

    // Tombstones, one instanced draw call
    const stones = placeScenery(t, TOMBSTONE_COUNT, 91, 6, 14, 36).filter((s) => !trees.some((tr) => Math.hypot(tr.x - s.x, tr.z - s.z) < 5));
    const sg = new BoxGeometry(1.6, 2.2, 0.5);
    sg.translate(0, 1.1, 0);
    const stoneMesh = new InstancedMesh(sg, new MeshLambertMaterial({ color: 0x6d6a80, flatShading: true }), stones.length);
    stones.forEach((s, i) => {
      const sc = 0.8 + s.r1 * 0.6;
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.set(0, s.r2 * 6, (s.r1 - 0.5) * 0.3);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      stoneMesh.setMatrixAt(i, dummy.matrix);
    });
    scene.add(stoneMesh);
  }

  // Sky group follows the camera in x/z
  const skyGroup = new Group();
  const rnd = mulberry32(5);
  if (th.night) {
    const n = 500;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const e = 0.08 + rnd() * 1.2;
      arr[i * 3] = Math.cos(a) * Math.cos(e) * 800;
      arr[i * 3 + 1] = Math.sin(e) * 800;
      arr[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 800;
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new BufferAttribute(arr, 3));
    skyGroup.add(new Points(sg, new PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
    const moon = new Mesh(new SphereGeometry(40, 16, 12), new MeshBasicMaterial({ color: 0xf6f1d8, fog: false }));
    moon.position.set(-300, 420, 550);
    skyGroup.add(moon);
  } else {
    const cloudGeos: BufferGeometry[] = [];
    for (let k = 0; k < 14; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 300 + rnd() * 400;
      for (let b = 0; b < 3; b++) {
        const g = new SphereGeometry(18 + rnd() * 14, 8, 6);
        g.scale(1.6, 0.6, 1);
        g.translate(Math.cos(a) * r + b * 28, 150 + rnd() * 50, Math.sin(a) * r + rnd() * 10);
        cloudGeos.push(g);
      }
    }
    skyGroup.add(new Mesh(mergeGeometries(cloudGeos)!, new MeshBasicMaterial({ color: 0xffffff, fog: false })));
  }
  {
    const hillGeos: BufferGeometry[] = [];
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + rnd() * 0.2;
      const h = 60 + rnd() * 70;
      const g = new ConeGeometry(70 + rnd() * 50, h, 7);
      g.translate(Math.cos(a) * 640, h / 2 - 2, Math.sin(a) * 640);
      hillGeos.push(g);
    }
    skyGroup.add(new Mesh(mergeGeometries(hillGeos)!, new MeshBasicMaterial({ color: th.night ? 0x1c1540 : 0x6fb98a, fog: false })));
  }
  scene.add(skyGroup);

  const base = itemBoxes.map((b) => b);
  const boxVisible = new Uint8Array(base.length).fill(1);
  function update(time: number, camX: number, camZ: number): void {
    skyGroup.position.set(camX, 0, camZ);
    for (let i = 0; i < base.length; i++) {
      dummy.position.set(base[i].x, 1.6 + Math.sin(time * 2 + i) * 0.2, base[i].z);
      dummy.rotation.set(0.4, time * 1.6 + i, 0);
      dummy.scale.setScalar(boxVisible[i] ? 1 : 0.0001);
      dummy.updateMatrix();
      itemMesh.setMatrixAt(i, dummy.matrix);
    }
    itemMesh.instanceMatrix.needsUpdate = true;
  }

  const fogFar0 = th.fogFar;
  function setQuality(treeFraction: number, fogScale: number): void {
    const n = Math.max(0, Math.floor(trees.length * treeFraction));
    trunks.count = n;
    crowns.count = n;
    if (scene.fog instanceof Fog) scene.fog.far = fogFar0 * fogScale;
  }

  function dispose(): void {
    scene.traverse((o) => {
      const m = o as Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as Material | Material[] | undefined;
      if (mat) {
        for (const x of Array.isArray(mat) ? mat : [mat]) {
          const map = (x as MeshBasicMaterial).map as Texture | null;
          if (map) map.dispose();
          x.dispose();
        }
      }
    });
    posts.dispose();
    trunks.dispose();
    crowns.dispose();
    itemMesh.dispose();
    pumpkins?.dispose();
  }

  return { def, samples: t, scene, pads, itemBoxes, itemMesh, boxVisible, update, setQuality, dispose };
}

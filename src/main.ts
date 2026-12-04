import { PerspectiveCamera, SRGBColorSpace, WebGLRenderer } from 'three';
import { MAX_DELTA, PIXEL_RATIO_CAP_DESKTOP, PIXEL_RATIO_CAP_TOUCH } from './constants';
import { createKartModel, disposeKartModel, KART_COLORS, type KartModel } from './kart/model';
import { applyBarrier, createLocator, isOffRoad, locate, resetLocator } from './kart/locate';
import { createInput, createKartState, step as stepKart } from './kart/physics';
import { TRACKS, type TrackDef } from './track/data';
import { buildTrack, type BuiltTrack } from './track/build';

const container = document.getElementById('app') as HTMLDivElement;
const isTouch = matchMedia('(pointer: coarse)').matches;
const pixelRatioCap = isTouch ? PIXEL_RATIO_CAP_TOUCH : PIXEL_RATIO_CAP_DESKTOP;

const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = SRGBColorSpace;
container.appendChild(renderer.domElement);

const camera = new PerspectiveCamera(62, 1, 0.5, 1000);

// Input (keyboard only for now)
const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Player kart state, mutated in place
const kart = createKartState();
const input = createInput();
const loc = createLocator(0);

let track: BuiltTrack;
let model: KartModel;
let time = 0;
let camHeading = 0;

function loadTrack(def: TrackDef): void {
  if (track) {
    track.scene.remove(model.root);
    disposeKartModel(model);
    track.dispose();
  }
  track = buildTrack(def);
  model = createKartModel(KART_COLORS[0]);
  track.scene.add(model.root);
  const t = track.samples;
  Object.assign(kart, createKartState());
  kart.x = t.px[0];
  kart.z = t.pz[0];
  kart.h = Math.atan2(t.fx[0], t.fz[0]);
  camHeading = kart.h;
  resetLocator(loc, 0);
  placeCamera(1);
}

function resize(): void {
  const w = container.clientWidth || innerWidth;
  const h = container.clientHeight || innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function placeCamera(k: number): void {
  const dist = 8.5 + Math.min(1.5, Math.abs(kart.speed) / 20);
  // Blend heading toward the kart heading, shortest way
  let d = kart.h - camHeading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  camHeading += d * k;
  const tx = kart.x - Math.sin(camHeading) * dist;
  const tz = kart.z - Math.cos(camHeading) * dist;
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (3.6 - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;
  camera.lookAt(kart.x + Math.sin(camHeading) * 5, 1, kart.z + Math.cos(camHeading) * 5);
}

function step(dt: number): void {
  time += dt;
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  input.steer = (left ? 1 : 0) - (right ? 1 : 0);
  input.gas = keys.has('ArrowUp') || keys.has('KeyW');
  input.brake = keys.has('ArrowDown') || keys.has('KeyS');
  input.drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');

  stepKart(kart, input, isOffRoad(loc.offset), dt);
  locate(track.samples, loc, kart.x, kart.z);
  applyBarrier(track.samples, loc, kart);

  model.root.position.set(kart.x, 0, kart.z);
  model.root.rotation.y = kart.h;
  model.pivot.rotation.y = kart.spinAngle;
  model.pivot.position.y = kart.hop > 0 ? Math.sin((kart.hop / 0.25) * Math.PI) * 0.5 : 0;
  model.pivot.rotation.z = kart.drifting ? -kart.driftDir * 0.12 : 0;
  model.flame.visible = kart.boost > 0;
  model.flame.scale.z = 0.8 + 0.4 * Math.sin(time * 40);

  placeCamera(Math.min(1, 6 * dt));
  track.update(time, camera.position.x, camera.position.z);
}

loadTrack(TRACKS[0]);

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_DELTA);
  last = now;
  step(dt);
  renderer.render(track.scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug hook for tests
(window as unknown as { __miniPrix: unknown }).__miniPrix = {
  get state() {
    return kart;
  },
  get locator() {
    return loc;
  },
  get input() {
    return input;
  },
  get trackId() {
    return track.def.id;
  },
  get info() {
    return renderer.info;
  },
  setTrack(id: string) {
    const d = TRACKS.find((x) => x.id === id);
    if (d) loadTrack(d);
  },
};

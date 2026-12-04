import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import {
  ACCEL,
  BRAKE,
  COAST_DRAG,
  MAX_DELTA,
  PIXEL_RATIO_CAP_DESKTOP,
  PIXEL_RATIO_CAP_TOUCH,
  REVERSE_MAX,
  STEER_SMOOTHING,
  TOP_SPEED,
  TURN_RATE,
  TURN_SPEED_FULL,
} from './constants';

const container = document.getElementById('app') as HTMLDivElement;
const isTouch = matchMedia('(pointer: coarse)').matches;
const pixelRatioCap = isTouch ? PIXEL_RATIO_CAP_TOUCH : PIXEL_RATIO_CAP_DESKTOP;

const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new Scene();
const sky = new Color(0x7ec8ff);
scene.background = sky;
scene.fog = new Fog(sky, 80, 420);

const camera = new PerspectiveCamera(62, 1, 0.5, 1000);

scene.add(new AmbientLight(0xffffff, 1.6));
const sun = new DirectionalLight(0xffffff, 2.2);
sun.position.set(60, 100, 40);
scene.add(sun);

// Ground plane with two-tone check texture
function makeCheckTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#5fcf5a';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#4fbf4c';
  g.fillRect(0, 0, 32, 32);
  g.fillRect(32, 32, 32, 32);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(200, 200);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const ground = new Mesh(new PlaneGeometry(2000, 2000), new MeshLambertMaterial({ map: makeCheckTexture() }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Placeholder kart
const cube = new Mesh(new BoxGeometry(2, 1, 3), new MeshLambertMaterial({ color: 0xe8423c }));
cube.position.y = 0.5;
scene.add(cube);

// Input (keyboard only for now)
const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Driving state, mutated in place
const state = { x: 0, z: 0, h: 0, speed: 0, steer: 0 };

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

function step(dt: number): void {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const gas = keys.has('ArrowUp') || keys.has('KeyW');
  const brake = keys.has('ArrowDown') || keys.has('KeyS');
  const target = (left ? 1 : 0) - (right ? 1 : 0);
  state.steer += (target - state.steer) * Math.min(1, STEER_SMOOTHING * dt);

  if (gas) state.speed += ACCEL * (1 - Math.max(0, state.speed) / TOP_SPEED) * dt;
  else state.speed -= state.speed * COAST_DRAG * dt;
  if (brake) state.speed -= BRAKE * dt;
  state.speed = Math.max(-REVERSE_MAX, Math.min(TOP_SPEED, state.speed));

  const speedScale = Math.min(1, Math.abs(state.speed) / TURN_SPEED_FULL);
  state.h += state.steer * TURN_RATE * speedScale * dt;
  state.x += Math.sin(state.h) * state.speed * dt;
  state.z += Math.cos(state.h) * state.speed * dt;

  cube.position.x = state.x;
  cube.position.z = state.z;
  cube.rotation.y = state.h;

  // Chase camera (hard attached for now)
  camera.position.set(state.x - Math.sin(state.h) * 9, 4, state.z - Math.cos(state.h) * 9);
  camera.lookAt(state.x + Math.sin(state.h) * 5, 1, state.z + Math.cos(state.h) * 5);
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_DELTA);
  last = now;
  step(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug hook for tests
(window as unknown as { __miniPrix: unknown }).__miniPrix = {
  get state() {
    return state;
  },
};

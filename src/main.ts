import { PerspectiveCamera, SRGBColorSpace, WebGLRenderer } from 'three';
import { MAX_DELTA, PIXEL_RATIO_CAP_DESKTOP, PIXEL_RATIO_CAP_TOUCH } from './constants';
import { CameraRig } from './camera';
import { Controls } from './input';
import { Fx, SPARK_COLORS } from './fx';
import { ItemView } from './items-view';
import { HazardView } from './hazards-view';
import { Hud } from './hud';
import { createKartModel, disposeKartModel, KART_COLORS, type KartModel } from './kart/model';
import { createInput } from './kart/physics';
import { Race, countdownNumber, defaultSettings, type RaceEvent, type RaceKart } from './race';
import { GameAudio } from './audio';
import { loadBest, loadProfile, loadSettings, saveBest, saveProfile, saveSettings } from './storage';
import { kartById } from './karts';
import { arcProgress, recordRace, sanitizeName, selectKart } from './profile';
import { currentChapter, goalText, type Arc } from './story';
import { arcOf, type Mode } from './modes';
import { DEFAULT_KART_STATS } from './constants';
import { TRACKS, type TrackDef } from './track/data';
import { buildTrack, type BuiltTrack } from './track/build';

const container = document.getElementById('app') as HTMLDivElement;
const isTouch = matchMedia('(pointer: coarse)').matches || /[?&]touch=1/.test(location.search);
const pixelRatioCap = isTouch ? PIXEL_RATIO_CAP_TOUCH : PIXEL_RATIO_CAP_DESKTOP;

const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = SRGBColorSpace;
container.appendChild(renderer.domElement);

const camera = new PerspectiveCamera(62, 1, 0.5, 1000);
const rig = new CameraRig();
const controls = new Controls(isTouch);
const fx = new Fx();
const playerIn = createInput();
const settings = defaultSettings();
const profile = loadProfile();
settings.color = profile.color;
const saved = loadSettings();
settings.hazards = saved.hazards;
/** Arc of the current race, or null for free play. */
let raceArc: Arc | null = null;
/** Mode view open in the menu, or null for the picker. */
let mode: Mode | null = null;

let track: BuiltTrack;
let race: Race;
let models: KartModel[] = [];
let itemView: ItemView | null = null;
let hazardView: HazardView | null = null;
const audio = new GameAudio();
audio.muted = loadSettings().muted;
let muted = audio.muted;
let time = 0;
let lastCount = -1;
// Low fps fallback state: 0 none, 1 pixel ratio 1, 2 shorter fog, 3 half trees.
let qualityStep = 0;
let slowTime = 0;
let fpsTime = 0;
let fpsFrames = 0;
const unlockAudio = (): void => audio.unlock();
addEventListener('pointerdown', unlockAudio);
addEventListener('keydown', unlockAudio);

const hud = new Hud(
  {
    onTrack(id) {
      settings.track = id;
      const d = TRACKS.find((x) => x.id === id);
      if (d) loadTrack(d);
    },
    onName(raw) {
      const name = sanitizeName(raw);
      if (name === profile.name) {
        hud.syncProfile(profile);
        return;
      }
      profile.name = name;
      saveProfile(profile);
      race.player.name = profile.name;
      hud.setPlayerName(profile.name);
      hud.syncProfile(profile);
    },
    onMode(m) {
      mode = m;
      if (m) {
        saved.mode = m;
        saveSettings({ mode: m });
      }
      hud.setLastMode(saved.mode);
    },
    onHazards(on) {
      settings.hazards = on;
      saveSettings({ hazards: on });
      hud.syncMenu(settings);
    },
    onKart(id) {
      if (!selectKart(profile, id)) return;
      settings.color = profile.color;
      saveProfile(profile);
      applyProfile();
      hud.syncMenu(settings);
      hud.syncProfile(profile, true);
    },
    onStory: (arc) => startArc(arc),
    onColor(i) {
      settings.color = i;
      profile.color = i;
      saveProfile(profile);
      race.player.color = KART_COLORS[i];
      models[race.karts.indexOf(race.player)].setColor(KART_COLORS[i]);
    },
    onLaps(n) {
      settings.laps = n;
    },
    onStart() {
      const arc = mode ? arcOf(mode) : null;
      if (arc && currentChapter(arcProgress(profile, arc), arc)) startArc(arc);
      else startRace(null);
    },
    onResume() {
      race.setPaused(false);
    },
    onMenu: goMenu,
  },
  settings,
);

function onRaceEvent(e: RaceEvent, k: RaceKart): void {
  const s = k.state;
  switch (e) {
    case 'go':
      audio.play('go');
      hud.banner('GO!', 0.9);
      break;
    case 'rocket':
      hud.banner('ROCKET START', 1.2);
      break;
    case 'stall':
      hud.banner('STALLED', 1);
      break;
    case 'turbo':
      if (k.isPlayer) audio.play('turbo');
      hud.banner('MINI-TURBO', 0.8);
      fx.burst(s.x, 0.8, s.z, ...SPARK_COLORS[Math.max(0, s.turboEvent - 1)], 14);
      break;
    case 'pad':
      if (k.isPlayer) audio.play('boost');
      break;
    case 'itemget':
      if (k.isPlayer) {
        audio.play('pickup');
        hud.banner('ITEM!', 0.5);
      }
      break;
    case 'itemuse':
      if (k.isPlayer && s.boost > 0) audio.play('boost');
      break;
    case 'newbest':
      hud.banner('NEW BEST LAP', 1.6);
      break;
    case 'lap':
      if (k.isPlayer) audio.play('lap');
      saveBestLap();
      break;
    case 'finish':
      hud.banner('FINISH!', 2.5);
      saveBestLap();
      break;
    case 'results':
      hud.showResults(race.results, race.player.bestLap, race.newRecord, race.totalLaps, finishRaceNotes());
      controls.setTouchVisible(false);
      break;
    case 'hit':
      if (k.isPlayer) {
        audio.play('hit');
        hud.banner('HIT!', 0.9);
        fx.burst(s.x, 1, s.z, 1, 0.8, 0.2, 18);
      }
      break;
    case 'incoming':
      if (k.isPlayer) hud.banner('SHELL INCOMING', 1);
      break;
    case 'reset':
      hud.banner('BACK ON TRACK', 0.8);
      break;
  }
}

/** Updates the profile after a race and returns the story and points lines for the results screen. */
function finishRaceNotes(): string[] {
  const notes: string[] = [];
  const p = race.player;
  const chapter = raceArc ? currentChapter(arcProgress(profile, raceArc), raceArc) : null;
  const out = recordRace(profile, track.def.id, p.rank, p.finished, chapter ? raceArc : null);
  saveProfile(profile);
  notes.push(`${profile.name}: +${out.points} points, ${profile.points} total.`);
  if (chapter) {
    if (out.chapterCleared) {
      notes.push(`Chapter ${chapter.id} cleared. ${chapter.win}`);
      if (out.unlockedKart) notes.push(`Kart unlocked: ${kartById(out.unlockedKart)?.name ?? out.unlockedKart}!`);
      if (out.badge) notes.push(`Badge earned: ${out.badge}!`);
    } else {
      notes.push(`${goalText(chapter.goal)} to clear chapter ${chapter.id}. ${chapter.lose}`);
    }
  }
  raceArc = null;
  hud.syncProfile(profile);
  return notes;
}

function applyProfile(): void {
  const k = kartById(profile.kart);
  const color = KART_COLORS[profile.color] ?? KART_COLORS[0];
  race.setPlayer(profile.name, color, k ? k.stats : DEFAULT_KART_STATS);
  const i = race.karts.indexOf(race.player);
  if (models[i]) models[i].setColor(color);
  hud.setPlayerName(profile.name);
}

function saveBestLap(): void {
  if (Number.isFinite(race.storedBest)) saveBest(track.def.id, race.storedBest);
}

function loadTrack(def: TrackDef): void {
  if (track) {
    for (const m of models) {
      track.scene.remove(m.root);
      disposeKartModel(m);
    }
    track.scene.remove(fx.points);
    itemView?.dispose();
    hazardView?.dispose();
    hazardView = null;
    track.dispose();
  }
  track = buildTrack(def);
  settings.track = def.id;
  race = new Race(track.samples, KART_COLORS[settings.color], def, (Math.random() * 1e9) | 0);
  itemView = new ItemView(race.items, track.scene);
  if (race.hazards) hazardView = new HazardView(race.hazards, track.scene);
  race.onHazard = (e, x, z) => {
    if (e === 'smash') fx.burst(x, 1, z, 1, 0.55, 0.1, 10);
    const p = race.player.state;
    if ((e === 'throw' || e === 'pumpkin') && Math.hypot(p.x - x, p.z - z) < 90) audio.play('spook');
  };
  race.storedBest = loadBest(def.id) ?? Infinity;
  hud.setTrack(track.samples);
  applyQuality();
  race.onEvent = onRaceEvent;
  applyProfile();
  models = race.karts.map((k) => {
    const m = createKartModel(k.color);
    track.scene.add(m.root);
    return m;
  });
  fx.clear();
  fx.setFade(def.theme.fog);
  track.scene.add(fx.points);
  syncModels();
  rig.snap(race.player.state);
  hud.syncMenu(settings);
  hud.syncProfile(profile);
  hud.showMenu(true);
  hud.setRaceVisible(false);
  hud.hideResults();
  hud.setPaused(false);
  controls.setTouchVisible(false);
}

/** Start the current chapter of an arc. Laps come from the chapter and never touch the free play setting. */
function startArc(arc: Arc): boolean {
  const ch = currentChapter(arcProgress(profile, arc), arc);
  if (!ch) return false;
  if (settings.track !== ch.track) {
    const d = TRACKS.find((x) => x.id === ch.track);
    if (d) loadTrack(d);
  }
  startRace(arc, ch.laps);
  return true;
}

function startRace(arc: Arc | null = null, laps = settings.laps): void {
  raceArc = arc;
  race.begin(laps, track.def.spooky && (arc !== null || settings.hazards));
  hud.showMenu(false);
  hud.hideResults();
  hud.setPaused(false);
  hud.setRaceVisible(true);
  controls.setTouchVisible(true);
  rig.snap(race.player.state);
  lastCount = -1;
  fx.clear();
}

function goMenu(): void {
  race.toMenu();
  hud.setPaused(false);
  hud.setRaceVisible(false);
  hud.showMenu(true);
  controls.setTouchVisible(false);
  rig.snap(race.player.state);
  fx.clear();
}

function applyQuality(): void {
  track.setQuality(qualityStep >= 3 ? 0.5 : 1, qualityStep >= 2 ? 0.7 : 1);
}

/** Steps down one fallback level when the average fps stays under 30 for 2 s. Never steps back up. */
function watchFps(dtReal: number): void {
  if (race.phase !== 'race' || race.paused || qualityStep >= 3) {
    fpsTime = fpsFrames = 0;
    return;
  }
  fpsTime += dtReal;
  fpsFrames++;
  if (fpsTime < 1) return;
  const fps = fpsFrames / fpsTime;
  fpsTime = fpsFrames = 0;
  slowTime = fps < 30 ? slowTime + 1 : 0;
  if (slowTime >= 2 && !/[?&]noadapt=1/.test(location.search)) {
    slowTime = 0;
    qualityStep++;
    if (qualityStep === 1) resize();
    applyQuality();
  }
}

function resize(): void {
  const w = container.clientWidth || innerWidth;
  const h = container.clientHeight || innerHeight;
  renderer.setPixelRatio(qualityStep >= 1 ? 1 : Math.min(devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Pause when the tab or window loses focus
addEventListener('blur', () => race.setPaused(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) race.setPaused(true);
});

function syncModels(): void {
  for (let i = 0; i < models.length; i++) {
    const s = race.karts[i].state;
    const m = models[i];
    m.root.position.set(s.x, 0, s.z);
    m.root.rotation.y = s.h;
    m.pivot.rotation.y = s.spinAngle;
    m.pivot.position.y = s.hop > 0 ? Math.sin((s.hop / 0.25) * Math.PI) * 0.5 : 0;
    m.pivot.rotation.z = s.drifting ? -s.driftDir * 0.12 : 0;
    m.flame.visible = s.boost > 0;
    m.flame.scale.z = 0.8 + 0.4 * Math.sin(time * 40);
  }
}

function emitDriftFx(): void {
  for (let i = 0; i < race.karts.length; i++) {
    const s = race.karts[i].state;
    if (!s.drifting) continue;
    const c = Math.cos(s.h);
    const sn = Math.sin(s.h);
    for (let side = -1; side <= 1; side += 2) {
      // Rear wheel in world space: local (side * 0.95, -1.0)
      const lx = side * 0.95;
      const lz = -1.0;
      const wx = s.x + lx * c + lz * sn;
      const wz = s.z - lx * sn + lz * c;
      if (s.driftLevel > 0) fx.spark(wx, 0.3, wz, s.driftLevel);
      else if (Math.random() < 0.4) fx.smoke(wx, 0.3, wz);
    }
  }
}

function advance(dt: number): void {
  time += dt;
  const phase = race.phase;
  controls.autoGas = phase === 'race';
  controls.capture = phase === 'countdown' || phase === 'race' || phase === 'finish' || phase === 'grid';
  if (controls.takePause() && race.canPause()) {
    race.togglePause();
  }
  if (controls.takeMute()) {
    muted = !muted;
    audio.setMuted(muted);
    saveSettings({ muted });
  }
  const itemPressed = controls.takeItem();
  controls.read(playerIn);
  race.update(dt, playerIn, controls.resetHeld, itemPressed);
  const bt = race.items.boxTimer;
  for (let i = 0; i < bt.length; i++) track.boxVisible[i] = bt[i] > 0 ? 0 : 1;
}

function tick(dt: number): void {
  advance(dt);
  syncModels();
  const menu = race.phase === 'menu' || race.phase === 'results';
  const s = race.player.state;
  rig.update(camera, s, dt, menu ? 'orbit' : 'chase', race.phase === 'finish' || race.phase === 'results');
  if (!race.paused) {
    emitDriftFx();
    fx.update(dt);
  }
  hud.setPaused(race.paused);
  hud.tick(dt);

  if (race.phase === 'countdown') {
    const n = countdownNumber(race.countdown);
    if (n !== lastCount) {
      lastCount = n;
      if (n > 0) audio.play('beep');
      hud.banner(String(n), 1.05);
    }
  }
  if (race.phase === 'race' && race.wrongWay) hud.banner('WRONG WAY', 0.3);
  if (race.phase !== 'menu') hud.update(race, Math.min(race.player.bestLap, race.storedBest));
  audio.engine(s.speed, race.phase === 'race' || race.phase === 'finish', s.boost > 0 && !race.paused && !muted);
  itemView?.update(time);
  hazardView?.update(time);
  track.update(time, camera.position.x, camera.position.z);
}

loadTrack(TRACKS.find((t) => t.id === settings.track) ?? TRACKS[0]);
hud.setLastMode(saved.mode);

let last = performance.now();
function frame(now: number): void {
  const dtReal = (now - last) / 1000;
  const dt = Math.min(dtReal, MAX_DELTA);
  last = now;
  watchFps(dtReal);
  tick(dt);
  renderer.render(track.scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug hook for tests
(window as unknown as { __ghostPrix: unknown }).__ghostPrix = {
  get state() {
    return race.player.state;
  },
  get locator() {
    return race.player.loc;
  },
  get input() {
    return playerIn;
  },
  get trackId() {
    return track.def.id;
  },
  get info() {
    return renderer.info;
  },
  get race() {
    return race;
  },
  get phase() {
    return race.phase;
  },
  get muted() {
    return muted;
  },
  get audioStarted() {
    return audio.started;
  },
  get quality() {
    return qualityStep;
  },
  get camera() {
    return camera;
  },
  setTrack(id: string) {
    const d = TRACKS.find((x) => x.id === id);
    if (d) loadTrack(d);
  },
  startRace(opts?: { laps?: number; auto?: boolean }) {
    if (opts?.laps) settings.laps = opts.laps;
    if (opts?.auto !== undefined) race.playerAuto = opts.auto;
    startRace(null);
  },
  get profile() {
    return profile;
  },
  /** Start the current chapter of an arc (same as the menu button). */
  startStory(arc: Arc = 'story') {
    return startArc(arc);
  },
  get settings() {
    return settings;
  },
  /** Use the player's held item (same as the item key). */
  useItem() {
    return race.items.use(race.player);
  },
  setAuto(v: boolean) {
    race.playerAuto = v;
  },
  /** Fast-forward the simulation by `seconds` in fixed steps without rendering. */
  advance(seconds: number) {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      advance(dt);
    }
    syncModels();
  },
};

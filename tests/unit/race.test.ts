import { describe, expect, it } from 'vitest';
import { chaseDistance, chaseFov, clampCameraY, CameraRig } from '../../src/camera';
import { CAM_MIN_Y, COUNTDOWN_TIME, ROCKET_WINDOW } from '../../src/constants';
import { createInput } from '../../src/kart/physics';
import { actionForKey } from '../../src/input';
import {
  Race, RaceClock, computeRanks, countdownNumber, countdownStep, createCountdown, startOutcome, updateWrongWay, type RaceEvent,
} from '../../src/race';
import { TRACKS } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';

function runCountdown(gasAt: (t: number) => boolean) {
  const c = createCountdown();
  const dt = 1 / 60;
  let gas = false;
  while (!c.go) {
    gas = gasAt(c.t);
    countdownStep(c, gas, dt);
  }
  return { c, gas };
}

describe('countdown', () => {
  it('lasts 3 seconds', () => {
    const { c } = runCountdown(() => false);
    expect(c.t).toBeGreaterThanOrEqual(COUNTDOWN_TIME);
    expect(c.t).toBeLessThan(COUNTDOWN_TIME + 0.05);
  });
  it('rocket start when gas is pressed inside the last 0.65 s', () => {
    const { c, gas } = runCountdown((t) => t >= COUNTDOWN_TIME - ROCKET_WINDOW + 0.05);
    expect(startOutcome(c, gas)).toBe('rocket');
  });
  it('early press stalls', () => {
    const { c, gas } = runCountdown((t) => t > 1);
    expect(startOutcome(c, gas)).toBe('stall');
  });
  it('no gas gives no bonus', () => {
    const { c, gas } = runCountdown(() => false);
    expect(startOutcome(c, gas)).toBe('none');
  });
  it('shows 3, 2, 1 then 0', () => {
    const c = createCountdown();
    expect(countdownNumber(c)).toBe(3);
    c.t = 1.5;
    expect(countdownNumber(c)).toBe(2);
    c.t = 2.5;
    expect(countdownNumber(c)).toBe(1);
    c.go = true;
    expect(countdownNumber(c)).toBe(0);
  });
});

describe('ranking', () => {
  const mk = (progress: number, finished = false, finishOrder = 0) => ({ progress, finished, finishOrder, rank: 0 });
  it('orders by progress across the start line', () => {
    // A kart that has just crossed the line (480+3) is ahead of one at 470.
    const k = [mk(470), mk(483), mk(-6)];
    computeRanks(k);
    expect(k.map((x) => x.rank)).toEqual([2, 1, 3]);
  });
  it('finished karts rank first by finish order', () => {
    const k = [mk(1500), mk(1440, true, 2), mk(1440, true, 1)];
    computeRanks(k);
    expect(k.map((x) => x.rank)).toEqual([3, 2, 1]);
  });
});

describe('pause clock', () => {
  it('freezes while paused', () => {
    const c = new RaceClock();
    c.tick(1);
    c.paused = true;
    c.tick(5);
    expect(c.elapsed).toBe(1);
    c.paused = false;
    c.tick(0.5);
    expect(c.elapsed).toBe(1.5);
  });
});

describe('wrong way', () => {
  it('accumulates only while moving backwards', () => {
    let t = updateWrongWay(0, -10, 0.6);
    t = updateWrongWay(t, -10, 0.6);
    expect(t).toBeGreaterThanOrEqual(1);
    expect(updateWrongWay(t, 5, 0.1)).toBe(0);
  });
});

describe('camera math', () => {
  it('never goes below ground', () => {
    expect(clampCameraY(-3)).toBe(CAM_MIN_Y);
    expect(clampCameraY(5)).toBe(5);
  });
  it('distance and fov grow with speed and boost', () => {
    expect(chaseDistance(30, 1, 0)).toBeGreaterThan(chaseDistance(0, 0, 0));
    expect(chaseDistance(0, 0, 0)).toBeCloseTo(8.5);
    expect(chaseFov(0, 0)).toBe(62);
    expect(chaseFov(41.4, 1)).toBeCloseTo(82);
  });
  it('rig keeps distance and height over a drive', () => {
    const rig = new CameraRig();
    const cam = {
      position: { set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; }, x: 0, y: 0, z: 0 },
      lookAt() {}, updateProjectionMatrix() {}, fov: 62,
    };
    const k = { x: 0, z: 0, h: 0, vx: 0, vz: 0, speed: 0, boost: 0, drifting: 0 };
    rig.snap(k);
    for (let i = 0; i < 300; i++) {
      k.h += 0.05;
      k.vx = Math.sin(k.h) * 30;
      k.vz = Math.cos(k.h) * 30;
      k.x += k.vx / 60;
      k.z += k.vz / 60;
      k.speed = 30;
      k.boost = i % 120 < 60 ? 1 : 0;
      rig.update(cam as never, k, 1 / 60, 'chase', false);
      expect(cam.position.y).toBeGreaterThanOrEqual(CAM_MIN_Y);
      expect(Math.hypot(cam.position.x - k.x, cam.position.z - k.z)).toBeGreaterThanOrEqual(5 - 1e-6);
    }
  });
});

describe('keys', () => {
  it('maps every listed key', () => {
    const expected: Record<string, string> = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
      Space: 'drift', ShiftLeft: 'drift', KeyE: 'item', KeyX: 'item', Enter: 'item', ControlLeft: 'item', KeyR: 'reset',
      Escape: 'pause', KeyP: 'pause', KeyM: 'mute',
    };
    for (const [k, a] of Object.entries(expected)) expect(actionForKey(k)).toBe(a);
    expect(actionForKey('KeyZ')).toBeNull();
  });
});

describe('race flow', () => {
  for (const def of TRACKS) {
    it(`full 3 lap race on ${def.id} reaches results with six karts`, () => {
      const race = new Race(sampleTrack(def.points), 0x3b82f6);
      const events: RaceEvent[] = [];
      race.onEvent = (e) => events.push(e);
      expect(race.karts.length).toBe(6);
      expect(race.karts[3].isPlayer).toBe(true);
      expect(race.player.rank).toBe(4);
      race.playerAuto = true;
      race.begin(3);
      const inp = createInput();
      let t = 0;
      while (race.phase !== 'results' && t < 400) {
        race.update(1 / 60, inp, false);
        t += 1 / 60;
      }
      expect(race.phase).toBe('results');
      expect(race.results.length).toBe(6);
      expect(new Set(race.results.map((k) => k.name)).size).toBe(6);
      expect(race.player.finished).toBe(true);
      expect(events).toContain('go');
      expect(events).toContain('finish');
      expect(events.filter((e) => e === 'lap').length).toBe(3);
      expect(race.player.bestLap).toBeLessThan(Infinity);
      // Under 3 minutes of race clock
      expect(race.player.finishTime).toBeLessThan(180);
    });
  }

  it('pause freezes the race clock and the karts', () => {
    const race = new Race(sampleTrack(TRACKS[0].points), 0xe8423c);
    race.playerAuto = true;
    race.begin(3);
    const inp = createInput();
    for (let i = 0; i < 60 * 8; i++) race.update(1 / 60, inp, false);
    expect(race.phase).toBe('race');
    const before = race.clock.elapsed;
    const x = race.karts[0].state.x;
    race.setPaused(true);
    for (let i = 0; i < 120; i++) race.update(1 / 60, inp, false);
    expect(race.clock.elapsed).toBe(before);
    expect(race.karts[0].state.x).toBe(x);
    race.setPaused(false);
    race.update(1 / 60, inp, false);
    expect(race.clock.elapsed).toBeGreaterThan(before);
  });

  it('cannot pause in the menu', () => {
    const race = new Race(sampleTrack(TRACKS[0].points), 0xe8423c);
    race.setPaused(true);
    expect(race.paused).toBe(false);
  });

  it('early gas stalls the player, gas in the window gives a rocket start', () => {
    const run = (gasAt: (t: number) => boolean) => {
      const race = new Race(sampleTrack(TRACKS[0].points), 0xe8423c);
      const events: RaceEvent[] = [];
      race.onEvent = (e) => events.push(e);
      race.begin(3);
      const inp = createInput();
      for (let i = 0; i < 60 * 6 && race.phase !== 'race'; i++) {
        inp.gas = gasAt(race.countdown.t);
        race.update(1 / 60, inp, false);
      }
      return events;
    };
    expect(run((t) => t > 0.5)).toContain('stall');
    expect(run((t) => t > 2.5)).toContain('rocket');
  });

  it('holding reset puts the player on the centreline with protection', () => {
    const race = new Race(sampleTrack(TRACKS[0].points), 0xe8423c);
    race.begin(3);
    const inp = createInput();
    inp.gas = true;
    for (let i = 0; i < 60 * 8; i++) race.update(1 / 60, inp, false);
    race.player.state.x += 12;
    race.player.state.h += 1;
    for (let i = 0; i < 60 * 1.2; i++) race.update(1 / 60, inp, true);
    expect(race.player.state.protection).toBeGreaterThan(0);
    expect(Math.abs(race.player.loc.offset)).toBeLessThan(2.5);
  });

  it('grid sits behind the line so crossing it first counts lap zero', () => {
    const t = sampleTrack(TRACKS[0].points);
    const race = new Race(t, 0xe8423c);
    race.begin(3);
    expect(race.player.loc.laps).toBe(-1);
  });
});

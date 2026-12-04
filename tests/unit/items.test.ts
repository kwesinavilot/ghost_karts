import { describe, expect, it } from 'vitest';
import { nextRandom } from '../../src/ai';
import {
  ITEM_BOX_RESPAWN, ITEM_ROULETTE_TIME, OIL_LIFE, OIL_SPIN, PAD_BOOST, PAD_COOLDOWN, SHELL_LIFE, SHELL_SPIN, SPIN_PROTECTION, TURBO_BOOST,
} from '../../src/constants';
import { ItemSystem, createItemSlot, rollItem, type ItemEvent, type ItemKart } from '../../src/items';
import { createLocator, locate } from '../../src/kart/locate';
import { createInput, createKartState, step } from '../../src/kart/physics';
import { Race } from '../../src/race';
import { TRACKS } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';

const def = TRACKS[0];
const t = sampleTrack(def.points);
const dt = 1 / 60;

function kartAt(sample: number, offset = 0, isPlayer = false): ItemKart {
  const s = createKartState();
  s.x = t.px[sample] + t.rx[sample] * offset;
  s.z = t.pz[sample] + t.rz[sample] * offset;
  s.h = Math.atan2(t.fx[sample], t.fz[sample]);
  const loc = createLocator(sample);
  locate(t, loc, s.x, s.z);
  return { state: s, loc, rank: 2, isPlayer, item: createItemSlot(def.pads.length) };
}

function setup(karts: ItemKart[]) {
  const sys = new ItemSystem(t, def, karts, 7);
  const events: [ItemEvent, ItemKart][] = [];
  sys.onEvent = (e, k) => events.push([e, k]);
  return { sys, events };
}

function run(sys: ItemSystem, karts: ItemKart[], seconds: number, drive = false) {
  const inp = createInput();
  for (let f = 0; f < seconds * 60; f++) {
    if (drive) for (const k of karts) step(k.state, inp, false, dt);
    for (const k of karts) locate(t, k.loc, k.state.x, k.state.z);
    sys.update(dt);
  }
}

describe('item odds', () => {
  function tally(rank: number) {
    const c = { turbo: 0, shell: 0, oil: 0, none: 0 };
    const g = { rng: 11 };
    const n = 20000;
    for (let i = 0; i < n; i++) c[rollItem(rank, nextRandom(g))]++;
    return { turbo: c.turbo / n, shell: c.shell / n, oil: c.oil / n };
  }
  it('1st: turbo 40%, shell 10%, oil 50%', () => {
    const o = tally(1);
    expect(o.turbo).toBeCloseTo(0.4, 1);
    expect(o.shell).toBeCloseTo(0.1, 1);
    expect(o.oil).toBeCloseTo(0.5, 1);
  });
  it('2nd to 6th: turbo 40%, shell 50%, oil 10%', () => {
    for (const r of [2, 6]) {
      const o = tally(r);
      expect(o.turbo).toBeCloseTo(0.4, 1);
      expect(o.shell).toBeCloseTo(0.5, 1);
      expect(o.oil).toBeCloseTo(0.1, 1);
    }
  });
  it('exact thresholds', () => {
    expect(rollItem(1, 0.39)).toBe('turbo');
    expect(rollItem(1, 0.45)).toBe('shell');
    expect(rollItem(1, 0.55)).toBe('oil');
    expect(rollItem(3, 0.85)).toBe('shell');
    expect(rollItem(3, 0.95)).toBe('oil');
  });
});

describe('item boxes and roulette', () => {
  for (const isPlayer of [true, false]) {
    it(`pickup starts a 1.2 s roulette, one item held, box respawns after 4 s (${isPlayer ? 'player' : 'AI'})`, () => {
      const set = def.itemSets[0];
      const k = kartAt(set, 0, isPlayer);
      const { sys, events } = setup([k]);
      sys.update(dt);
      expect(events.map((e) => e[0])).toContain('pickup');
      expect(k.item.roulette).toBeCloseTo(ITEM_ROULETTE_TIME, 5);
      expect(sys.use(k)).toBe(false);
      run(sys, [k], ITEM_ROULETTE_TIME - 0.1);
      expect(k.item.held).toBe('none');
      run(sys, [k], 0.2);
      expect(k.item.held).not.toBe('none');
      const held = k.item.held;
      // Cannot collect another while holding: move to the next box
      const box = sys.boxes[2];
      k.state.x = box.x;
      k.state.z = box.z;
      sys.update(dt);
      expect(k.item.held).toBe(held);
      expect(sys.boxTimer[2]).toBe(0);
      // The first box comes back after 4 s
      const used = sys.boxTimer.findIndex((v) => v > 0);
      expect(used).toBeGreaterThanOrEqual(0);
      k.state.x = 9999;
      run(sys, [k], ITEM_BOX_RESPAWN);
      expect(sys.boxTimer[used]).toBe(0);
    });
  }
});

describe('items in use', () => {
  for (const isPlayer of [true, false]) {
    it(`turbo gives a 1.6 s boost (${isPlayer ? 'player' : 'AI'})`, () => {
      const k = kartAt(100, 0, isPlayer);
      const { sys } = setup([k]);
      k.item.held = 'turbo';
      expect(sys.use(k)).toBe(true);
      expect(k.state.boost).toBeCloseTo(TURBO_BOOST, 6);
      expect(k.item.held).toBe('none');
    });

    it(`shell homes on the kart ahead and spins it out for 1.1 s (${isPlayer ? 'player' : 'AI'} fires)`, () => {
      const shooter = kartAt(100, 0, isPlayer);
      const target = kartAt(110, 3, !isPlayer);
      const { sys, events } = setup([shooter, target]);
      shooter.item.held = 'shell';
      sys.use(shooter);
      run(sys, [shooter, target], 1);
      expect(events.some((e) => e[0] === 'incoming' && e[1] === target)).toBe(true);
      expect(events.some((e) => e[0] === 'hit' && e[1] === target)).toBe(true);
      expect(shooter.state.spin).toBe(0);
      expect(target.state.spin).toBeGreaterThan(SHELL_SPIN - 1.05);
      expect(target.state.spinDuration).toBeCloseTo(SHELL_SPIN, 6);
      expect(sys.shells.every((s) => !s.active)).toBe(true);
    });

    it(`oil drops 3 behind and spins the first unprotected kart for 0.9 s (${isPlayer ? 'player' : 'AI'})`, () => {
      const dropper = kartAt(100, 0, isPlayer);
      const victim = kartAt(80, 0, !isPlayer);
      const { sys, events } = setup([dropper, victim]);
      dropper.item.held = 'oil';
      sys.use(dropper);
      const oil = sys.oils.find((o) => o.active)!;
      expect(Math.hypot(oil.x - dropper.state.x, oil.z - dropper.state.z)).toBeCloseTo(3, 5);
      victim.state.x = oil.x;
      victim.state.z = oil.z;
      sys.update(dt);
      expect(victim.state.spinDuration).toBeCloseTo(OIL_SPIN, 6);
      expect(events.some((e) => e[0] === 'hit' && e[1] === victim)).toBe(true);
      expect(oil.active).toBe(false);
    });
  }

  it('shell without a target follows the track and expires after 7 s', () => {
    const k = kartAt(100);
    const { sys } = setup([k]);
    k.item.held = 'shell';
    sys.use(k);
    let maxOff = 0;
    for (let f = 0; f < (SHELL_LIFE - 0.1) * 60; f++) {
      sys.update(dt);
      const sh = sys.shells[0];
      if (!sh.active) break;
      maxOff = Math.max(maxOff, Math.abs(sh.loc.offset));
    }
    expect(sys.shells[0].active).toBe(true);
    expect(maxOff).toBeLessThan(12);
    run(sys, [k], 0.2);
    expect(sys.shells[0].active).toBe(false);
  });

  it('shell does not hit its owner in the first 0.15 s', () => {
    const k = kartAt(100);
    const { sys } = setup([k]);
    k.item.held = 'shell';
    sys.use(k);
    sys.shells[0].x = k.state.x;
    sys.shells[0].z = k.state.z;
    sys.shells[0].h = k.state.h + Math.PI;
    sys.update(dt);
    expect(k.state.spin).toBe(0);
  });

  it('oil expires after 20 s', () => {
    const k = kartAt(100);
    const { sys } = setup([k]);
    k.item.held = 'oil';
    sys.use(k);
    k.state.x = 9999;
    run(sys, [k], OIL_LIFE + 0.1);
    expect(sys.oils.every((o) => !o.active)).toBe(true);
  });

  it('protected karts are not hit again for 1.4 s after a spin', () => {
    const k = kartAt(100);
    const other = kartAt(200);
    const { sys } = setup([k, other]);
    other.item.held = 'oil';
    sys.use(other);
    const oil = sys.oils.find((o) => o.active)!;
    k.state.spin = 0;
    k.state.protection = SPIN_PROTECTION;
    k.state.x = oil.x;
    k.state.z = oil.z;
    sys.update(dt);
    expect(k.state.spin).toBe(0);
    expect(oil.active).toBe(true);
  });
});

describe('boost pads', () => {
  for (const isPlayer of [true, false]) {
    it(`give 1.2 s boost at most once per 0.5 s (${isPlayer ? 'player' : 'AI'})`, () => {
      const k = kartAt(def.pads[0].sample, def.pads[0].offset, isPlayer);
      const { sys, events } = setup([k]);
      sys.update(dt);
      expect(k.state.boost).toBeCloseTo(PAD_BOOST, 6);
      k.state.boost = 0;
      run(sys, [k], PAD_COOLDOWN - 0.05);
      expect(k.state.boost).toBe(0);
      run(sys, [k], 0.1);
      expect(k.state.boost).toBeGreaterThan(0);
      expect(events.filter((e) => e[0] === 'pad').length).toBe(2);
    });
  }
});

describe('no stuck karts', () => {
  it('random item sequences never leave a kart stuck or spinning forever', () => {
    for (const d of TRACKS) {
      for (let seed = 1; seed <= 3; seed++) {
        const race = new Race(sampleTrack(d.points), 0xffffff, d, seed);
        race.playerAuto = true;
        race.begin(3);
        const idle = createInput();
        const g = { rng: seed * 99 };
        let spinRun = new Array<number>(6).fill(0);
        let maxSpin = 0;
        for (let f = 0; f < 60 * 240 && race.phase !== 'results'; f++) {
          // Hand out extra items at random to stress the system
          if (f % 30 === 0) {
            const k = race.karts[Math.floor(nextRandom(g) * 6)];
            if (k.item.held === 'none' && k.item.roulette === 0) k.item.held = rollItem(k.rank, nextRandom(g));
          }
          race.update(1 / 60, idle, false);
          spinRun = spinRun.map((v, i) => (race.karts[i].state.spin > 0 ? v + 1 / 60 : 0));
          maxSpin = Math.max(maxSpin, ...spinRun);
        }
        expect(race.phase, `${d.id} seed ${seed}`).toBe('results');
        for (const k of race.karts) expect(k.finished, `${k.name} ${d.id} ${seed}`).toBe(true);
        expect(maxSpin).toBeLessThanOrEqual(1.1 + 1 / 60 + 1e-6);
        expect(race.items.shells.every((s) => !s.active || s.age <= SHELL_LIFE)).toBe(true);
      }
    }
  });
});

describe('player pickup through the real race loop', () => {
  it('a kart that took a box a moment ago does not empty it for the player', () => {
    const set = def.itemSets[0];
    const ai = kartAt(set, 0, false);
    const player = kartAt(set, 0, true);
    const { sys } = setup([player, ai]);
    ai.state.x += 0.5;
    sys.boxTimer.fill(0);
    // AI is at the box first, player arrives 0.5 s later
    const aiOnly = new ItemSystem(t, def, [ai, player], 7);
    player.state.x += 1000;
    aiOnly.update(dt);
    expect(ai.item.roulette).toBeGreaterThan(0);
    player.state.x -= 1000;
    for (let f = 0; f < 30; f++) aiOnly.update(dt);
    expect(player.item.roulette).toBeGreaterThan(0);
  });

  for (const d of TRACKS) {
    for (const frame of [1 / 60, 1 / 30]) {
      it(`${d.id}: player gets a roulette, then an item, at every box set it enters empty handed (dt ${frame.toFixed(3)})`, () => {
        const race = new Race(sampleTrack(d.points), 0xffffff, d, 3);
        race.playerAuto = true;
        race.begin(3);
        const idle = createInput();
        const p = race.player;
        let entered = 0;
        let rolled = 0;
        let resolved = 0;
        const inside = new Array<boolean>(race.items.boxes.length).fill(false);
        let waiting = false;
        for (let f = 0; f < 120 / frame && race.phase !== 'results'; f++) {
          const wasEmpty = p.item.held === 'none' && p.item.roulette === 0;
          race.update(frame, idle, false);
          if (race.phase !== 'race') continue;
          if (waiting && p.item.roulette === 0 && p.item.held !== 'none') {
            resolved++;
            waiting = false;
          }
          race.items.boxes.forEach((b, j) => {
            const near = Math.hypot(p.state.x - b.x, p.state.z - b.z) <= 2.6;
            if (near && !inside[j] && wasEmpty) {
              entered++;
              if (p.item.roulette > 0) {
                rolled++;
                waiting = true;
              }
            }
            inside[j] = near;
          });
        }
        expect(entered).toBeGreaterThanOrEqual(3);
        expect(rolled).toBe(entered);
        expect(resolved).toBeGreaterThanOrEqual(rolled - 1);
      });
    }
  }
});

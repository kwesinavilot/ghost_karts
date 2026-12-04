import { describe, expect, it } from 'vitest';
import { KART_COLLISION_SPEED_LOSS, KART_RADIUS } from '../../src/constants';
import { collidePair } from '../../src/kart/collide';
import { createInput, createKartState } from '../../src/kart/physics';
import { Race } from '../../src/race';
import { TRACKS } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';

describe('kart to kart contact', () => {
  it('pushes both apart and costs each 5% speed', () => {
    const a = createKartState();
    const b = createKartState();
    a.x = 0;
    b.x = 2;
    a.vx = 10;
    a.vz = 20;
    b.vx = -10;
    b.vz = 20;
    expect(collidePair(a, b)).toBe(true);
    expect(b.x - a.x).toBeCloseTo(KART_RADIUS * 2, 6);
    // Closing speed removed, forward speed reduced by 5%
    expect(a.vx).toBeLessThanOrEqual(b.vx + 1e-9);
    expect(a.vz).toBeCloseTo(20 * (1 - KART_COLLISION_SPEED_LOSS), 6);
    expect(b.vz).toBeCloseTo(20 * (1 - KART_COLLISION_SPEED_LOSS), 6);
  });
  it('ignores karts that do not touch', () => {
    const a = createKartState();
    const b = createKartState();
    b.x = KART_RADIUS * 2 + 0.01;
    expect(collidePair(a, b)).toBe(false);
  });
  it('separates karts on the same spot', () => {
    const a = createKartState();
    const b = createKartState();
    collidePair(a, b);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(KART_RADIUS * 2, 6);
  });
  it('karts never overlap by more than 0.3 units during a race', () => {
    for (const def of TRACKS) {
      const race = new Race(sampleTrack(def.points), 0xffffff, def, 5);
      race.playerAuto = true;
      race.begin(1);
      const idle = createInput();
      let worst = 0;
      for (let f = 0; f < 60 * 70 && race.phase !== 'results'; f++) {
        race.update(1 / 60, idle, false);
        for (let i = 0; i < race.karts.length; i++) {
          for (let j = i + 1; j < race.karts.length; j++) {
            const a = race.karts[i].state;
            const b = race.karts[j].state;
            const o = KART_RADIUS * 2 - Math.hypot(a.x - b.x, a.z - b.z);
            if (o > worst) worst = o;
          }
        }
      }
      expect(worst, def.id).toBeLessThanOrEqual(0.3);
    }
  });
});

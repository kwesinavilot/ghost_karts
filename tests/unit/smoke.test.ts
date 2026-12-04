import { describe, expect, it } from 'vitest';
import { MAX_DELTA, TOP_SPEED } from '../../src/constants';

describe('constants', () => {
  it('has sane values', () => {
    expect(TOP_SPEED).toBe(30);
    expect(MAX_DELTA).toBeCloseTo(1 / 30);
  });
});

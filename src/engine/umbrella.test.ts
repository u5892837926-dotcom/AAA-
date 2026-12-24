import { describe, it, expect } from 'vitest';
import { stepUmbrella, umbrellaPose } from './umbrella';

describe('umbrella actions', () => {
  it('draws from the hip, lifts the folded umbrella and centres the open canopy', () => {
    expect(umbrellaPose(0).radius).toBe(0);
    expect(umbrellaPose(0.4).fan).toBe(0);
    expect(umbrellaPose(0.4).tipY).toBeLessThan(-20);
    const open = umbrellaPose(1);
    expect(open.tipX).toBe(0);
    expect(open.radius).toBeGreaterThan(14);
    expect(open.tipY + open.depth).toBeLessThan(-36);
    expect(open.handY).toBe(-18);
  });
  it('clamps at either end and reverses mid-gesture without a jump', () => {
    const half = stepUmbrella(0, true, 0.43);
    expect(half).toBeCloseTo(0.5);
    expect(stepUmbrella(half, false, 0.01)).toBeCloseTo(0.484375);
    expect(stepUmbrella(half, false, 0.35)).toBe(0);
    expect(stepUmbrella(half, true, 0.5)).toBe(1);
  });
});

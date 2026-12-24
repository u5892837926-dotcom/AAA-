import { describe, expect, it } from 'vitest';
import { arm, lampFalloff, lampRay } from './streetLamp';

describe('streetlamp projection', () => {
  it('peaks at the pole and leaves a gap between neighbouring pools', () => {
    for (const wet of [false, true]) {
      expect(lampFalloff(0, 0, wet)).toBe(1);
      expect(lampFalloff(60, 0, wet)).toBeGreaterThan(lampFalloff(120, 0, wet));
      expect(lampFalloff(120, 0, wet)).toBeGreaterThan(0);
      for (let y = -100; y <= 100; y++) {
        expect(lampFalloff(180, y, wet)).toBe(0);
        expect(lampFalloff(-180, y, wet)).toBe(0);
      }
    }
  });

  it('follows the street perspective and reaches farther in rain', () => {
    const x = 0.36 * 80, y = 0.62 * 80;
    expect(lampFalloff(x, y, false)).toBeGreaterThan(lampFalloff(-x, y, false));
    expect(lampFalloff(x, y, true)).toBeGreaterThan(lampFalloff(x, y, false));
    expect(lampFalloff(x, y, true)).toBe(lampFalloff(-x, -y, true));
  });

  it('casts away from the overhanging bulb on both sides of the pole', () => {
    const pole = lampRay(0, 0, 70);
    expect(pole.dx).toBeGreaterThan(0);
    expect(pole.dy).toBe(0);
    expect(lampRay(-arm - 15, 0, 36).dx).toBeLessThan(0);
    expect(lampRay(-arm, 15, 36).dy).toBeGreaterThan(0);
    expect(lampRay(-arm, -15, 36).dy).toBeLessThan(0);
  });
});

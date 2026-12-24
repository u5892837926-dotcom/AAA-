import { describe, expect, it } from 'vitest';
import { arm, lampFalloff, lampRay, poleY, surfaceLight } from './streetLamp';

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
    const x = 0.36 * 80,
      y = 0.62 * 80;
    expect(lampFalloff(x, y, false)).toBeGreaterThan(lampFalloff(-x, y, false));
    expect(lampFalloff(x, y, true)).toBeGreaterThan(lampFalloff(x, y, false));
    expect(lampFalloff(x, y, true)).toBe(lampFalloff(-x, -y, true));
  });

  it('moves the lit face smoothly across the bulb, independently of walking direction', () => {
    const bulb = 120 - arm;
    const side = (x: number) => surfaceLight(x, poleY, 120, false).side;
    expect(side(bulb - 20)).toBeGreaterThan(0.8);
    expect(side(bulb + 20)).toBeLessThan(-0.8);
    expect(side(bulb)).toBe(0);
    expect(Math.abs(side(bulb - 0.01) - side(bulb + 0.01))).toBeLessThan(0.003);
  });

  it('fades from the centre to darkness on either side, dry and wet', () => {
    for (const wet of [false, true]) {
      for (const sign of [-1, 1]) {
        let previous = 1;
        for (let offset = 1; offset <= 180; offset++) {
          const { strength } = surfaceLight(
            120 + sign * offset,
            poleY,
            120,
            wet,
          );
          expect(strength).toBeLessThanOrEqual(previous);
          expect(previous - strength).toBeLessThan(0.02);
          previous = strength;
        }
        expect(previous).toBe(0);
      }
    }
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

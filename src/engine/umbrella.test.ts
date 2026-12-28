import { describe, it, expect } from 'vitest';
import {
  createStaggeredUmbrella,
  stepStaggeredUmbrella,
  stepUmbrella,
  umbrellaPose,
  heldUmbrella,
} from './umbrella';

describe('umbrella actions', () => {
  it('draws from the hip, lifts the folded umbrella and centres the open canopy', () => {
    expect(umbrellaPose(0).radius).toBe(0);
    expect(umbrellaPose(0.4).fan).toBe(0);
    expect(umbrellaPose(0.4).tipY).toBeLessThan(-20);
    const open = umbrellaPose(1);
    expect(open.handX).toBe(open.tipX);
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

  it('staggers opening and folding delays independently across NPCs', () => {
    let a = createStaggeredUmbrella(false);
    let b = createStaggeredUmbrella(false);

    a = stepStaggeredUmbrella(a, true, 0.25, () => 0.1);
    b = stepStaggeredUmbrella(b, true, 0.25, () => 0.9);
    expect(a.progress).toBeGreaterThan(0);
    expect(b.progress).toBe(0);

    a = stepStaggeredUmbrella(a, true, 1.0, () => 0.1);
    b = stepStaggeredUmbrella(b, true, 1.0, () => 0.9);
    expect(a.progress).toBe(1);
    expect(b.progress).toBeGreaterThan(0);
    expect(b.progress).toBeLessThan(1);

    // Finish opening b, then rain stops with staggered fold delays
    b = stepStaggeredUmbrella(b, true, 1.0, () => 0.9);
    expect(b.progress).toBe(1);
    a = stepStaggeredUmbrella(a, false, 0.3, () => 0.05);
    b = stepStaggeredUmbrella(b, false, 0.3, () => 0.8);
    expect(a.progress).toBeLessThan(1);
    expect(b.progress).toBe(1);
  });

  it('reverses mid-gesture without delay when weather flips again', () => {
    let s = createStaggeredUmbrella(false);
    s = stepStaggeredUmbrella(s, true, 0.53, () => 0.1);
    const before = s.progress;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(1);

    s = stepStaggeredUmbrella(s, false, 0.05, () => 1.5);
    expect(s.delay).toBe(0);
    expect(s.progress).toBeLessThan(before);
    expect(s.progress).toBeGreaterThan(0);
  });
});

it('anchors the grip to each facing and gait column without swinging the open canopy', () => {
  for (const facing of ['down','up','left','right'] as const) {
    const idle = heldUmbrella(1, facing);
    for (let column = 0; column <= 8; column++) {
      const pose = heldUmbrella(1, facing, column);
      expect(pose.tipX).toBe(idle.tipX);
      expect(pose.handY).toBeGreaterThanOrEqual(-14);
      expect(heldUmbrella(.4, facing, column).handX).toBe(pose.handX);
    }
  }
  expect(heldUmbrella(1,'down',0,30 / 1.15).handX * 1.15).toBeCloseTo(-7.5);
  expect(heldUmbrella(1,'up').handX).toBe(6);
});

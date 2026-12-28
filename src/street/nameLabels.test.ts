import { describe, expect, it } from 'vitest';
import { actorLabelTop, layoutNearbyLabels, type NearbyLabelBox } from './nameLabels';

function assertNoOverlap(labels: readonly NearbyLabelBox[]) {
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i];
      const b = labels[j];
      const sepX = Math.abs(a.x - b.x) >= (a.width + b.width) / 2;
      const sepY = Math.abs(a.y - b.y) >= (a.height + b.height) / 2;
      expect(sepX || sepY, `${a.name} overlaps ${b.name}`).toBe(true);
    }
  }
}

describe('layoutNearbyLabels', () => {
  it('preserves single NPC placement, hero offset, and sizes 2-char vs 3-char names', () => {
    const far = layoutNearbyLabels([{ name: '阿杰', x: 140, y: 120 }], 100);
    expect(far).toEqual([{ name: '阿杰', x: 140, y: 120, width: 52, height: 19 }]);

    const nearLeft = layoutNearbyLabels([{ name: '阿杰', x: 90, y: 120 }], 100);
    expect(nearLeft[0].x).toBe(65);
    expect(nearLeft[0].width).toBe(52);

    const nearRight = layoutNearbyLabels([{ name: '刘站长', x: 110, y: 120 }], 100);
    expect(nearRight[0].x).toBe(135);
    expect(nearRight[0].width).toBe(56);
  });

  it('separates two overlapping NPC labels like 阿杰 and 王婶 near the crosswalk', () => {
    const labels = layoutNearbyLabels(
      [
        { name: '阿杰', x: 260, y: 120 },
        { name: '王婶', x: 274, y: 122 },
      ],
      248,
    );
    expect(labels).toHaveLength(2);
    assertNoOverlap(labels);
  });

  it('nudges two slightly overlapping labels side-by-side when within shift cap', () => {
    const labels = layoutNearbyLabels(
      [
        { name: '小叶', x: 200, y: 120 },
        { name: '阿芳', x: 245, y: 120 },
      ],
      100,
    );
    expect(labels).toHaveLength(2);
    assertNoOverlap(labels);
    expect(labels[0].y).toBe(labels[1].y);
    expect(labels[1].x - labels[0].x).toBeCloseTo(58);
  });

  it('stacks 3+ clustered labels vertically with deterministic left-to-right ordering', () => {
    const a = layoutNearbyLabels(
      [
        { name: '林伯', x: 180, y: 120 },
        { name: '周姐', x: 180, y: 120 },
        { name: '阿杰', x: 180, y: 120 },
        { name: '王婶', x: 182, y: 120 },
      ],
      180,
    );
    const b = layoutNearbyLabels(
      [
        { name: '王婶', x: 182, y: 120 },
        { name: '阿杰', x: 180, y: 120 },
        { name: '林伯', x: 180, y: 120 },
        { name: '周姐', x: 180, y: 120 },
      ],
      180,
    );
    expect(a).toEqual(b);
    expect(a).toHaveLength(4);
    assertNoOverlap(a);
  });

  it('handles umbrella height offsets cleanly without overlap', () => {
    const labels = layoutNearbyLabels(
      [
        { name: '陈先生', x: 200, y: 106 },
        { name: '沈姨', x: 210, y: 120 },
      ],
      100,
    );
    expect(labels).toHaveLength(2);
    assertNoOverlap(labels);
  });
});

it('keeps the entire nameplate above the scaled head and raised umbrella', () => {
  expect(actorLabelTop(100, 0, 1.15) + 19).toBeLessThanOrEqual(100 - 36 * 1.15 - 4);
  expect(actorLabelTop(100, 1, 1.15) + 19).toBeLessThanOrEqual(100 - 50 * 1.15 - 4);
  expect(actorLabelTop(100, 0.65, 1.15)).toBeLessThan(actorLabelTop(100, 0, 1.15));
});

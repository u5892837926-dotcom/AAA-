import { umbrellaPose } from '../engine/umbrella';

export type NearbyLabelInput = {
  name: string;
  x: number;
  y: number;
};

export type NearbyLabelBox = {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const LABEL_H = 19;
const GAP_X = 6;
const GAP_Y = 4;
const MIN_W = 52;
const MAX_H_SHIFT = 28;

// Screen-space y in projected world units. Allow for the umbrella ferrule
// and the current opening/folding pose, even after the rain has stopped.
export function actorLabelTop(footY: number, progress: number, scale = 1) {
  const top = progress > 0 ? Math.max(36, 2 - umbrellaPose(progress).tipY) : 36;
  return footY - Math.ceil(top * scale) - GAP_Y - LABEL_H;
}

function overlaps(
  a: { x: number; y: number; width: number },
  b: { x: number; y: number; width: number },
): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 + GAP_X &&
    Math.abs(a.y - b.y) < LABEL_H + GAP_Y
  );
}

/**
 * Lay out NPC floating nameplates near the hero so labels never overlap.
 * Single labels preserve the original placement; crowded labels nudge slightly
 * sideways (within MAX_H_SHIFT) or stack upward cleanly above the heads.
 */
export function layoutNearbyLabels(
  items: readonly NearbyLabelInput[],
  heroX: number,
): NearbyLabelBox[] {
  const candidates = items
    .map((item) => {
      const width = Math.max(MIN_W, item.name.length * 14 + 14);
      const u = Math.abs(item.x - heroX) < 25 ? item.x + (item.x < heroX ? -25 : 25) : item.x;
      return {
        name: item.name,
        anchorX: item.x,
        x: u,
        y: item.y,
        width,
        height: LABEL_H,
      };
    })
    .sort((a, b) => a.anchorX - b.anchorX || a.y - b.y || a.name.localeCompare(b.name));

  const placed: NearbyLabelBox[] = [];

  for (const cand of candidates) {
    let x = cand.x;
    let y = cand.y;
    const width = cand.width;

    const initialHits = placed.filter((p) => overlaps({ x, y, width }, p));
    if (initialHits.length > 0) {
      const rightmost = Math.max(...initialHits.map((h) => h.x + h.width / 2));
      const nudgedX = rightmost + GAP_X + width / 2;
      if (
        Math.abs(nudgedX - cand.anchorX) <= MAX_H_SHIFT &&
        !placed.some((p) => overlaps({ x: nudgedX, y, width }, p))
      ) {
        x = nudgedX;
      } else {
        let colliding = initialHits;
        while (colliding.length > 0) {
          y = Math.min(...colliding.map((c) => c.y)) - (LABEL_H + GAP_Y);
          colliding = placed.filter((p) => overlaps({ x, y, width }, p));
        }
      }
    }

    placed.push({ name: cand.name, x, y, width, height: LABEL_H });
  }

  return placed;
}

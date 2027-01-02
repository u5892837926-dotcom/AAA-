// Only the room renderer owns this clock. Discard suspended-tab gaps.
export function advanceWalk(elapsed: number, delta: number, paused: boolean) {
  return paused || !(delta > 0 && delta < 0.5) ? elapsed : elapsed + delta;
}

// Coordinates use the existing room floor grid. Both lanes stay clear of
// entrances and fixed jobs. End pauses double as time to look at the fixtures.
export const lanes = {
  delivery_hub: { left: 16, right: 27, y: 26, travel: 2.2, dwell: 1.4 },
  upscale_residence: { left: 49, right: 64, y: 32, travel: 3, dwell: 1.8 },
  // The back passage between the noticeboard and the games table.
  low_residence: { left: 54, right: 68, y: 23, travel: 2.8, dwell: 1.7 },
  // Opposite ends of the open apron, outside the central entrance aisle.
  park: { left: 63, right: 78, y: 76, travel: 3.4, dwell: 2.1 },
  stadium: { left: 21, right: 37, y: 81, travel: 2.8, dwell: 1.3 },
  // Between the dispatch window and the pond, north of the entry aisle.
  dock_suburb: { left: 46, right: 56, y: 48, travel: 1.9, dwell: 1.6 },
  commercial_street: { left: 65, right: 80, y: 78, travel: 3.2, dwell: 1.8 },
  waste_yard: { left: 60, right: 76, y: 57, travel: 3.1, dwell: 1.6 },
  // Inspect the outbound end of the belt, leaving the work prompt and crates clear.
  industrial_park: { left: 50, right: 60, y: 47, travel: 2.1, dwell: 1.7 },
  // Stage right, beyond the presenter and the approach to the mixing desk.
  city_plaza: { left: 82, right: 90, y: 40, travel: 1.8, dwell: 1.8 },
  // Clear aisle between the two booths, north of the night driver prompt.
  bar: { left: 52, right: 60, y: 55, travel: 1.7, dwell: 2.3 },
} as const;

type Lane = { left: number; right: number; y: number; travel: number; dwell: number };

export function laneFor(id: string) {
  return Object.prototype.hasOwnProperty.call(lanes, id) ? lanes[id as keyof typeof lanes] : undefined;
}

// Phase is derived from active seconds, never a per-frame displacement.
export function laneOffset(lane: Lane, seconds: number) {
  const leg = lane.travel + lane.dwell;
  const phase = Math.max(0, seconds) % (leg * 2);
  const outbound = phase < leg;
  const time = outbound ? phase : phase - leg;
  const distance = Math.min(1, time / lane.travel) * (lane.right - lane.left);
  return { x: outbound ? lane.right - distance : lane.left + distance,
    y: lane.y, distance, moving: time < lane.travel,
    facing: outbound ? 'left' as const : 'right' as const };
}

// Project the separation in floor units, including the room's oblique shear.
// If a player deliberately crosses the lane, yield visually instead of blocking.
export function clearance(dx: number, dy: number) {
  const u = Math.abs(dx * 8 + dy * 7 * 0.36);
  const v = Math.abs(dy * 7 * 0.62);
  return Math.min(1, Math.max(0, (u - 32) / 15, (v - 62) / 12));
}

// Only the room renderer owns this clock. Discard suspended-tab gaps.
export function advanceWalk(elapsed: number, delta: number, paused: boolean) {
  return paused || !(delta > 0 && delta < 0.5) ? elapsed : elapsed + delta;
}

// Coordinates use the existing room floor grid. Both lanes stay clear of
// entrances and fixed jobs. End pauses double as time to look at the fixtures.
export const lanes = {
  delivery_hub: { left: 16, right: 27, y: 26, travel: 2.2, dwell: 1.4 },
  upscale_residence: { left: 49, right: 64, y: 32, travel: 3, dwell: 1.8 },
} as const;

type Lane = (typeof lanes)[keyof typeof lanes];

export function laneFor(id: string) {
  return id === 'delivery_hub' || id === 'upscale_residence' ? lanes[id] : undefined;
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

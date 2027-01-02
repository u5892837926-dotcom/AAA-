import { samplePolylineAtDist, type Point2D } from '../engine/roadGraph';

interface Walk {
  active: boolean;
  points: Point2D[];
  totalDist: number;
  durationMs: number;
  elapsedMs: number;
  destPoint: Point2D | null;
  targetLoc: { id: string } | null;
  waiting?: { stepMs: number; blockedMs: number };
}

// A car may yield indefinitely. Retry only a building walk, with no pending
// timer: cancelling or replacing the current walk also cancels its wait.
export function stepLocationWalk(walk: Walk, dtMs: number, blocked: (to: Point2D) => boolean | undefined) {
  if (!walk.active) return;
  const stepMs = Math.min(dtMs, walk.waiting?.stepMs ?? dtMs);
  const elapsed = walk.elapsedMs + stepMs;
  const fraction = Math.min(1, elapsed / Math.max(1, walk.durationMs));
  const pos = samplePolylineAtDist(walk.points, walk.totalDist * fraction);
  if (blocked([pos.x, pos.y])) {
    const wait = walk.waiting ??= { stepMs, blockedMs: 0 };
    wait.blockedMs += dtMs;
    wait.stepMs = stepMs;
    if (!walk.targetLoc || wait.blockedMs >= 2500) {
      walk.active = false;
      walk.destPoint = null;
    }
    return;
  }
  walk.waiting = undefined;
  walk.elapsedMs = elapsed;
  return pos;
}

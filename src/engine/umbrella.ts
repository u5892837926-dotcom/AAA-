// One reversible timeline for drawing, opening and folding. Weather changes
// mid-gesture reverse from the current pose, including during auto-walk.
export function stepUmbrella(progress: number, wet: boolean, dt: number) {
  const next = progress + (wet ? 1 / 0.86 : -1 / 0.64) * Math.max(0, dt);
  return Math.min(1, Math.max(0, next));
}

export interface StaggeredUmbrellaState {
  progress: number;
  delay: number;
  targetWet: boolean;
}

export function createStaggeredUmbrella(wet = false): StaggeredUmbrellaState {
  return {
    progress: wet ? 1 : 0,
    delay: 0,
    targetWet: wet,
  };
}

export function stepStaggeredUmbrella(
  state: StaggeredUmbrellaState,
  wet: boolean,
  dt: number,
  pickDelay: () => number,
): StaggeredUmbrellaState {
  const safeDt = Math.max(0, dt);
  let { progress, delay, targetWet } = state;

  if (wet !== targetWet) {
    const atRest = (wet && progress === 0) || (!wet && progress === 1);
    delay = atRest ? Math.max(0, pickDelay()) : 0;
    targetWet = wet;
  }

  if (delay > 0) {
    const remainingDelay = delay - safeDt;
    if (remainingDelay > 0) {
      return { progress, delay: remainingDelay, targetWet };
    }
    const leftoverDt = -remainingDelay;
    return {
      progress: stepUmbrella(progress, targetWet, leftoverDt),
      delay: 0,
      targetWet,
    };
  }

  return {
    progress: stepUmbrella(progress, targetWet, safeDt),
    delay: 0,
    targetWet,
  };
}

function smooth(t: number, a: number, b: number) {
  const s = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return s * s * (3 - 2 * s);
}
export function umbrellaPose(progress: number) {
  const draw = smooth(progress, 0, 0.32);
  const lift = smooth(progress, 0.16, 0.64);
  const fan = smooth(progress, 0.51, 0.95);
  const settle = Math.sin(smooth(progress, 0.75, 1) * Math.PI);
  return {
    handX: (6 + draw * 4) * (1 - lift),
    handY: -11 - 7 * lift - 1.3 * settle,
    tipX: 7 + 7 * draw - 14 * lift,
    tipY: -12 - 12 * draw - 24 * lift - 1.5 * settle,
    radius: draw * (1.9 + 13.6 * fan + 0.55 * settle),
    depth: draw * (14 - 4 * fan),
    fan,
    draw,
  };
}

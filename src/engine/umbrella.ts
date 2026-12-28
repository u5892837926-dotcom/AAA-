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

// Palm centres in the 24×36 street frame. Idle, then the eight authored
// gait columns. The front view uses screen left (the actor's right hand).
const palms = {
  down: [[-6,-12],[-6,-14],[-6,-13],[-6,-12],[-7,-12],[-7,-11],[-6,-11],[-6,-13],[-6,-14]],
  up: [[6,-12],[6,-14],[6,-12],[6,-12],[7,-11],[7,-11],[6,-11],[6,-12],[6,-14]],
  left: [[0,-12],[-2,-13],[2,-12],[-2,-12],[-4,-14],[-5,-13],[-3,-12],[0,-12],[-5,-14]],
  right: [[0,-12],[3,-13],[3,-12],[0,-12],[-1,-13],[-1,-13],[-2,-12],[2,-12],[4,-14]],
} as const;

export function heldUmbrella(progress: number, facing: keyof typeof palms, column = 0, width = 24) {
  const pose = umbrellaPose(progress);
  const [x, handY] = palms[facing][column];
  const side = facing === 'down' || facing === 'left' ? -1 : 1;
  const handX = x * width / 24;
  // Keep the canopy stable as the arm swings. Raise the folded tip on the
  // gripping side and keep the open pole outside the centre of the face.
  const tipX = side * (8 + pose.tipX * 0.45);
  return { ...pose, handX, handY, tipX };
}

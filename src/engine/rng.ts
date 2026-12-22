export interface Rng {
  next: () => number;
  range: (min: number, max: number) => number;
  int: (min: number, max: number) => number;
  pickWeighted: <T>(items: T[], getWeight: (item: T) => number) => T | null;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  const next = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const range = (min: number, max: number) => min + next() * (max - min);

  const int = (min: number, max: number) =>
    Math.floor(range(min, max + 1));

  const pickWeighted = <T>(items: T[], getWeight: (item: T) => number): T | null => {
    if (items.length === 0) return null;
    const weights = items.map((item) => Math.max(0, getWeight(item)));
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total <= 0) return items[int(0, items.length - 1)];

    let roll = next() * total;
    for (let i = 0; i < items.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) return items[i];
    }
    return items[items.length - 1];
  };

  return { next, range, int, pickWeighted };
}

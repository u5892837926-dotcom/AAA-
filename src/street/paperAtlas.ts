import type { Facing } from '../engine/streetMotion';

export const directions = { down: 'front', up: 'back', left: 'left', right: 'right' } as const;
export const frameWidth = 48;
export const frameHeight = 72;
export const cycleFrames = 8;

export function stripPath(src: string, facing: Facing) {
  // Legacy maps pass origin/wealth art keys. The street actor has a single identity.
  const parts = src.match(/\/sprites\/(hero|walkers|npcs)\/([\w-]+)\.png(?:[?#].*)?$/);
  if (!parts) return;
  const [, folder, key] = parts;
  const id = folder === 'hero' ? 'hero' : key;
  return './assets/sprites/' + folder + '/4dir/' + id + '_' + directions[facing] + '.png';
}

interface Strip {
  image: HTMLImageElement;
  cells: HTMLCanvasElement[];
}
const strips = new Map<string, Strip>();
const bySource = new WeakMap<HTMLImageElement, Partial<Record<Facing, Strip>>>();

function load(source: HTMLImageElement, facing: Facing) {
  let set = bySource.get(source);
  if (!set) {
    set = {};
    bySource.set(source, set);
  }
  if (set[facing]) return set[facing];
  const src = stripPath(source.src, facing);
  if (!src) return;
  let strip = strips.get(src);
  if (!strip) {
    const image = new Image();
    image.src = src;
    strip = { image, cells: [] };
    strips.set(src, strip);
  }
  set[facing] = strip;
  return strip;
}

export function preloadPoses(source: HTMLImageElement) {
  return (Object.keys(directions) as Facing[]).map((facing) =>
    load(source, facing)?.image.decode(),
  );
}

// Keep streetPose's canvas contract even on a cold cache. A static fallback
// is only used at its native resolution; never rescale older portrait art.
const standins = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function standin(source: HTMLImageElement) {
  const cached = standins.get(source);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = frameWidth;
  canvas.height = frameHeight;
  if (source.naturalWidth === frameWidth && source.naturalHeight === frameHeight) {
    canvas.getContext('2d')!.drawImage(source, 0, 0);
    standins.set(source, canvas);
  }
  return canvas;
}

// Cache only visited cells. The same pixels are used in reflections and the lamp mask.
export function paperFrame(source: HTMLImageElement, facing: Facing, column: number) {
  const strip = load(source, facing);
  if (
    !strip ||
    strip.image.naturalWidth !== frameWidth * (cycleFrames + 1) ||
    strip.image.naturalHeight !== frameHeight
  )
    return standin(source);
  if (strip.cells[column]) return strip.cells[column];
  const cell = document.createElement('canvas');
  cell.width = frameWidth;
  cell.height = frameHeight;
  cell
    .getContext('2d')!
    .drawImage(
      strip.image,
      column * frameWidth,
      0,
      frameWidth,
      frameHeight,
      0,
      0,
      frameWidth,
      frameHeight,
    );
  strip.cells[column] = cell;
  return cell;
}

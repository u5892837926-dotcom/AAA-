// Coordinates are on the projected ground, before the camera transform.
export const poleOffset = 120;
export const poleY = 127;
export const arm = 21;
export const bulbHeight = 99;
const halfWidth = 178;
const halfDepth = 106;
const pavementSlope = 0.36 / 0.62;

export function lampFalloff(dx: number, dy: number, wet: boolean) {
  // Keep a dark interval between poles (360 units apart), even in rain.
  const u = (dx - dy * pavementSlope) / 164;
  const v = dy / (wet ? 73 : 58);
  const d2 = u * u + v * v;
  return d2 >= 1 ? 0 : (1 - d2) ** 2 / (1 + 1.55 * d2);
}

type Caster = { sx: number; sy: number; halfW: number; h: number };
type Walker = { x: number; y: number; img: HTMLImageElement };

export function lampRay(x: number, y: number, height: number) {
  // The ground pool is centred on the pole. Its suspended bulb is left of it.
  const factor = height / (bulbHeight - height);
  return { dx: (x + arm) * factor, dy: y * factor };
}

function maskProp(ctx: CanvasRenderingContext2D, poleX: number, prop: Caster) {
  const x = prop.sx - poleX,
    y = prop.sy - poleY;
  const shaft = x === 0 && y === 0;
  const { dx, dy } = lampRay(x, y, shaft ? 70 : prop.h);
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  // Use the footprint perpendicular to the ray, including when the shadow
  // runs parallel to the kerb. Horizontal bases alone collapse to a line.
  const width = shaft
    ? 3.1
    : Math.hypot(prop.halfW * dy, Math.min(7, prop.halfW * 0.62) * dx) / len;
  const nx = (-dy / len) * width,
    ny = (dx / len) * width;
  const fade = ctx.createLinearGradient(x, y, x + dx, y + dy);
  fade.addColorStop(0, '#000e');
  fade.addColorStop(0.6, '#000a');
  fade.addColorStop(1, '#0000');
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.moveTo(x - nx, y - ny);
  ctx.lineTo(x + nx, y + ny);
  ctx.lineTo(x + dx + nx * 1.45, y + dy + ny * 1.45);
  ctx.lineTo(x + dx - nx * 1.45, y + dy - ny * 1.45);
  ctx.closePath();
  ctx.fill();
}

function tile() {
  const canvas = document.createElement('canvas');
  canvas.width = halfWidth * 2;
  canvas.height = halfDepth * 2;
  return canvas.getContext('2d')!;
}

const cache = new Map<number, HTMLCanvasElement>();
let moving: CanvasRenderingContext2D | undefined;
export function resetLampCache() {
  cache.clear();
  surfaces.clear();
}

// Sample the unlit block once, not the already tinted night framebuffer.
// This keeps stone joints dark, including where the pool crosses the curb.
function bakeLamp(
  block: HTMLCanvasElement,
  poleX: number,
  wet: boolean,
  props: readonly Caster[],
  origin: [number, number],
) {
  const ctx = tile();
  const w = ctx.canvas.width,
    h = ctx.canvas.height;
  ctx.drawImage(
    block,
    origin[0] + poleX - halfWidth,
    origin[1] + poleY - halfDepth,
    w,
    h,
    0,
    0,
    w,
    h,
  );
  const pixels = ctx.getImageData(0, 0, w, h),
    data = pixels.data;
  for (let row = 0; row < h; row++) {
    const y = row - halfDepth;
    const wave = Math.sin(row * 31 + poleX) * 0.5 + Math.sin(row * 17.3) * 0.5;
    for (let col = 0; col < w; col++) {
      const x = col - halfWidth;
      const k = (row * w + col) * 4;
      const stone =
        (data[k] * 0.3 + data[k + 1] * 0.6 + data[k + 2] * 0.1) / 126;
      const intensity =
        lampFalloff(x, y, wet) * Math.min(1.22, 0.13 + stone ** 1.55);
      // A narrow broken reflection trails towards the viewer on wet asphalt.
      const u = (x + arm - y * 0.23 + wave * 4) / (13 + wave * 6);
      const v = (y - 27) / 76;
      const glint = wet
        ? Math.max(0, 1 - u * u - v * v) ** 2 *
          (0.41 + wave * 0.26) *
          Math.min(1, stone * 1.75)
        : 0;
      data[k] = 232 * intensity + 255 * glint;
      data[k + 1] = 164 * intensity + 221 * glint;
      data[k + 2] = 82 * intensity + 151 * glint;
      data[k + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.translate(halfWidth, halfDepth);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.filter = 'blur(1.15px)';
  for (const prop of props) {
    if (lampFalloff(prop.sx - poleX, prop.sy - poleY, wet) > 0)
      maskProp(ctx, poleX, prop);
  }
  return ctx.canvas;
}

export function paintLamp(
  ctx: CanvasRenderingContext2D,
  block: HTMLCanvasElement,
  poleX: number,
  wet: boolean,
  props: readonly Caster[],
  people: readonly Walker[],
  height: number,
  origin: [number, number] = [2000, 850],
) {
  const key = poleX * 2 + Number(wet);
  let light = cache.get(key);
  if (!light) {
    light = bakeLamp(block, poleX, wet, props, origin);
    cache.set(key, light);
  }
  let mask: CanvasRenderingContext2D | undefined;
  for (const person of people) {
    const x = person.x + 0.36 * person.y - poleX,
      y = 0.62 * person.y - poleY;
    const img = person.img;
    if (!img.naturalWidth || !lampFalloff(x, y, wet)) continue;
    if (!mask) {
      mask = moving ??= tile();
      mask.globalCompositeOperation = 'copy';
      mask.drawImage(light, 0, 0);
      mask.globalCompositeOperation = 'destination-out';
    }
    // Project the actual sprite from the feet, cutting only this lamp's light.
    const { dx, dy } = lampRay(x, y, height);
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const width = (height * img.width) / img.height;
    mask.save();
    mask.globalAlpha = 0.49;
    mask.filter = 'blur(.9px)';
    mask.transform(
      -dy / len,
      (0.59 * dx) / len,
      -dx / height,
      -dy / height,
      x + halfWidth,
      y + halfDepth,
    );
    mask.drawImage(img, -width / 2, -height, width, height);
    mask.restore();
  }
  ctx.drawImage(mask?.canvas ?? light, poleX - halfWidth, poleY - halfDepth);
}

// These are offsets from the foot of an upright sprite, not from the camera.
// Ease the direction through zero as a walker passes directly below the bulb.
export function surfaceLight(
  x: number,
  y: number,
  poleX: number,
  wet: boolean,
) {
  const dx = poleX - arm - x;
  return {
    side: dx / Math.hypot(dx, 10),
    strength: lampFalloff(x - poleX, y - poleY, wet) ** 0.72,
  };
}
export type LampSurface = 'pole' | 'planter' | 'bin' | 'hydrant' | 'walker';
const sizes: Record<LampSurface, [number, number, number]> = {
  // crop half-width, height, half-width of the upright face
  pole: [31, 110, 2],
  planter: [29, 35, 24],
  bin: [13, 28, 7],
  hydrant: [8, 18, 4],
  walker: [20, 53, 9],
};
type Anchor = Pick<Caster, 'sx' | 'sy'>;
const surfaces = new Map<Anchor, { wet: boolean; image: HTMLCanvasElement }>();
let transient: HTMLCanvasElement | undefined;

// Cast light onto the actual painted pixels. Black pixels in this pass hide
// lights behind the object but add nothing when screened over the night tint.
export function paintSurface(
  out: CanvasRenderingContext2D,
  target: Anchor,
  kind: LampSurface,
  poleX: number,
  wet: boolean,
  render: (ctx: CanvasRenderingContext2D) => void,
) {
  const { sx, sy } = target;
  const [half, h, face] = sizes[kind];
  const left = sx - half,
    top = sy - h;
  const cached = surfaces.get(target);
  if (cached && cached.wet === wet) {
    out.drawImage(cached.image, left, top, half * 2, h + 2);
    return;
  }
  const actor = kind === 'walker';
  const image = actor
    ? (transient ??= document.createElement('canvas'))
    : document.createElement('canvas');
  // Render at two samples per world unit, close to the locked 68/36 zoom.
  if (!actor || image.width !== 4 * half) {
    image.width = 4 * half;
    image.height = 2 * (h + 2);
  }
  const ctx = image.getContext('2d', { willReadFrequently: true })!;
  const { width, height } = image;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.setTransform(2, 0, 0, 2, -2 * left, -2 * top);
  render(ctx);
  ctx.restore();
  const pixels = ctx.getImageData(0, 0, width, height);
  const data = pixels.data;
  const { side, strength } = surfaceLight(sx, sy, poleX, wet);
  for (let row = 0; row < height; row++) {
    const z = h - (row + 0.5) / 2;
    const canopy = actor && wet && z >= 36;
    const radius = canopy ? 14 : kind === 'pole' && z < 11 ? 5 : face;
    for (let col = 0; col < width; col++) {
      const k = 4 * (row * width + col);
      if (!data[k + 3]) continue;
      const across = Math.max(
        -1,
        Math.min(1, ((col + 0.5) / 2 - half) / radius),
      );
      const facing = Math.max(0, Math.min(1, 0.34 + across * side * 0.9));
      // Test neighbouring alpha for exposed top edges and a narrow side rim.
      const above = row < 3 ? 0 : data[k + 3 - width * 12];
      const leftAlpha = col < 2 ? 0 : data[k - 8 + 3];
      const rightAlpha = col >= width - 2 ? 0 : data[k + 8 + 3];
      const rim = 1 - (side < 0 ? leftAlpha : rightAlpha) / 255;
      const topEdge = 1 - above / 255;
      const albedo =
        (data[k] * 0.35 + data[k + 1] * 0.55 + data[k + 2] * 0.1) / 255;
      const diffuse = facing * (0.26 + albedo * 0.95);
      const specular =
        topEdge * (0.19 + 0.39 * facing) + rim * Math.abs(side) * facing * 0.42;
      const bounce = 0.06 * (1 - Math.abs(side));
      const shelter = actor && wet && !canopy ? 0.66 : 1;
      const gain =
        strength *
        shelter *
        (diffuse + specular + bounce) *
        Math.min(1, data[k + 3] / 246) ** 3;
      data[k] = gain * (193 + data[k] * 0.37);
      data[k + 1] = gain * (116 + data[k + 1] * 0.44);
      data[k + 2] = gain * (48 + data[k + 2] * 0.35);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  if (!actor) surfaces.set(target, { wet, image });
  out.drawImage(image, left, top, half * 2, h + 2);
}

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
}

// Sample the unlit block once, not the already tinted night framebuffer.
// This keeps stone joints dark, including where the pool crosses the curb.
function bakeLamp(
  block: HTMLCanvasElement,
  poleX: number,
  wet: boolean,
  props: readonly Caster[],
) {
  const ctx = tile();
  const w = ctx.canvas.width,
    h = ctx.canvas.height;
  ctx.drawImage(
    block,
    2000 + poleX - halfWidth,
    850 + poleY - halfDepth,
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
) {
  const key = poleX * 2 + Number(wet);
  let light = cache.get(key);
  if (!light) {
    light = bakeLamp(block, poleX, wet, props);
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
    mask.globalAlpha = 0.83;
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

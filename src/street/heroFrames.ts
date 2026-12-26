import { strideLength, type Facing } from '../engine/streetMotion';

// Cache the street protagonist at two texels per drawing unit. The original
// portrait supplies the face, suit and crown. Profiles face right before mirroring.
const frames = new Map<string, HTMLCanvasElement>();
const swing = [0, 1, 2, 1, 0, -1, -2, -1];

export function streetPose(
  img: HTMLImageElement,
  facing: Facing,
  stride: number,
  moving: boolean,
) {
  const side = facing === 'left' || facing === 'right';
  const back = facing === 'up';
  const phase = moving ? Math.floor((stride * 8) / strideLength) % 8 : 0;
  const step = swing[phase];
  const bob = Math.abs(step) === 2 ? 1 : 0;
  const key = (side ? 'profile' : facing) + (moving ? phase : 'idle');
  let frame = frames.get(key);
  if (!frame) {
    frame = document.createElement('canvas');
    frame.width = 48;
    frame.height = 72;
    const g = frame.getContext('2d')!;
    g.translate(24, 0);
    const ink = '#18151c',
      fabric = '#38373e',
      edge = '#56555e',
      skin = '#f3c190';
    const block = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    // Draw pixel runs along a limb between the shoulder/hip and hand/boot.
    function limb(
      x: number,
      y: number,
      end: number,
      h: number,
      w: number,
      near: boolean,
    ) {
      for (let i = 0; i < h; i++) {
        const u = Math.round(x + ((end - x) * i) / h) - Math.floor(w / 2);
        block(u, y + i, w, 1, ink);
        block(u + 1, y + i, w - 2, 1, near ? fabric : '#292831');
        block(u + 1, y + i, 1, 1, near ? edge : '#393741');
      }
    }
    if (side || back || moving)
      for (const s of [-1, 1]) {
        const lift =
          moving && phase < 4 === (s === 1) ? [3, 2, 0, 0][phase % 4] : 0;
        const ankle = side ? s * (moving ? step * 4 : 2) : s * 5;
        const sole =
          72 -
          (side ? lift : Math.max(0, s * step * (back ? -1 : 1)) * 2 + lift);
        const hip = side ? s * 2 : s * 5;
        limb(hip, 46, ankle, sole - 48, 9, s === 1 || !side);
        const toe = ankle - 4 + (side ? 1 : 0);
        block(toe, sole - 5, 8, 4, ink);
        block(toe - 1, sole - 3, 11, 3, ink);
        block(toe + 1, sole - 4, 6, 1, '#514949');
        block(toe + 5, sole - 3, 4, 1, '#71605a');
      }
    g.translate(0, 2 * bob);
    if (!side && !back) {
      if (!moving) g.drawImage(img, -17, 0, 34, 72);
      else g.drawImage(img, 0, 0, img.width, 200, -17, 0, 34, 50);
    } else {
      const arm = (s: number) => {
        const x = side ? 0 : s * 12;
        const wrist = side ? x - s * step * 4 : x;
        const cuff = 47 - (side ? Math.abs(step) : Math.max(0, -s * step));
        limb(side ? -s * 2 : x, 31, wrist, cuff - 31, 8, s === 1 || !side);
        block(wrist - 3, cuff - 2, 6, 2, '#888582');
        block(wrist - 3, cuff, 7, 6, ink);
        block(wrist - 2, cuff, 5, 4, '#b47653');
        block(wrist - 2, cuff, 4, 3, skin);
      };
      arm(-1);
      const w = side ? 8 : 11;
      block(-w, 29, 2 * w, 22, ink);
      block(-w + 1, 30, 2 * w - 2, 18, fabric);
      block(-w + 1, 31, 2, 15, edge);
      block(-w + 2, 34, 2 * w - 4, 1, '#42424c');
      block(-w + 2, 44, 2 * w - 4, 1, '#2b2931');
      if (side) {
        block(4, 30, 3, 15, '#24212a');
        block(4, 32, 2, 5, edge);
        block(5, 29, 2, 3, '#b68b67');
      } else {
        block(-1, 35, 1, 14, '#292830');
        block(-6, 30, 12, 2, '#202029');
      }
      arm(1);
      block(-4, 25, 8, 5, '#b87d5e');
      // Nape and ears obscure the face on the rear view.
      g.drawImage(img, 0, 0, img.width, 49, -17, 0, 34, 12);
      block(-12, 11, 24, 12, ink);
      block(-11, 10, 22, 12, '#2b272b');
      block(-10, 22, 20, 4, ink);
      block(-8, 25, 16, 3, ink);
      block(-9, 20, 18, 4, '#251f24');
      for (const k of [-1, 1]) {
        block(k * 12 - 1, 17, 3, 6, ink);
        block(k * 12 - 1, 18, 2, 4, '#c08461');
        block(k * 7, 11, 1, 6, '#383138');
        block(k * 5, 22, 1, 4, '#362c2b');
      }
      if (side) {
        block(-2, 11, 15, 13, ink);
        block(-1, 12, 13, 12, '#bd805e');
        block(0, 14, 12, 11, skin);
        block(9, 19, 6, 4, ink);
        block(9, 19, 5, 3, '#f9c896');
        block(4, 23, 9, 6, ink);
        block(-2, 23, 13, 4, '#d59162');
        block(1, 23, 11, 3, skin);
        block(9, 24, 4, 1, '#683d35');
        block(7, 15, 6, 2, '#34272b');
        block(8, 18, 3, 4, ink);
        block(9, 18, 1, 1, '#fffceb');
        block(-5, 10, 6, 9, '#251f23');
        block(-4, 11, 4, 5, '#413536');
        block(-6, 18, 6, 6, ink);
        block(-5, 19, 4, 4, '#eaa978');
        block(-4, 20, 2, 2, '#a35544');
        block(-1, 9, 8, 2, '#372d2b');
        block(2, 11, 4, 2, '#241e22');
      }
    }
    frames.set(key, frame);
  }
  return { frame, bob, step };
}

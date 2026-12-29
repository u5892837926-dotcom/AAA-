import { rect, ground, box, iso, shade, textAt } from './roomPrimitives';

const iron = '#28313a',
  steel = '#80969a',
  light = '#c9d5cd',
  amber = '#eda343',
  cream = '#fff0bf';

function technician(a: number, b: number, t: number) {
  rect(a - 10, b - 28, 20, 29, iron);
  rect(a - 9, b - 26, 18, 22, '#37667b');
  rect(a - 7, b - 24, 4, 16, amber);
  rect(a + 4, b - 24, 4, 16, amber);
  rect(a - 8, b - 41, 16, 16, iron);
  rect(a - 6, b - 38, 12, 12, '#c07849');
  rect(a - 5, b - 37, 10, 9, '#f6b77a');
  rect(a - 6, b - 35, 12, 4, '#394452');
  rect(a - 4, b - 35, 3, 2, light);
  rect(a + 2, b - 35, 3, 2, light);
  rect(a - 9, b - 44, 18, 7, '#dea339');
  rect(a - 6, b - 46, 12, 4, cream);
  rect(a - 10, b - 40, 21, 3, '#ffc968');
  for (const side of [-1, 1]) {
    const dx = side === 1 ? Math.round(Math.sin(t * 3) * 3) : 0;
    rect(a + side * 10 - 3, b - 23, 6, 15, '#447584');
    rect(a + side * 8 - 3, b - 11 + dx, 7, 7, light);
    rect(a + side * 8 - 2, b - 9 + dx, 5, 2, cream);
    if (side === 1) rect(a + 4, b - 7 + dx, 3, 10, iron);
  }
}

export function assemblyLine(x: number, y: number, w: number, d: number, t: number) {
  const [u, v] = iso(x, y);
  shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.5);
  box(x, y, w, d, 28, '#4a5557', '#242e33', '#30302e');
  // Receiving bench on the rear half, with components under a task light.
  const [a, b] = iso(x + 120, y - 46);
  box(x + 120, y - 46, 128, 33, 6, '#71513b', '#b98d58', '#443126', 28);
  technician(a + 56, b - 46, t);
  for (let k = 0; k < 3; k++) {
    rect(a + 85 + k * 10, b - 51, 9, 11, iron);
    rect(a + 87 + k * 10, b - 49, 5, 6, k === 1 ? amber : steel);
  }
  rect(a + 1, b - 73, 4, 35, steel);
  rect(a, b - 76, 36, 5, iron);
  rect(a + 10, b - 71, 25, 3, cream);
  rect(a + 42, b - 44, 26, 8, '#286457');
  for (let n = 0; n < 5; n++) rect(a + 44 + n * 5, b - 42, 3, 3, cream);
  // Steel roller bed, fixed to the same floor projection as the shell.
  for (let k = 3; k < w - 8; k += 10) {
    ground(x + k, y - 39, 8, 38, steel, 29);
    ground(x + k + 2, y - 39, 2, 38, light, 29);
    ground(x + k + 6, y - 39, 2, 38, '#465461', 29);
  }
  ground(x, y - 42, w, 4, light, 29);
  for (let k = 0; k < 4; k++) {
    const dx = 8 + ((k * 84 + t * 24) % (w - 45));
    box(x + dx, y - 8, 27, 20, 13, k % 2 ? '#bd6b33' : '#408171', k % 2 ? '#e7a964' : '#8cb993', iron, 30);
    const [p, q] = iso(x + dx, y - 8);
    rect(p + 3, q - 41, 19, 7, cream);
    for (let i = 0; i < 4; i++) rect(p + 5 + i * 3, q - 40, i === 2 ? 2 : 1, 5, iron);
  }
  rect(u, v - 29, w, 4, light);
  for (let dx = 4; dx < w - 22; dx += 30) {
    rect(u + dx, v - 21, 22, 16, iron);
    rect(u + dx + 1, v - 20, 20, 14, '#4e6165');
    rect(u + dx + 2, v - 19, 18, 1, steel);
    for (let k = 0; k < 4; k++) rect(u + dx + 5 + k * 3, v - 16, 2, 7, iron);
  }
  for (const dx of [48, 168, 288]) {
    rect(u + dx, v - 66, 6, 38, iron);
    rect(u + dx + 1, v - 66, 2, 36, light);
    rect(u + dx - 14, v - 70, 32, 9, iron);
    rect(u + dx - 13, v - 69, 30, 6, amber);
    rect(u + dx - 6, v - 61, 16, 4, light);
    rect(u + dx - 2, v - 57, 7, 7, '#303e46');
    rect(u + dx, v - 52, 4, 2, '#93efad');
  }
  rect(u + w - 66, v - 22, 59, 17, amber);
  textAt('当心夹手', u + w - 37, v - 10, 10, iron);
}

export function partsBins(u: number, v: number, w: number) {
  for (const side of [0, 1]) {
    const x = u + side * w * 0.46,
      y = v - side * 6,
      h = side ? 56 : 44;
    for (const edge of [3, w * 0.43]) {
      rect(x + edge, y - h, 4, h, '#50382d');
      rect(x + edge + 1, y - h, 2, h, '#bd9267');
    }
    for (let i = 1; i < 4; i++) rect(x + 6, y - h + i * 10, w * 0.38, 1, '#573c295c');
    rect(x + 11, y - h + 8, 28, 15, cream);
    for (let i = 0; i < 7; i++) rect(x + 14 + i * 3, y - h + 11, (i % 2) + 1, 6, iron);
    rect(x + 14, y - h + 19, 18, 2, steel);
    if (!side) {
      rect(x - 4, y - h - 18, 48, 17, '#315663');
      rect(x - 1, y - h - 16, 42, 8, iron);
      for (let i = 0; i < 5; i++) {
        rect(x + 1 + i * 8, y - h - 20, 6, 11, steel);
        rect(x + 2 + i * 8, y - h - 20, 2, 9, light);
      }
      rect(x - 5, y - h - 9, 50, 3, '#5d92a3');
    }
  }
}

// Side elevation and visible roof share the approved screen-space envelope.
// Local origin is the middle of the tyre contact line.
export const SEDAN = { length: 146, height: 43 };
export const VAN = { length: 156, height: 46 };
const paints = [
  ['#233948', '#366379', '#6497a1', '#a7d4d0'],
  ['#592932', '#9b4032', '#d46a48', '#ffb37a'],
  ['#484449', '#928976', '#d0c5a9', '#fff1c9'],
  ['#273637', '#436355', '#71937b', '#c2d5a0'],
];
type Canvas = CanvasRenderingContext2D;
function face(g: Canvas, color: string, ...points: number[]) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fill();
}
function strip(
  g: Canvas,
  x: number,
  y: number,
  w: number,
  h: number,
  colour: string,
) {
  g.fillStyle = colour;
  g.fillRect(x, y, w, h);
}
function disc(g: Canvas, x: number, y: number, r: number, colour: string) {
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function wheel(g: Canvas, x: number, y: number, r: number, spin: number) {
  // Offset rear rubber, steel lip, recessed hub and five moving spokes.
  disc(g, x + 2, y - 1, r, '#14141b');
  disc(g, x, y, r, '#24212a');
  disc(g, x, y, r * 0.68, '#9e9b8f');
  disc(g, x, y, r * 0.54, '#393b42');
  for (let k = 0; k < 5; k++) {
    const t = spin + (k * Math.PI * 2) / 5;
    disc(
      g,
      x + r * 0.4 * Math.cos(t),
      y + r * 0.4 * Math.sin(t),
      r * 0.13,
      '#ddd5be',
    );
  }
  disc(g, x, y, r * 0.19, '#aaa99d');
  strip(g, x - 2, y - r, 4, 1, '#676468');
}
function shell(g: Canvas, paint: number, van: boolean) {
  const [dark, base, light, shine] = paints[paint];
  const ink = '#19212b',
    glass = '#243749';
  if (van) {
    face(g, ink, 0, 9, 13, 0, 104, 0, 104, 34, 89, 40, 0, 40);
    face(g, shine, 1, 9, 13, 1, 103, 1, 91, 9);
    strip(g, 1, 10, 90, 26, base);
    strip(g, 2, 11, 88, 2, light);
    for (let x = 5; x < 91; x += 6) {
      strip(g, x, 14, 1, 19, dark + '79');
      strip(g, x + 1, 14, 1, 19, light + '83');
    }
    strip(g, 2, 33, 87, 2, dark);
    strip(g, 36, 18, 31, 11, '#e3d8bd');
    for (let n = 0; n < 3; n++)
      face(
        g,
        '#aa492e',
        38 + n * 8,
        27,
        43 + n * 8,
        20,
        48 + n * 8,
        20,
        43 + n * 8,
        27,
      );
    face(g, dark, 91, 9, 104, 1, 104, 30, 91, 37);
    face(g, ink, 94, 40, 94, 16, 107, 6, 134, 6, 154, 18, 156, 31, 144, 40);
    face(g, light, 96, 15, 108, 7, 133, 7, 121, 15);
    face(g, shine, 98, 14, 108, 7, 128, 7, 117, 9);
    face(g, base, 95, 16, 121, 16, 141, 28, 143, 39, 95, 39);
    face(g, glass, 99, 17, 119, 17, 134, 27, 99, 27);
    face(g, '#91b6be', 101, 18, 114, 18, 107, 24, 101, 24);
    face(g, glass, 122, 16, 134, 8, 153, 19, 141, 27);
    face(g, '#7094a4', 126, 15, 134, 10, 149, 19, 144, 22);
    face(g, dark, 142, 28, 155, 19, 156, 31, 143, 40);
    strip(g, 97, 28, 40, 1, light);
    strip(g, 98, 35, 42, 3, dark);
    strip(g, 96, 15, 2, 23, dark);
    strip(g, 130, 25, 7, 3, ink);
    face(g, ink, 145, 34, 156, 27, 156, 32, 144, 39);
    face(g, '#a5bac1', 134, 11, 137, 11, 148, 19, 145, 19);
    face(g, '#ffedac', 142, 30, 148, 26, 148, 30, 142, 34);
    strip(g, 100, 29, 5, 2, ink);
    strip(g, 1, 29, 3, 6, '#f34e2a');
    strip(g, 77, 38, 25, 3, ink);
    strip(g, 15, 5, 76, 1, '#75675675');
    strip(g, 36, 35, 52, 1, light);
  } else {
    face(
      g,
      ink,
      0,
      24,
      6,
      15,
      15,
      13,
      37,
      2,
      48,
      0,
      97,
      0,
      124,
      13,
      141,
      16,
      146,
      21,
      146,
      32,
      135,
      38,
      3,
      38,
    );
    face(g, light, 3, 20, 13, 12, 35, 11, 26, 20);
    face(
      g,
      base,
      1,
      22,
      18,
      19,
      38,
      7,
      86,
      7,
      114,
      19,
      133,
      23,
      136,
      35,
      129,
      37,
      4,
      36,
    );
    face(g, dark, 2, 29, 133, 29, 134, 36, 4, 36);
    face(g, shine, 37, 7, 48, 1, 96, 1, 85, 7);
    face(g, light, 43, 6, 50, 2, 91, 2, 85, 6);
    face(g, shine, 42, 6, 51, 2, 77, 2, 53, 3);
    face(g, glass, 22, 19, 39, 9, 84, 9, 106, 19);
    face(g, '#779ea6', 33, 17, 43, 10, 60, 10, 53, 17);
    face(g, '#b0ceca', 47, 10, 51, 10, 44, 17, 40, 17);
    face(g, '#779ba6', 68, 10, 82, 10, 92, 16, 68, 16);
    strip(g, 61, 9, 4, 12, ink);
    face(g, glass, 87, 8, 97, 2, 122, 14, 112, 20);
    face(g, '#7d9ea8', 91, 8, 98, 4, 116, 13, 111, 16);
    face(g, '#c0d9d8', 96, 7, 99, 6, 113, 12, 111, 13);
    face(g, light, 110, 20, 123, 14, 140, 17, 145, 21, 134, 25);
    face(g, shine, 115, 20, 124, 15, 138, 18, 130, 18);
    face(g, dark, 134, 25, 145, 21, 146, 32, 134, 38);
    strip(g, 5, 21, 104, 1, light);
    strip(g, 34, 33, 67, 1, base);
    for (const x of [33, 63, 102]) strip(g, x, 20, 1, 14, dark);
    for (const x of [37, 68]) strip(g, x, 23, 6, 1, shine);
    strip(g, 3, 23, 8, 4, '#be3927');
    strip(g, 4, 23, 6, 1, '#ff9762');
    face(g, '#ffeead', 126, 24, 135, 25, 139, 24, 137, 28, 129, 28);
    face(g, ink, 134, 31, 146, 26, 145, 30, 134, 35);
    strip(g, 99, 17, 7, 3, dark);
    strip(g, 100, 17, 5, 1, shine);
    strip(g, 35, 29, 66, 1, light + '98');
    strip(g, 10, 19, 12, 1, shine);
    strip(g, 135, 32, 6, 2, '#dae2cf');
    strip(g, 7, 32, 5, 2, '#af4432');
  }
}
export function drawCar(
  g: Canvas,
  van: boolean,
  dir: number,
  paint: number,
  travel = 0,
) {
  const { length, height } = van ? VAN : SEDAN;
  g.save();
  // Shadow extends past the footprint. Body and wheels stay inside it.
  g.translate(-length / 2, -height);
  face(
    g,
    '#14131d65',
    -6,
    height,
    7,
    height - 15,
    length - 1,
    height - 12,
    length - 7,
    height + 2,
    5,
    height + 4,
  );
  if (dir < 0) {
    g.translate(length, 0);
    g.scale(-1, 1);
  }
  strip(g, 10, height - 9, length - 34, 9, '#11121ae0');
  shell(g, paint, van);
  for (const x of van ? [22, 119] : [21, 113]) {
    disc(g, x, height - 9, 9, '#17151c');
    wheel(g, x, height - 8, 8, travel / 8);
  }
  g.restore();
}
export function drawBike(
  g: Canvas,
  motor: boolean,
  delivery: HTMLImageElement,
) {
  g.save();
  if (motor) {
    if (delivery.naturalWidth)
      g.drawImage(delivery, 2, 2, 273, 196, -20, -27, 40, 27);
    face(g, '#926024', -19, -23, -16, -26, -4, -26, -7, -23);
    strip(g, -19, -23, 12, 2, '#ffe88d');
    strip(g, -18, -20, 10, 4, '#8e481c');
    face(g, '#ffce55', -7, -23, -4, -26, -4, -19, -7, -16);
    face(g, '#42747a', -10, -14, 0, -14, 4, -10, 0, -4, -8, -6);
    strip(g, -10, -15, 12, 2, '#2d2730');
    strip(g, -9, -15, 9, 1, '#797676');
    strip(g, 11, -19, 4, 2, '#fff6cf');
    for (const x of [-11, 13]) wheel(g, x, -5, 5, 0);
  } else {
    for (const u of [-12, 12]) {
      disc(g, u + 1, -8, 6, '#181922');
      disc(g, u, -7, 7, '#25232b');
      disc(g, u, -7, 5.5, '#c5c8b8');
      disc(g, u, -7, 4.7, '#565a5c');
      for (let k = 0; k < 6; k++)
        disc(
          g,
          u + 3 * Math.cos((k * Math.PI) / 3),
          -7 + 3 * Math.sin((k * Math.PI) / 3),
          0.8,
          '#ccc5ac',
        );
    }
    g.strokeStyle = '#204349';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-12, -7);
    g.lineTo(-4, -16);
    g.lineTo(0, -7);
    g.closePath();
    g.moveTo(0, -7);
    g.lineTo(8, -16);
    g.lineTo(12, -7);
    g.moveTo(8, -16);
    g.lineTo(7, -21);
    g.stroke();
    strip(g, -6, -16, 14, 2, '#73aaa0');
    strip(g, -8, -19, 8, 3, '#2a2021');
    strip(g, 5, -22, 7, 2, '#cbc3af');
    face(g, '#614435', 9, -18, 17, -18, 16, -12, 11, -12);
    strip(g, 9, -19, 8, 2, '#d7a661');
    strip(g, 10, -16, 6, 1, '#bf9259');
    disc(g, 0, -7, 2, '#c8ab81');
  }
  g.restore();
}

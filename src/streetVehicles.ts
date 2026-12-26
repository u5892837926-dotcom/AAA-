import { paperFrame } from './street/paperAtlas';

// Vehicle height is measured from the ground to the near roof edge.
// Local origin is the middle of the tyre contact line.
export const SEDAN = { length: 146, height: 43 };
export const VAN = { length: 156, height: 46 };
// Near edges exclude the projected depth of the roof.
export const sandboxScale = {
  person: 43,
  doorway: 64,
  vehicle: 0.79,
  cargoHeight: 58,
};
export const EBIKE = { length: 58, height: 36 };
export const BICYCLE = { length: 56, height: 29 };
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
  disc(g, x - 2, y - 2, r, '#13131b');
  disc(g, x + 2, y - 1, r, '#14141b');
  disc(g, x, y, r, '#24212a');
  disc(g, x, y, r * 0.79, '#141720');
  disc(g, x, y, r * 0.68, '#cdc7b5');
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
// The position is the middle of the near tyre contact line. Across the
// vehicle, use the same world-space projection as the buildings.
export const VEHICLE_DEPTH = 38;
const DEPTH = VEHICLE_DEPTH;
const DX = 0.36 * DEPTH,
  DY = 0.62 * DEPTH;

function body(
  g: Canvas,
  van: boolean,
  dir: number,
  paint: number,
  travel: number,
  cargoHeight: number,
) {
  const [dark, base, light, shine] = paints[paint];
  const length = van ? VAN.length : SEDAN.length;
  const height = van ? cargoHeight : SEDAN.height;
  const w = length - DX,
    dx = -dir * DX;
  const ink = '#151922',
    metal = '#bfc5b6';
  function panel(x: number, z: number, u: number, h: number, colour: string) {
    face(g, colour, x, -z, u, -h, u + dx, -h - DY, x + dx, -z - DY);
  }
  function trim(x: number, z: number, u: number, h: number) {
    panel(x, z, u, h, '#ffffff3a');
    strip(g, x, -z, u - x, 1, shine);
  }
  function glass(x: number, z: number, u: number, h: number) {
    panel(x, z, u, h, ink);
    g.save();
    g.transform(u - x, z - h, dx, -DY, x, -z);
    strip(g, 0.055, 0.06, 0.89, 0.88, '#284251');
    face(g, '#638797', 0.055, 0.19, 0.94, 0.47, 0.94, 0.69, 0.055, 0.37);
    face(g, '#adcbcb', 0.055, 0.4, 0.94, 0.72, 0.94, 0.77, 0.055, 0.45);
    strip(g, 0.83, 0.08, 0.065, 0.84, '#112334');
    g.restore();
  }
  // The visible end switches from tailgate to grille with direction.
  function end(x: number, front: boolean, z: number) {
    g.save();
    g.transform(dx / DEPTH, -0.62, 0, 1, x, 0);
    strip(g, 0, -z, DEPTH, z - 6, dark);
    strip(g, 0, -z, DEPTH, 2, light);
    strip(g, 2, -z + 4, 34, 7, front ? '#15202a' : base);
    for (const k of [2, 28]) {
      strip(g, k, -z + 3, 8, 5, front ? '#fff4b9' : '#982b24');
      strip(g, k, -z + 4, 8, 2, front ? '#fffef0' : '#ff6140');
    }
    strip(g, 0, -10, 38, 4, '#1f1f26');
    strip(g, 1, -10, 36, 1, metal);
    strip(g, 14, -14, 10, 5, '#284468');
    strip(g, 16, -12, 6, 1, '#dbe8ce');
    g.restore();
  }
  g.save();
  g.translate(DX / 2, 0);
  g.scale(dir, 1);
  g.translate(-w / 2, 0);
  const tires = van ? [22, w - 24] : [21, w - 22];
  face(g, '#13121a69', -6, 2, w + 2, 2, w + dx + 2, -DY, dx - 5, -DY);
  face(g, '#101019c9', 5, -2, w - 4, -2, w + dx - 4, -DY - 1, dx + 5, -DY - 1);
  for (const x of tires) disc(g, x + dx, -DY - 9, 9, '#101018');
  if (van) {
    // Ribbed cargo box, raised cab, sloping windshield and short nose.
    if (dir > 0) end(0, false, height);
    panel(0, height, 87, height, light);
    trim(0, height, 87, height);
    for (let i = 6; i < 86; i += 9)
      panel(i, height, i + 1, height, '#64483542');
    strip(g, 0, -height, 87, height - 8, base);
    strip(g, 0, -height, 87, 2, shine);
    for (let x = 4; x < 86; x += 6) {
      strip(g, x, 4 - height, 2, height - 15, dark + '94');
      strip(g, x + 2, 4 - height, 1, height - 15, light);
    }
    strip(g, 0, -14, 87, 6, dark);
    strip(g, 20, -37, 45, 16, '#eedbb6');
    for (let i = 0; i < 4; i++)
      face(
        g,
        '#9e442b',
        24 + i * 10,
        -34,
        30 + i * 10,
        -34,
        35 + i * 10,
        -24,
        29 + i * 10,
        -24,
      );
    if (dir < 0) panel(87, 8, 87, height, dark);
    panel(90, 40, 116, 40, light);
    trim(90, 40, 116, 40);
    glass(116, 40, w - 4, 23);
    panel(w - 4, 23, w, 22, light);
    if (dir < 0) end(w, true, 22);
    face(g, base, 90, -8, 90, -40, 116, -40, w - 4, -23, w, -22, w, -8);
    face(g, '#203543', 94, -37, 114, -37, w - 10, -23, 94, -23);
    face(g, '#88afbc', 96, -35, 112, -35, 104, -25, 96, -25);
    strip(g, 92, -22, 46, 2, light);
    strip(g, 90, -12, 52, 4, dark);
    strip(g, 95, -19, 6, 2, metal);
    strip(g, w - 14, -27, 7, 4, ink);
    strip(g, 0, -17, 4, 6, '#f0421f');
  } else {
    if (dir > 0) end(0, false, 23);
    panel(0, 23, 16, 26, light);
    glass(16, 26, 36, height);
    panel(36, height, 81, height, light);
    trim(36, height, 81, height);
    panel(39, height, 42, height, shine);
    panel(77, height, 79, height, '#2c35403b');
    glass(81, height, 105, 25);
    panel(105, 25, w, 21, light);
    panel(107, 25, 110, 24.5, shine);
    if (dir < 0) end(w, true, 21);
    face(
      g,
      base,
      0,
      -23,
      16,
      -26,
      36,
      -height,
      81,
      -height,
      105,
      -25,
      w,
      -21,
      w,
      -7,
      0,
      -7,
    );
    face(g, ink, 18, -25, 37, -41, 80, -41, 102, -25);
    face(g, '#507181', 23, -26, 38, -39, 56, -39, 56, -26);
    face(g, '#405e70', 61, -26, 61, -39, 79, -39, 96, -26);
    face(g, '#b7d7d7', 32, -26, 44, -39, 49, -39, 37, -26);
    face(g, '#88afba', 62, -26, 73, -39, 78, -39, 67, -26);
    strip(g, 0, -23, w - 6, 1, light);
    strip(g, 1, -14, w - 2, 7, dark);
    strip(g, 5, -11, w - 10, 1, base);
    for (const x of [32, 58, 96]) strip(g, x, -23, 1, 14, dark);
    for (const x of [37, 63]) strip(g, x, -21, 6, 1, shine);
    strip(g, 1, -22, 7, 4, '#ee4c2c');
    strip(g, 91, -28, 8, 4, ink);
    strip(g, 91, -28, 8, 1, light);
  }
  strip(g, w - 7, -20, 7, 4, '#ffe5a1');
  strip(g, 0, -8, w, 2, ink);
  for (const x of tires) {
    strip(g, x - 11, -2, 22, 3, '#141218cf');
    disc(g, x, -10, 11, ink);
    wheel(g, x, -9, 9, travel / 9);
  }
  g.restore();
}

export function drawCar(
  g: Canvas,
  van: boolean,
  dir: number,
  paint: number,
  travel = 0,
  cargoHeight = VAN.height,
) {
  body(g, van, dir, paint, travel, cargoHeight);
}
export function drawRider(
  g: Canvas,
  motor: boolean,
  rider: HTMLImageElement,
  distance: number,
  delivery: HTMLImageElement,
) {
  const cycle = distance / 9.5;
  const hip = motor ? -6 : -7;
  const seat = motor ? -20 : -23;
  function limb(
    x: number,
    y: number,
    u: number,
    v: number,
    colour: string,
    width: number,
  ) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    g.stroke();
  }
  function leg(far: boolean) {
    const phase = cycle + (far ? Math.PI : 0);
    const footX = motor ? 6 : -2 + Math.cos(phase) * 4.5;
    const footY = motor ? -9 : -9.5 + Math.sin(phase) * 4.5;
    const kneeX = motor ? 4 : 1 + footX * 0.45;
    const kneeY = motor ? -16 : -16 + Math.sin(phase) * 2.2;
    const colour = far ? '#222332' : motor ? '#33404d' : '#445873';
    limb(hip, seat + 1, kneeX, kneeY, colour, 3.8);
    limb(kneeX, kneeY, footX, footY, colour, 3.2);
    strip(g, footX - 1.5, footY - 1, 6, 2, '#332728');
    strip(g, footX - 1.5, footY + 1, 6, 1, '#ceb697');
  }
  g.save();
  g.lineCap = 'round';
  leg(true);
  drawBike(g, motor, delivery, distance, false);
  leg(false);
  // Use the same head and torso proportions as a standing pedestrian, scaled
  // naturally to the 1.6x-hero-length two-wheeler so the rider sits in frame.
  if (rider.naturalWidth) {
    const bodyH = 23;
    // The bike uses a reflected local axis. Undo it only for the rider, whose
    // two profiles have independently drawn hair, clothing and lighting.
    const left = g.getTransform().a < 0;
    const profile = paperFrame(rider, left ? 'left' : 'right', 0);
    const w = (33 * profile.width) / profile.height;
    const bob = motor ? 0 : Math.cos(2 * cycle) * 0.6;
    const shoulder = seat - 9 + bob;
    g.save();
    g.translate(hip, seat + 1 + bob);
    g.rotate(motor ? 0.06 : 0.16);
    if (left) g.scale(-1, 1);
    g.imageSmoothingEnabled = false;
    g.drawImage(
      profile,
      0,
      0,
      profile.width,
      profile.height * 0.68,
      -w / 2,
      -bodyH,
      w,
      bodyH,
    );
    g.restore();
    const gripX = motor ? 8 : 10;
    const gripY = motor ? -27 : -28;
    const elbowX = motor ? 1 : 2;
    const elbowY = shoulder + 5;
    const sleeve = motor ? '#9ccde1' : '#fed599';
    limb(hip - 2, shoulder, elbowX, elbowY, '#24232b', 3.8);
    limb(elbowX, elbowY, gripX, gripY, '#25232b', 3.6);
    limb(hip - 2, shoulder, elbowX, elbowY, sleeve, 2.5);
    limb(elbowX, elbowY, gripX, gripY, sleeve, 2.4);
    strip(g, gripX - 1.5, gripY - 1.5, 3, 3, '#ffcb96');
    if (motor) {
      const top = seat - bodyH + 1;
      strip(g, hip - 6, top + 1, 14, 3, '#236d86');
      strip(g, hip - 4, top - 1, 10, 3, '#5ba4b8');
      strip(g, hip - 2, top - 1, 5, 1, '#d2efeb');
    }
  }
  g.restore();
}
export function drawBike(
  g: Canvas,
  motor: boolean,
  delivery: HTMLImageElement,
  distance = 0,
  parked = false,
) {
  g.save();
  if (parked) {
    // Parked bikes rest on a side kickstand with a subtle lean.
    g.strokeStyle = '#2c2b33';
    g.lineWidth = 2;
    g.beginPath();
    if (motor) {
      g.moveTo(-4, -7);
      g.lineTo(-12, 1);
    } else {
      g.moveTo(-13, -9);
      g.lineTo(-20, 1);
    }
    g.stroke();
    g.strokeStyle = '#9ea19a';
    g.lineWidth = 1;
    g.beginPath();
    if (motor) {
      g.moveTo(-4, -7);
      g.lineTo(-11, 0);
    } else {
      g.moveTo(-13, -9);
      g.lineTo(-19, 0);
    }
    g.stroke();
    g.rotate(-0.055);
  }
  if (motor) {
    if (delivery.naturalWidth)
      g.drawImage(delivery, 2, 2, 273, 196, -29, -36, 58, 36);
    // Dimensional roof highlight on the rear delivery box and crisp moving wheels.
    face(g, '#b87d28', -28, -31, -25, -34, -12, -34, -15, -31);
    strip(g, -28, -31, 13, 2, '#ffe88d');
    strip(g, -13, -22, 13, 2, '#2d2730');
    strip(g, -12, -22, 10, 1, '#797676');
    strip(g, 18, -22, 4, 3, '#fff6cf');
    for (const x of [-18, 21]) wheel(g, x, -6, 6, distance / 6);
  } else {
    for (const u of [-17.5, 17.5]) {
      disc(g, u + 1, -10, 8.5, '#181922');
      disc(g, u, -9.5, 9.5, '#25232b');
      disc(g, u, -9.5, 7.6, '#c5c8b8');
      disc(g, u, -9.5, 6.5, '#565a5c');
      for (let k = 0; k < 6; k++)
        disc(
          g,
          u + 4.3 * Math.cos((k * Math.PI) / 3 + distance / 9.5),
          -9.5 + 4.3 * Math.sin((k * Math.PI) / 3 + distance / 9.5),
          0.9,
          '#ccc5ac',
        );
      disc(g, u, -9.5, 1.8, '#b6b09f');
    }
    g.strokeStyle = '#204349';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-17.5, -9.5);
    g.lineTo(-7, -21);
    g.lineTo(-2, -9.5);
    g.closePath();
    g.moveTo(-2, -9.5);
    g.lineTo(11.5, -21);
    g.lineTo(17.5, -9.5);
    g.moveTo(-7, -21);
    g.lineTo(11.5, -21);
    g.moveTo(11.5, -21);
    g.lineTo(10, -28);
    g.stroke();
    // Rear carrier rack, teal tube highlights, saddle, handlebar and front basket.
    strip(g, -24, -20, 14, 2, '#3d4c4d');
    strip(g, -7, -21, 19, 1.8, '#73aaa0');
    strip(g, -11, -24, 9, 3, '#2a2021');
    strip(g, -10, -24, 7, 1, '#755f52');
    strip(g, 7, -29, 7, 2, '#cbc3af');
    face(g, '#614435', 13, -24, 25, -24, 23, -16, 15, -16);
    strip(g, 13, -25, 12, 2, '#d7a661');
    strip(g, 14, -21, 10, 1, '#bf9259');
    disc(g, -2, -9.5, 2.6, '#c8ab81');
  }
  g.restore();
}

const c = document.querySelector('canvas')!;
let g = c.getContext('2d')!;
const shops = ['南风花房', '东桥书局', '山茶咖啡', '日和面包', '青禾商店'];
const centers = shops.map((_, i) => (i - 2) * 360);
const accents = ['#547760', '#395367', '#934839', '#c58338', '#386860'];
function rect(x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}
function ground(
  x: number,
  y: number,
  w: number,
  d: number,
  color: string,
  z = 0,
) {
  g.save();
  g.transform(1, 0, 0.36, 0.62, x + 0.36 * y, 0.62 * y - z);
  rect(0, 0, w, d, color);
  g.restore();
}
function box(
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  front: string,
  top: string,
  side = '#795744',
  z = 0,
) {
  g.save();
  g.translate(x + 0.36 * y, 0.62 * y - z);
  g.save();
  g.transform(0.36, 0.62, 0, 1, 0, 0);
  rect(-d, -h, d, h, side);
  g.restore();
  rect(0, -h, w, h, front);
  rect(0, -1, w, 1, '#381c244f');
  rect(0, -h, 1, h, '#482b2d55');
  g.restore();
  ground(x, y - d, w, d, top, z + h);
}
function textAt(t: string, x: number, y: number, size = 14, color = '#fff5d8') {
  g.fillStyle = color;
  g.font =
    size <= 14
      ? size + 'px "Fusion Pixel 12px Proportional zh_hans",sans-serif'
      : 'bold ' + size + 'px "Microsoft Yahei",sans-serif';
  g.textAlign = 'center';
  g.fillText(t, x, y);
}
// Room, ground and shop faces are materials. No baked-in camera or actors.
const material = {
  props: load('street/props'),
  facade: load('street/front'),
  paving: load('street/paving'),
  cafe: load('street/cafe'),
  terrace: load('street/near'),
  asphalt: load('tex3d/ground/asphalt'),
  wood: load('tex3d/ground/wood_floor'),
  rug: load('tex3d/props/room_rug'),
  foliage: load('tex3d/props/plant_fg'),
  parked: load('sprites/vehicles/ebike'),
  sedan: load('sprites/vehicles/sedan'),
  van: load('sprites/vehicles/van'),
  tile: load('tex3d/walls/facade_bianli'),
  brick: load('tex3d/walls/facade_chaofen'),
};
function load(path: string) {
  const bitmap = new Image();
  bitmap.src = './assets/' + path + '.png';
  return bitmap;
}
function stamp(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (img.naturalWidth) g.drawImage(img, x, y, w, h);
}
function tile(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
) {
  if (!img.naturalWidth) return;
  const fill = g.createPattern(img, 'repeat');
  if (!fill) return;
  fill.setTransform(new DOMMatrix().scale(scale));
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}
function plane(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  d: number,
  scale: number,
  z = 0,
) {
  g.save();
  g.transform(1, 0, 0.36, 0.62, 0, -z);
  tile(img, x, y, w, d, scale);
  g.restore();
}
function shade(x: number, y: number, w: number, h: number, alpha: number) {
  g.save();
  g.translate(x, y);
  g.scale(w, h);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, 'rgba(12,9,22,' + alpha + ')');
  grad.addColorStop(1, 'rgba(12,9,22,0)');
  g.fillStyle = grad;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
// Screen-space dimensions at the locked 1:1 camera. Measure upright
// heights separately from foreshortened top surfaces and ground shadows.
const PERSON = 36;
const FLOOR = 3 * PERSON;
const heights = [3, 2, 3, 2, 3].map((n) => n * FLOOR);
const SEDAN = { length: 146, height: 43 };
const VAN = { length: 156, height: 46 };
const LAMP_TOP = 127 - 3 * PERSON;
function backdrop() {
  for (let row = 0; row < 2; row++) {
    for (let j = -10; j <= 10; j++) {
      const x = j * 185 + row * 78;
      const h = 230 + Math.floor(noise(j + row) * 4) * 79;
      const bottom = -244 + row * 143;
      const face = j % 2 ? material.tile : material.brick;
      box(
        x - 0.36 * (bottom / 0.62),
        bottom / 0.62,
        183,
        100,
        h,
        '#696361',
        '#967e66',
        '#403f49',
      );
      if (face.naturalWidth)
        g.drawImage(face, 0, 0, 192, 253, x, bottom - h, 183, h);
      rect(x, bottom - h, 183, h, row ? '#22304688' : '#58637685');
      for (let a = 0; a < 4; a++)
        rect(x + 12 + a * 41, bottom - h - 15, 29, 15, '#504b45');
      if (j % 2) tree(x + 69, bottom / 0.62 + 16, 70);
    }
  }
  rect(-2200, -830, 4400, 730, '#403e514f');
}
function shop(x: number, i: number) {
  const h = heights[i],
    w = [246, 272, 266, 242, 259][i],
    left = x - w / 2;
  const col = [1, 0, 1, 2, 0][i];
  const img = material.facade;
  // Roof and side share the projection of the old demo. Front faces use
  // separate UV regions so the door stays 54px tall for every roof height.
  box(left, 0, w, 171, h, '#765040', '#635e58', '#302431');
  if (img.naturalWidth) {
    g.save();
    g.translate(left, 0);
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    g.drawImage(img, 1026, 0, 506, 573, -171, -h, 171, h);
    rect(-171, -h, 171, h, '#151626b0');
    for (let k = -160; k < 0; k += 46) rect(k, -h, 4, h, '#15142175');
    g.restore();
    const sx = [0, 526, 1020][col],
      sw = [525, 483, 516][col];
    const dx = [-9, -10, 0][col];
    g.save();
    g.beginPath();
    g.rect(left, -h, w, h);
    g.clip();
    // Keep the walking scale independent of the awning and lintel height.
    const u = left + dx;
    g.drawImage(img, sx, 580, sw, 164, u, -FLOOR, w + 10, FLOOR - 58);
    g.drawImage(img, sx, 744, sw, 260, u, -58, w + 10, 54);
    g.drawImage(img, sx, 1004, sw, 20, u, -4, w + 10, 4);
    if (i > 0 && i < 4) {
      const signX = [39, 539, 1047][col];
      g.drawImage(img, signX, 584, 441, 89, x - 103, -104, 206, 28);
    }
    const sy = h > 300 ? 0 : 305;
    g.drawImage(img, sx, sy, sw, 580 - sy, left, -h, w, h - FLOOR);
    g.restore();
  }
  if (i === 0 || i === 4) {
    rect(left, -FLOOR, w, 36, accents[i]);
    rect(left, -101, w, 2, '#e7d499');
    textAt(shops[i], x, -80, 20);
  }
  // Tiled parapets and utility sheds sit above the apartment walls.
  plane(material.paving, left, -171, w, 171, 0.28, h);
  ground(left, -171, w, 171, '#39273766', h);
  box(left - 4, 3, w + 8, 9, 6, '#51382f', '#d4b486', '#3f3741', h);
  box(left + 24, -51, 72, 57, 29, '#775446', '#d6ba8b', '#302836', h);
  for (let j = 0; j < 7; j++)
    rect(left + 10 + j * 8, -h - 55, 4, 19, '#3a2c29');
  stamp(material.terrace, left - 30, -h - 112, w + 18, 120);
  shade(x, 7, w * 0.82, 12, 0.57);
  for (const sign of [-1, 1]) {
    const u = x + sign * (w / 2 - 4);
    rect(u, -h, 4, h, '#3e3029');
    rect(u + 1, -h, 1, h, '#cf9360');
    for (let y = 12; y < h; y += 48) rect(u - 1, -y, 6, 3, '#302729');
  }
}
function street() {
  ground(-3200, -2000, 6400, 4000, '#655b50');
  plane(material.paving, -2800, -700, 5600, 2700, 0.24);
  ground(-2800, -650, 5600, 650, '#1319278f');
  backdrop();
  plane(material.asphalt, -2800, 218, 5600, 284, 1.5);
  ground(-2800, 218, 5600, 284, '#7a70604a');
  for (let y of [218, 496]) ground(-2400, y, 4800, 6, '#fff2d1');
  for (let x = -1600; x < 1600; x += 84) ground(x, 358, 48, 4, '#e5bf78');
  for (let y = 234; y < 490; y += 24) ground(132, y, 96, 13, '#eee5cf');
  paving();
  for (const x of centers) {
    ground(x - 126, -35, 251, 56, '#1c172149');
    shade(x + 133, -22, 107, 138, 0.68);
  }
  centers.forEach(shop);
  for (const [x, y, w, d] of [
    [-206, 97, 82, 13],
    [58, 35, 51, 11],
    [310, 178, 90, 12],
    [-420, 276, 131, 16],
    [113, 308, 78, 8],
    [-675, 326, 94, 16],
    [640, 195, 74, 13],
  ])
    puddle(x, y, w, d);
  for (const x of centers) {
    shade(x, 136, 209, 10, 0.57);
    shade(x, 311, 183, 15, 0.53);
  }
  contactShadows();
  streetscape();
  fixtures();
  cables();
}
function draw() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(
    c.width / 2 - camera.x - 0.36 * camera.y,
    c.height / 2 - 0.62 * camera.y,
  );
  if (inside) {
    if (block.height !== 1900) paintBlock();
    room();
  } else {
    outdoors();
    foreground();
  }
  lighting();
  if (!inside && period !== 1) {
    g.save();
    g.globalAlpha = period === 3 ? 0.69 : 0.46;
    for (const p of walkers) if (p.wait <= 0) person(p);
    g.globalAlpha = 0.92;
    person(player);
    g.restore();
  }
  g.resetTransform();
  focus();
  minimap();
  hud();
}
function resize() {
  c.width = innerWidth;
  c.height = innerHeight;
  draw();
}
onresize = resize;

function sprite(name: string) {
  const img = new Image();
  img.src = './assets/sprites/' + name + '.png';
  return img;
}
const player = {
  stride: 0,
  moving: false,
  x: 0,
  y: 120,
  img: sprite('hero/entrepreneur'),
  dir: 1,
};
const camera = { x: 0, y: 120 };
const keys = new Set<string>();
onkeydown = (e) => keys.add(e.key.toLowerCase());
onkeyup = (e) => keys.delete(e.key.toLowerCase());
onblur = () => keys.clear();
function person(p: typeof player) {
  g.save();
  g.translate(p.x + 0.36 * p.y, 0.62 * p.y);
  g.fillStyle = '#38201466';
  g.beginPath();
  const step = p.moving
    ? [0, 1, 2, 1, 0, -1, -2, -1][Math.floor(p.stride / 3) % 8]
    : 0;
  g.ellipse(
    step * 0.4,
    0,
    11 + Math.abs(step),
    4 - Math.abs(step) * 0.4,
    0,
    0,
    7,
  );
  g.fill();
  g.scale(p.dir, 1);
  if (p.img.naturalWidth) {
    const w = (PERSON * p.img.width) / p.img.height;
    const h = p.img.height,
      bob = Math.abs(step) === 2 ? 1 : 0;
    if (!p.moving) g.drawImage(p.img, -w / 2, -PERSON, w, PERSON);
    else {
      for (const side of [-1, 1]) {
        g.save();
        g.translate(side * w * 0.14, -10 + bob);
        g.rotate(-side * step * 0.19);
        const lift = side * step < 0 ? 2 : 0;
        g.drawImage(
          p.img,
          side < 0 ? 0 : p.img.width / 2,
          h * 0.72,
          p.img.width / 2,
          h * (inside ? 0.23 : 0.34),
          side < 0 ? -w * 0.36 : -w * 0.14,
          0,
          w / 2,
          10 - bob - lift,
        );
        g.restore();
      }
      g.drawImage(p.img, 0, 0, p.img.width, h * 0.75, -w / 2, -36 + bob, w, 27);
    }
    if ('pause' in p && Number(p.pause) > 0) {
      const hand = Math.round(Math.sin(last * 0.007));
      rect(4, -18 + hand, 6, 8, '#242536');
      rect(5, -17 + hand, 4, 5, '#c0e5de');
      rect(4, -12 + hand, 4, 3, '#ecb881');
    }
  }
  g.restore();
}
let last = performance.now();
function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  const dx = down('d', 'arrowright') - down('a', 'arrowleft'),
    dy = down('s', 'arrowdown') - down('w', 'arrowup');
  const oldX = player.x,
    oldY = player.y;
  if (dx) player.dir = dx;
  const speed = (185 * dt) / Math.max(1, Math.hypot(dx, dy));
  if (inside) {
    const x = player.x + dx * speed,
      y = player.y + dy * speed;
    const free = (a: number, b: number) =>
      Math.abs(a) < 378 &&
      b > 12 &&
      b < 548 &&
      !furniture.some(
        ([u, v, w, d]) =>
          a > u - 11 && a < u + w + 11 && b > v - d - 10 && b < v + 10,
      );
    if (free(x, player.y)) player.x = x;
    if (free(player.x, y)) player.y = y;
  } else {
    player.x = Math.max(-850, Math.min(850, player.x + dx * speed));
    player.y = Math.max(10, Math.min(665, player.y + dy * speed));
  }
  const distance = Math.hypot(player.x - oldX, player.y - oldY);
  player.moving = distance > 0;
  player.stride += distance * 0.58;
  for (const axis of ['x', 'y'] as const)
    camera[axis] +=
      ((inside
        ? (axis === 'x' ? 0 : 210) + 0.16 * player[axis]
        : player[axis]) -
        camera[axis]) *
      (1 - Math.exp(-9 * dt));
  if (!inside) traffic(dt);
  draw();
  requestAnimationFrame(tick);
}

function minimap() {
  g.save();
  g.translate(c.width - 210, 24);
  rect(0, 0, 186, 104, '#151715bb');
  g.strokeStyle = '#ffffff55';
  g.strokeRect(0.5, 0.5, 185, 103);
  for (const y of [47, 66]) rect(8, y, 170, 1, '#ddddcc88');
  for (const x of centers) rect(91 + x * 0.09, 23, 4, 4, '#eadccc');
  g.fillStyle = '#ffcb58';
  g.beginPath();
  g.arc(
    inside ? 93 : 93 + player.x * 0.09,
    inside ? 24 : 24 + player.y * 0.09,
    4,
    0,
    7,
  );
  g.fill();
  g.restore();
}

function hud() {
  rect(24, 24, 296, 40, '#191915bc');
  textAt(
    ['清晨  06:15', '正午  12:00', '黄昏  18:20', '夜晚  21:30'][period],
    82,
    49,
    14,
  );
  textAt('¥  3,200', 182, 49);
  textAt('创业者', 268, 49);
  for (const x of [137, 226]) rect(x, 35, 1, 18, '#ffffff55');
  const x = c.width - 42;
  rect(x - 17, 146, 34, 126, '#19191599');
  g.strokeStyle = '#fff3de';
  g.lineWidth = 1.5;
  g.strokeRect(x - 6, 157, 12, 19);
  rect(x - 2, 172, 4, 1, 'white');
  g.strokeRect(x - 9, 203, 18, 12);
  g.strokeRect(x - 4, 199, 8, 4);
  for (let i = 0; i < 3; i++) rect(x - 8, 245 + i * 5, 16, 1, 'white');
  g.shadowColor = '#24160e';
  g.shadowBlur = 5;
  textAt(
    'WASD / 方向键移动     ·     E 进出山茶咖啡    ·    1–4 时段    ·    R 雨景',
    c.width / 2,
    c.height - 30,
    13,
  );
  g.shadowBlur = 0;
}

let inside = false;
const furniture = [
  [-310, 80, 156, 28, 46],
  [-300, 170, 189, 30, 23],
  [150, 75, 120, 26, 46],
  ...[-235, 214].flatMap((x) => [
    [x - 24, 356, 48, 40, 18],
    [x - 55, 349, 24, 24, 10],
    [x + 31, 349, 24, 24, 10],
  ]),
  [163, 510, 86, 32, 12],
];
const roomView = document.createElement('canvas');
function cafeShell() {
  if (!roomView.width || roomView.height !== 1060) {
    roomView.width = 2100;
    roomView.height = 1060;
    const ctx = roomView.getContext('2d')!;
    ctx.filter = 'blur(8px)';
    ctx.drawImage(block, 950, 270, 2100, 1060, 0, 0, 2100, 1060);
  }
  rect(-3000, -3000, 6000, 6000, '#100f18');
  g.drawImage(roomView, -1080, -500, 2160, 1280);
  rect(-3000, -3000, 6000, 6000, period === 3 ? '#090a18ed' : '#100e17ce');
  shade(80, 300, 730, 226, 1);
  box(-420, 560, 840, 560, 21, '#352320', '#634433', '#191823', -21);
  plane(material.wood, -410, 0, 820, 560, 2);
  ground(-410, 0, 820, 560, '#441b1826');
  for (let k = 0; k < 10; k++) {
    ground(-400 + k * 80, 535, 77, 24, '#2e1d208a');
    ground(-400 + k * 80, 535, 77, 2, '#e0ba75a1');
  }
  box(-420, 0, 840, 24, 203, '#8d5641', '#af784b');
  plane(material.wood, -420, -24, 840, 24, 1, 203);
  const wall = material.cafe;
  if (wall.naturalWidth)
    g.drawImage(wall, 0, 0, 1774, 445, -402, -201, 804, 201);
  if (period === 3) rect(143, -201, 257, 201, '#0a1937a6');
  for (const x of [-420, 400]) {
    box(x, 560, 20, 560, 125, '#633625', '#edb982', '#5e4736');
    g.save();
    g.translate(x, 0);
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    if (wall.naturalWidth)
      g.drawImage(wall, 100, 450, 1600, 432, 0, -125, 560, 125);
    rect(0, -125, 560, 125, x < 0 ? '#2010188c' : '#150e13ad');
    for (let j = 0; j < 7; j++) rect(j * 88, -125, 8, 125, '#41291f');
    g.restore();
    plane(material.wood, x, 0, 20, 560, 1.2, 125);
  }
  shade(0, 0, 577, 76, 0.86);
  for (const x of [-360, 370]) {
    g.save();
    g.transform(1, 0, 0.58, 1, x, 138);
    shade(0, 0, 84, 254, 0.65);
    g.restore();
  }
  g.save();
  g.transform(1, 0, 0.36, 0.62, 0, 0);
  stamp(material.rug, -346, 227, 692, 218);
  rect(-346, 227, 692, 218, '#34151c59');
  g.restore();
  // window mullions interrupt the light on the floor
  if (period !== 3) {
    g.save();
    g.globalCompositeOperation = 'screen';
    g.transform(1, 0, -0.66, 1, 0, 0);
    for (let i = 0; i < 4; i++) {
      const x = 157 + 60 * i;
      const shaft = g.createLinearGradient(x, 0, x, 296);
      shaft.addColorStop(0, '#ffce745c');
      shaft.addColorStop(1, '#f6be5110');
      g.fillStyle = shaft;
      for (const y of [0, 76, 152, 228]) g.fillRect(x, y, 54, 70);
    }
    g.restore();
  }
  prop(2, -330, 74, 49, 61);
  prop(2, 393, 77, 46, 54);
}
function room() {
  cafeShell();
  function item([x, y, w, d, h]: number[], i: number) {
    const u = x + 0.36 * y,
      v = 0.62 * y;
    shade(u + w / 2 - d * 0.17, v - 3, w * 0.81, d * 0.36, 0.89);
    if (i === 0 || i === 2) {
      // Low book cabinets leave the menu and the top of the window visible.
      const height = h;
      box(x, y, w, d, height, '#4b2820', '#aa683b', '#331f19');
      plane(material.wood, x, y - d, w, d, 1.1, height);
      if (material.cafe.naturalWidth)
        g.drawImage(
          material.cafe,
          i === 0 ? 0 : 1010,
          456,
          i === 0 ? 740 : 604,
          297,
          u,
          v - height,
          w,
          height,
        );
      prop(2, u + w - 15, v - height - 3, 22, 25);
      for (let j = 0; j < 3; j++) cup(u + 16 + j * 12, v - height - 4);
    } else if (i === 1) {
      box(x, y, w, d, h, '#794226', '#986343', '#341c14');
      tile(material.wood, u, v - h, w, h, 1);
      plane(material.wood, x - 3, y - d, w + 6, d, 1, h);
      rect(u - 3, v - h, w + 6, 2, '#e7a366');
      counter(u, v - h, w);
    } else if (i === 3 || i === 6) {
      // Front tabletop edge is 18px above the feet. The rest of this
      // sprite shows depth, cups and the vase above the tabletop.
      prop(5, u + w / 2 - d * 0.18, v, 49, 51);
    } else if (i === 9) {
      prop(4, u + w / 2 - d * 0.18, v, w, 37);
    } else {
      prop(4, u + w / 2 - d * 0.18, v, 26, 31);
    }
    if (i === 4 || i === 8 || i === 9) {
      const img = walkers[i === 9 ? 1 : i === 4 ? 4 : 0].img;
      const u = x + 0.36 * y + w / 2 - d * 0.18,
        v = 0.62 * y - h - 2;
      if (img.naturalWidth)
        g.drawImage(
          img,
          0,
          0,
          img.width,
          img.height * 0.75,
          u - 8,
          v - 24,
          16,
          26,
        );
      for (const d of [-5, 2]) {
        rect(u + d, v, 5, 8, '#353949');
        rect(u + d, v + 6, 8, 4, '#31262b');
      }
    }
  }
  furniture.forEach((f, i) => {
    if (f[1] < player.y) item(f, i);
  });
  person(player);
  furniture.forEach((f, i) => {
    if (f[1] >= player.y) item(f, i);
  });
  for (const x of [-165, 138]) {
    rect(x, -194, 2, 96, '#453629');
    g.fillStyle = '#87432a';
    g.beginPath();
    g.arc(x, -85, 14, Math.PI, 2 * Math.PI);
    g.fill();
    rect(x - 12, -86, 24, 3, '#ffd166');
    rect(x - 6, -84, 12, 4, '#ffffc3');
    halo(x, -79, 67, '#ffae437f');
    const glow = g.createRadialGradient(x, -85, 1, x, -85, 152);
    glow.addColorStop(0, '#fff7ae85');
    glow.addColorStop(1, '#ffbf3800');
    g.fillStyle = glow;
    g.fillRect(x - 155, -240, 310, 310);
  }
  ground(-48, 536, 96, 24, '#ca8852');
  ground(-44, 539, 88, 17, '#723a30');
  for (let i = 0; i < 3; i++) {
    const x = 22 + i * 58;
    halo(x, -145, 61, '#fc86304f');
  }
  prop(2, -179, 370, 51, 63);
  prop(2, 550, 364, 53, 66);
  prop(2, 436, 359, 39, 43);
  halo(155, 342, 69, '#ffc8727c', 0.32);
  halo(315, -164, 172, '#ffb85248');
}
addEventListener('keydown', (e) => {
  if (e.repeat || e.key.toLowerCase() !== 'e' || Math.abs(player.x) > 52)
    return;
  if (inside ? player.y < 490 : player.y > 135) return;
  inside = !inside;
  camera.x = player.x = 0;
  camera.y = player.y = inside ? 512 : 68;
});

const walkers = [
  'student',
  'commuter',
  'auntie',
  'elder',
  'office_lady',
  'student_amber',
  'auntie_navy',
  'commuter_teal',
].map((name, i) => {
  const a = centers[i % 5],
    b = centers[(i + 2) % 5];
  const path = [
    [a, 0],
    [a, 115],
    [b, 115],
    [b, 0],
    [b, 115],
    [180, 115],
    [180, 570],
    [180, 115],
    [a, 115],
  ];
  const index = [1, 2, 2, 5, 6, 3, 1, 8][i];
  return {
    stride: i * 4,
    moving: false,
    pause: i === 6 ? 2 : 0,
    x: path[index][0],
    y: path[index][1],
    dir: 1,
    img: sprite('walkers/' + name),
    index,
    path,
    wait: i === 5 ? 2 : 0,
    name: ['小叶', '陈先生', '阿芳', '林伯', '周姐', '小许', '沈姨', '阿杰'][i],
  };
});
const cars = [
  { x: -350, y: 434, dir: 1, color: '#b34832' },
  { x: 355, y: 294, dir: -1, color: '#397574' },
];
function traffic(dt: number) {
  for (const p of walkers) {
    p.moving = false;
    if (p.pause > 0) {
      p.pause -= dt;
      continue;
    }
    if (p.wait > 0) {
      p.wait -= dt;
      continue;
    }
    const next = (p.index + 1) % p.path.length,
      [x, y] = p.path[next];
    const dx = x - p.x,
      dy = y - p.y,
      d = Math.hypot(dx, dy);
    if (dx) p.dir = Math.sign(dx);
    if (d <= dt * 66) {
      p.x = x;
      p.y = y;
      p.index = next;
      if (!y) p.wait = 3;
      if (next === 2 || next === 8) p.pause = 1.5 + noise(x) * 2;
    } else {
      p.moving = true;
      p.stride += dt * 66;
      p.x += (dx * dt * 66) / d;
      p.y += (dy * dt * 66) / d;
    }
  }
  for (const car of cars) {
    const blocked = [...walkers, player].some((p) => {
      const ahead = (p.x - car.x) * car.dir;
      return ahead >= 0 && ahead < 106 && Math.abs(p.y - car.y) < 61;
    });
    if (!blocked) car.x += dt * 168 * car.dir;
    if (car.x * car.dir > 1750) car.x = -1750 * car.dir;
  }
}
// Stretch body panels between wheels, keeping the original round tyres.
function vehicleSprite(dir: number) {
  const car = dir > 0,
    img = car ? material.sedan : material.van;
  if (!img.naturalWidth) return;
  const { length, height } = car ? SEDAN : VAN;
  const src = car ? [2, 79, 110, 121, 161, 196, 285] : [2, 103, 185, 285];
  const dst = car ? [0, 27, 59, 63, 94, 115, length] : [0, 32, 124, length];
  shade(0, 0, length * 0.64, 13, 0.92);
  for (let k = 0; k < src.length - 1; k++) {
    g.drawImage(
      img,
      src[k],
      2,
      src[k + 1] - src[k],
      img.height - 4,
      dst[k] - length / 2,
      -height,
      dst[k + 1] - dst[k],
      height,
    );
  }
}
function vehicles() {
  for (const { x, y, dir } of cars) {
    g.save();
    g.translate(x + 0.36 * y, 0.62 * y);
    g.scale(dir, 1);
    vehicleSprite(dir);
    g.restore();
  }
}
function outdoors() {
  paintBlock();
  const people = [...walkers.filter((p) => p.wait <= 0), player];
  for (const p of people) if (p.y < 260) person(p);
  chat();
  vehicles();
  for (const p of people) if (p.y >= 260) person(p);
  for (const p of walkers)
    if (p.wait <= 0 && Math.hypot(player.x - p.x, player.y - p.y) < 68) {
      const x = p.x + 0.36 * p.y,
        y = 0.62 * p.y;
      rect(x - 26, y - 61, 52, 19, '#231812bb');
      textAt(p.name, x, y - 47, 12);
    }
}

function prop(
  index: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const [sx, sy, sw, sh] = [
    [0, 7, 517, 512],
    [530, 45, 472, 479],
    [1028, 0, 508, 533],
    [16, 641, 475, 320],
    [513, 598, 510, 350],
    [1096, 566, 367, 416],
  ][index];
  if (material.props.naturalWidth)
    g.drawImage(
      material.props,
      sx,
      sy,
      sw,
      sh,
      x - width / 2,
      y - height,
      width,
      height,
    );
}
function tree(x: number, y: number, size: number) {
  shade(x + 0.36 * y, 0.62 * y, 1.22 * size, 0.36 * size, 0.9);
  prop(0, x + 0.36 * y, 0.62 * y, size * 1.85, size * 2);
}
function streetscape() {
  for (const [i, x] of centers.entries()) {
    if (i !== 2 && i !== 4) tree(x - 173, 58, i === 3 ? 60 : 72);
    for (const dir of [-1, 1]) {
      const u = x + dir * 103;
      shade(u, 13, 59, 10, 0.8);
      prop(2, u, 15, dir === 1 ? 50 : 43, dir === 1 ? 52 : 40);
    }
    if (i === 0 || i === 3) stall(x - 30, 125);
    else {
      const u = x - (x === 0 ? 49 : 82);
      shade(u - 5, 118, 37, 6, 0.88);
      prop(3, u, 118, 46, 26);
    }
    if (i === 2 || i === 4) prop(2, x + 145, 394, 79, 71);
    if (i % 2) tree(x + 99, 747, 66);
  }
}
const blurLayer = document.createElement('canvas');
const blur = blurLayer.getContext('2d')!;
function focus() {
  const w = c.width,
    h = c.height;
  // Blur only the distant roofline and nearest foreground.
  const band = Math.ceil(h * (inside ? 0.23 : 0.34));
  if (blurLayer.width !== w || blurLayer.height !== band) {
    blurLayer.width = w;
    blurLayer.height = band;
  }
  for (const y of [0, h - band]) {
    blur.clearRect(0, 0, w, band);
    blur.save();
    blur.filter = inside ? 'blur(3px)' : 'blur(5px)';
    blur.drawImage(c, 0, y, w, band, 0, 0, w, band);
    blur.restore();
    const mask = blur.createLinearGradient(0, y ? band : 0, 0, y ? 0 : band);
    mask.addColorStop(0, 'black');
    mask.addColorStop(1, 'transparent');
    blur.save();
    blur.globalCompositeOperation = 'destination-in';
    blur.fillStyle = mask;
    blur.fillRect(0, 0, w, band);
    blur.restore();
    g.drawImage(blurLayer, 0, y);
  }
  const edge = g.createRadialGradient(
    w * 0.5,
    h * 0.48,
    h * 0.19,
    w * 0.5,
    h * 0.48,
    Math.hypot(w, h) * 0.55,
  );
  edge.addColorStop(0, '#08091b00');
  edge.addColorStop(0.55, '#0a0a1628');
  edge.addColorStop(1, '#06061499');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  const tint = g.createLinearGradient(0, 0, 0, h);
  tint.addColorStop(0, period === 3 ? '#422e710d' : '#ffdfa512');
  tint.addColorStop(0.5, '#ffbf5302');
  tint.addColorStop(1, '#2312213f');
  g.fillStyle = tint;
  g.fillRect(0, 0, w, h);
}
// Cache world-space scenery separately from people, traffic and camera effects.
const block = document.createElement('canvas');
function paintBlock() {
  if (!block.width || block.height !== 1900) {
    block.width = 4000;
    block.height = 1900;
    const screen = g;
    g = block.getContext('2d')!;
    g.translate(2000, 850);
    street();
    bakeLights();
    roomView.height = 0;
    g = screen;
  }
  rect(-4000, -2000, 8000, 4000, '#858e63');
  g.drawImage(block, -2000, -850);
}
function noise(i: number) {
  const v = Math.sin(i * 74.371 + 3.24) * 9452;
  return v - Math.floor(v);
}
function line(
  x: number,
  y: number,
  u: number,
  v: number,
  color: string,
  width = 2,
) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(u, v);
  g.stroke();
}
function ring(x: number, y: number, r: number, color: string, width = 2) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.stroke();
}
function paving() {
  for (let i = 0; i < 6000; i++) {
    const y = noise(i) * 720;
    ground(
      noise(i + 70) * 2300 - 1150,
      y,
      1 + noise(i + 9) * 5,
      2,
      i % 2 ? '#2a23302b' : '#fff1ce36',
    );
  }
  for (let y = 234; y < 490; y += 24)
    for (let i = 0; i < 23; i++)
      ground(
        132 + noise(y + i) * 93,
        y + noise(i + y * 3) * 12,
        1 + noise(i) * 6,
        2,
        '#676665aa',
      );
  for (const x of centers) {
    g.save();
    g.translate(x - 32, 194);
    g.scale(1, 0.62);
    ring(0, 0, 16, '#373d41', 4);
    ring(0, 0, 13, '#999180');
    for (let v = -8; v <= 8; v += 4) rect(-9, v, 18, 2, '#414445');
    g.restore();
    for (const y of [208, 503]) {
      for (let k = 0; k < 10; k++)
        ground(x - 180 + k * 36, y, 34, 9, '#b8ad98');
      for (let k = 0; k < 10; k++) ground(x + 26 + k * 3, y, 2, 9, '#484441');
    }
  }
}
function cycle(x: number, y: number, motor: boolean) {
  g.save();
  g.translate(x, y);
  shade(0, 0, 26, 4, 0.72);
  if (motor) {
    if (material.parked.naturalWidth)
      g.drawImage(material.parked, 2, 2, 273, 196, -20, -27, 40, 27);
  } else {
    for (const u of [-12, 12]) {
      ring(u, -7, 6, '#232833', 2);
      ring(u, -7, 4, '#bba88c', 1);
    }
    const paint = '#317586';
    line(-12, -7, -5, -16, paint);
    line(-5, -16, 0, -7, paint);
    line(-12, -7, 0, -7, paint);
    line(0, -7, 9, -17, paint);
    line(12, -7, 8, -21, '#333741');
    rect(5, -22, 7, 2, '#34323d');
    rect(-10, -18, 9, 3, '#352c2a');
    rect(10, -20, 8, 5, '#95704b');
  }
  g.restore();
}
function stall(x: number, y: number) {
  shade(x - 4, y, 43, 8, 0.83);
  prop(1, x, y, 65, 59);
}
function fixtures() {
  for (const [i, x] of centers.entries()) {
    const u = x + 120,
      top = LAMP_TOP;
    rect(u - 2, top + 4, 4, 104, '#354043');
    rect(u - 5, 116, 10, 11, '#384242');
    rect(u - 24, top + 1, 26, 3, '#333a40');
    rect(u - 27, top + 4, 12, 11, '#584836');
    rect(u - 25, top + 6, 8, 7, '#ffde91');
    rect(u - 29, top, 16, 4, '#373433');
    box(x - 38, 195, 13, 10, 20, '#426659', '#90a58b');
    rect(x + 34, 103, 9, 3, '#1c3738');
    if (i % 2 === 0) {
      rect(x + 154, 114, 6, 13, '#b93926');
      rect(x + 151, 117, 12, 4, '#98251f');
      rect(x + 153, 111, 8, 3, '#f3763d');
    }
    if (i !== 1) cycle(x - 55, 39, true);
    if (i !== 3) cycle(x - 104, 47, i % 2 !== 0);
    if (i === 1) stall(x + 82, 369);
    else {
      cycle(x + 27, 364, true);
      cycle(x + 80, 359, false);
    }
    if (i % 2 === 0) {
      const a = x - 127;
      rect(a, -210, 8, 246, '#645649');
      rect(a, -210, 3, 246, '#917f68');
      rect(a - 17, -199, 44, 5, '#423a37');
      for (let j = 0; j < 3; j++) {
        rect(a - 12 + j * 15, -207, 6, 9, '#465059');
        g.strokeStyle = '#292637cb';
        g.lineWidth = j === 1 ? 2 : 1.3;
        g.beginPath();
        g.moveTo(a, -196 + j * 9);
        g.quadraticCurveTo(a + 350, -84 + j * 15, a + 720, -196 + j * 9);
        g.stroke();
      }
      for (let j = 0; j < 4; j++) rect(a, 3 + j * 7, 8, 4, '#f3b432');
    }
    rect(x + 113, -111, 49, 5, '#372a28');
    rect(x + 113, -48, 49, 4, '#372a28');
    rect(x + 117, -110, 3, 67, '#42322a');
    rect(x + 123, -110, 2, 67, '#8e6750');
    rect(x + 145, -108, 24, 67, '#54322c');
    rect(x + 147, -106, 20, 63, '#ffd996');
    [...['花房', '书局', '咖啡', '面包', '商店'][i]].forEach((t, j) =>
      textAt(t, x + 157, -82 + j * 23, 16, '#923627'),
    );
  }
}
let period = 1,
  rain = false;
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (/^[1-4]$/.test(e.key)) period = Number(e.key) - 1;
  if (e.key.toLowerCase() === 'r') rain = !rain;
});
function halo(x: number, y: number, r: number, color: string, ratio = 1) {
  g.save();
  g.translate(x, y);
  g.scale(1, ratio);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, '#ff9c3100');
  g.fillStyle = glow;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}
// Old shopkeepers' lanterns follow the sag in the service cable.
const lanterns = [
  [-568, -140],
  [-501, -128],
  [194, -140],
  [482, -145],
];
function cables() {
  for (const [x, y] of lanterns) {
    const a = x < -127 ? -847 : -127;
    const t = (x - a) / 720;
    const top = -196 + 2 * t * (1 - t) * 112;
    line(x, top, x, y + 3, '#322127', 1);
    rect(x - 6, y - 1, 12, 4, '#4e2c24');
    rect(x - 4, y + 20, 8, 3, '#502722');
    rect(x - 2, y + 23, 4, 8, '#a53621');
    for (let k = -10; k <= 10; k++) {
      const b = Math.round(10 * Math.sqrt(1 - (k / 11) ** 2));
      rect(x - b, y + 11 + k, 2 * b, 1, k % 3 === 0 ? '#831e16' : '#c2361d');
    }
    rect(x - 5, y + 4, 3, 11, '#ff9651');
    rect(x + 2, y + 7, 1, 8, '#ff9942');
  }
}
function sunlight() {
  // Slanted light falls across the lane between the taller blocks.
  g.save();
  const light = g.createLinearGradient(-510, -160, 484, 350);
  for (const [t, color] of [
    [0, '#0b112368'],
    [0.19, '#16192960'],
    [0.285, '#362b382a'],
    [0.31, '#ffda8010'],
    [0.34, '#42365037'],
    [0.38, '#26243821'],
    [0.49, '#ffd17f22'],
    [0.56, '#44324423'],
    [0.62, '#0e172977'],
    [0.7, '#1e1c2a73'],
    [0.8, '#6d502a12'],
    [1, '#0b13236a'],
  ] as const)
    light.addColorStop(t, color);
  g.fillStyle = light;
  g.fillRect(-2600, -880, 5200, 2200);
  g.globalCompositeOperation = 'screen';
  for (const [x, w] of [
    [-85, 250],
    [65, 44],
    [345, 120],
    [-245, 24],
  ]) {
    g.save();
    g.translate(x, 0);
    g.transform(1, 0, -0.51, 1, 0, 0);
    const beam = g.createLinearGradient(-w, 0, w, 0);
    beam.addColorStop(0, '#ffcb6300');
    beam.addColorStop(0.5, '#ffd98216');
    beam.addColorStop(1, '#ffcb6300');
    g.fillStyle = beam;
    g.fillRect(-w, -560, w * 2, 1050);
    g.restore();
  }
  g.restore();
}
function puddle(x: number, y: number, width: number, depth: number) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  for (let i = 0; i < 55; i++) {
    const a = (i * Math.PI * 2) / 55;
    const r = 0.55 + 0.45 * noise(x + i);
    g.lineTo(Math.cos(a) * width * r, Math.sin(a) * depth * r);
  }
  g.closePath();
  g.clip();
  rect(-width, -depth, width * 2, depth * 2, '#172537ad');
  g.globalAlpha = 0.58;
  g.scale(1, -1);
  g.drawImage(
    block,
    2000 + x - width,
    850 - 138,
    width * 2,
    138,
    -width,
    -depth,
    width * 2,
    depth * 2,
  );
  g.globalAlpha = 1;
  for (let i = 0; i < 11; i++)
    rect(
      (noise(i) - 0.5) * width * 1.5,
      (noise(x + i) - 0.5) * depth * 2,
      3 + noise(i + 2) * 18,
      1,
      '#fff7db97',
    );
  g.restore();
}
function contactShadows() {
  for (const [i, x] of centers.entries()) {
    shade(x, 4, 175, 14, 0.38);
    shade(x + 112, 126, 23, 6, 0.84);
    line(x + 121, 126, x + 12, 167, '#19132266', 4);
    shade(x - 29, 30, 82, 9, 0.43);
    shade(x + 37, 123, 20, 9, 0.72);
    if (i === 0 || i === 3) shade(x - 48, 128, 53, 9, 0.83);
    for (let k = 0; k < 140; k++) {
      const a = noise(k + i) * Math.PI * 2,
        d = noise(i + k + 99);
      const u = x - 176 + Math.cos(a) * d * 92,
        v = 80 + Math.sin(a) * d * 45;
      rect(u, v, 4 + noise(k) * 13, 2 + noise(k + 1) * 4, '#13162422');
    }
  }
}
function foreground() {
  // Separate foreground moves a little faster than the street and leaves
  // the focus area clear when the player reaches the opposite pavement.
  g.save();
  const y = 248 + Math.max(0, camera.y - 240) * 0.53;
  g.translate(-0.075 * camera.x, y);
  for (let i = -2; i <= 2; i++) {
    const x = i * 1210;
    stamp(material.terrace, x - 823, 10, 631, 331);
    prop(0, x + 369, 365, 333, 307);
    prop(2, x - 222, 284, 196, 183);
    prop(0, x - 592, 322, 255, 287);
    prop(2, x + 258, 308, 157, 159);
    for (let j = 0; j < 10; j++)
      stamp(material.foliage, x - 670 + j * 130, 232 + noise(j) * 45, 210, 125);
  }
  g.restore();
}
const emission = document.createElement('canvas');
function bakeLights() {
  // Sample each facade once. Threshold warm light and feather the mask
  // so the windows and hand-painted shop signs retain their own silhouettes.
  emission.width = 1800;
  emission.height = 332;
  const ctx = emission.getContext('2d')!;
  ctx.drawImage(block, 1100, 518, 1800, 332, 0, 0, 1800, 332);
  const pixels = ctx.getImageData(0, 0, 1800, 332);
  const rgba = pixels.data;
  for (let k = 0; k < rgba.length; k += 4) {
    const x = (k / 4) % 1800,
      y = 332 - Math.floor(k / 4 / 1800);
    const i = Math.floor(x / 360),
      u = Math.abs((x % 360) - 180);
    const window = y > 108;
    const r = rgba[k],
      g = rgba[k + 1],
      b = rgba[k + 2];
    const threshold = window ? 140 : 65;
    const value = Math.max(0, r * 0.75 + g * 0.25 - threshold);
    const edge = Math.min(1, (115 - u) / 13, (heights[i] - y) / 30);
    rgba[k + 3] =
      edge > 0 ? Math.min(255, value * (window ? 2.2 : 2.9)) * edge : 0;
    if (window) {
      rgba[k + 1] = g * 0.82;
      rgba[k + 2] = b * 0.6;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
function nightWindows() {
  g.drawImage(emission, -900, -332);
  for (const [i, x] of centers.entries()) {
    halo(x, -74, 111, '#ffa14539', 0.53);
    halo(x, 10, 133, '#ff972d85', 0.37);
    halo(x + 18, -166, 56, '#ffbe433a');
    if (i === 2) halo(x + 25, -271, 56, '#ffab532b');
    for (let k = 0; k < 22; k++)
      rect(
        x - 83 + noise(i + k) * 166,
        8 + noise(k) * 41,
        4 + noise(k) * 19,
        1,
        '#ffd9826b',
      );
  }
}
function lighting() {
  g.save();
  g.globalCompositeOperation = 'multiply';
  if (inside) {
    rect(
      -3000,
      -2000,
      6000,
      4000,
      ['#f3dad7', '#fff6ec', '#ffcfab', '#bc8d94'][period],
    );
    g.globalCompositeOperation = 'screen';
    for (const x of [-165, 138]) halo(x, 35, 215, '#ffab4530');
    g.restore();
    return;
  }
  rect(
    -3000,
    -2000,
    6000,
    4000,
    ['#c0c8e5', '#fff9f0', '#ef996e', '#46588e'][period],
  );
  if (rain) rect(-3000, -2000, 6000, 4000, '#a5b5d8');
  if (!rain && (period === 1 || period === 2)) sunlight();
  if (period !== 1) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = [0.43, 0, 0.74, 1][period];
    nightWindows();
    for (const [x, y] of lanterns) {
      halo(x, y + 10, 32, '#ff6017ab');
      halo(x, y + 10, 11, '#ffb737cb');
    }
    for (const [i, x] of centers.entries()) {
      halo(x + 157, -74, 49, '#ff862fa6');
      rect(x + 147, -106, 20, 63, '#ffad5399');
      halo(x + 99, LAMP_TOP + 9, 54, '#ff9e35bd');
      rect(x + 95, LAMP_TOP + 6, 8, 7, '#fff8b4');
      halo(x + 111, 128, 88, '#ffbb5879', 0.42);
      if (i === 1) halo(x + 82, 343, 89, '#ff96328a');
      if (i === 3 || i === 0) halo(x - 30, 99, 59, '#ff96328a');
    }
    for (const car of cars)
      halo(
        car.x +
          car.y * 0.36 +
          car.dir * ((car.dir > 0 ? SEDAN : VAN).length / 2 + 4),
        car.y * 0.62,
        58,
        '#fff1aca8',
        0.5,
      );
    halo(player.x + player.y * 0.36, player.y * 0.62 - 15, 39, '#ffe0ba49');
  }
  if (rain) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 0.55;
    for (const x of centers)
      for (let j = 0; j < 92; j++) {
        const y = 144 + noise(j) * 163;
        rect(x + 98 + noise(j + 8) * 68, y, noise(j + 3) * 42, 2, '#fca94b66');
      }
    g.resetTransform();
    for (let i = 0; i < 460; i++) {
      const y = (noise(i + 8) * c.height + last * 0.54) % c.height;
      const x = noise(i) * c.width - y * 0.1;
      line(x, y, x - 1, y + 9, '#d7efff96', 1);
    }
  }
  g.restore();
}
function chat() {
  for (const [i, x] of [-510, -481].entries()) {
    const y = 375;
    g.save();
    g.translate(x, y);
    const img = walkers[6 + i].img;
    g.scale(i ? -1 : 1, 1);
    const nod = Math.round(Math.sin(last * 0.004 + i * 3));
    rect(-10, 0, 20, 3, '#352a2955');
    if (img.naturalWidth) g.drawImage(img, -8, -PERSON, 17, PERSON);
    rect(6, -15 + nod * 2, 5, 3, '#d49f70');
    g.restore();
  }
}
function cup(x: number, y: number) {
  rect(x - 4, y, 9, 1, '#65322677');
  rect(x - 3, y - 5, 6, 5, '#fff0cf');
  rect(x - 2, y - 5, 4, 1, '#643125');
  ring(x + 3, y - 3, 1.5, '#ffdfa1', 1);
}
function counter(u: number, v: number, w: number) {
  g.save();
  g.translate(u, v);
  if (material.cafe.naturalWidth)
    g.drawImage(material.cafe, 13, 213, 462, 225, 8, -33, 53, 26);
  for (let i = 0; i < 3; i++) cup(23 + i * 10, -3);
  for (let i = 0; i < 4; i++) {
    const x = 75 + i * 7;
    rect(x, -17, 5, 12, '#733c25');
    rect(x + 1, -15, 3, 6, '#f7d28d');
    rect(x + 1, -20, 3, 4, '#523225');
  }
  for (let i = 0; i < w; i += 20) rect(i, 3, 1, 19, '#58332788');
  rect(55, 4, 76, 16, '#512e26');
  textAt('请 在 此 取 餐', 93, 17, 12);
  rect(w - 29, -22, 19, 15, '#4a3328');
  rect(w - 27, -20, 15, 11, '#344a48');
  textAt('¥', w - 19, -10, 10);
  g.restore();
}
document.fonts
  .load('12px "Fusion Pixel 12px Proportional zh_hans"')
  .then(() => (block.height = 0));

Promise.allSettled(Object.values(material).map((img) => img.decode())).then(
  () => {
    block.height = 0;
    resize();
    requestAnimationFrame(tick);
  },
);

export {};

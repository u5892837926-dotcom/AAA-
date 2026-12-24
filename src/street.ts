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
function shop(x: number, i: number) {
  const a = accents[i],
    h = i % 2 ? 216 : 324;
  ground(x - 134, -164, 356, 239, '#49372877');
  box(
    x - 145,
    0,
    290,
    175,
    h,
    i % 2 ? '#dfa577' : '#f4dbad',
    '#bd8863',
    '#ab7856',
  );
  for (let n = 0; n < 1100; n++) {
    const u = x - 145 + noise(i * 50 + n) * 288,
      v = -h + noise(n + 30) * (h - 106);
    rect(
      u,
      v,
      n % 8 ? 2 : 10,
      n % 9 ? 2 : 9,
      n % 3 ? '#77453418' : '#fff4d82b',
    );
  }
  for (let j = 0; j < 5; j++)
    rect(x - 142 + j * 67, -h, 4, noise(i + j) * 83, '#6b3c3225');
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 29; k++)
      rect(x - 145 + k * 10, -h + j * 5, 9, 4, '#ffffff28');
  for (let y = 108; y < h; y += 108) {
    for (let u = -110; u <= 100; u += 60) {
      rect(x + u - 4, -y - 83, 47, 65, '#b17a55');
      rect(x + u, -y - 78, 39, 56, '#44545a');
      const lit = noise(x + u + y) > 0.61;
      rect(
        x + u + 3,
        -y - 74,
        33,
        48,
        lit
          ? '#ffd184'
          : ['#748889', '#405969', '#9eb2ac'][Math.floor(noise(u + y + i) * 3)],
      );
      rect(x + u + 3, -y - 74, 33, 7, '#2d263849');
      rect(
        x + u + 3,
        -y - 74,
        6 + noise(u + i) * 10,
        46,
        lit ? '#db784a' : '#c2b49c',
      );
      rect(x + u, -y - 44, 39, 3, '#443f40');
      rect(x + u + 24, -y - 71, 4, 20, '#fff2e34a');
      rect(x + u + 18, -y - 78, 3, 56, '#ffe4b5');
      box(x + u - 6, 4, 50, 6, 6, '#cc9164', '#ffe4b5', '#89543a', y + 16);
    }
    const ac = x + (i % 2 ? -133 : 95);
    rect(ac, -y - 39, 40, 23, '#6a4938');
    rect(ac, -y - 41, 38, 22, '#e4d4b7');
    ring(ac + 12, -y - 30, 8, '#716861', 3);
    for (let k = 0; k < 6; k++)
      rect(ac + 24, -y - 38 + k * 3, 10, 1, '#796e64');
    if ((i + y / 108) % 2) laundry(x - 69, -y - 57);
    box(x - 149, 6, 298, 10, 7, '#b6815a', '#ffdfad', '#9f6747', y);
  }
  box(x - 152, 7, 304, 190, 11, a, '#f4d6a5', '#74503b', h);
  ground(x - 141, -171, 282, 164, '#aa8067', h + 11);
  box(x - 88, -52, 88, 56, 26, '#c49875', '#ffebc2', '#876149', h + 11);
  for (let k = 0; k < 9; k++) rect(x - 100 + k * 8, -h - 63, 4, 17, '#755646');
  const tank = x + 54;
  rect(tank, -h - 97, 44, 52, '#604e48');
  rect(tank - 2, -h - 100, 45, 43, '#94a5a1');
  rect(tank + 3, -h - 100, 8, 42, '#d4d6bc');
  for (let j = 0; j < 4; j++)
    rect(tank - 3, -h - 100 + j * 13, 47, 3, '#56636a');
  rect(x - 132, -h - 151, 3, 100, '#483c39');
  for (let j = 0; j < 4; j++)
    line(x - 159 + j * 12, -h - 136, x - 144 + j * 12, -h - 151, '#413946');
  line(x - 165, -h - 143, x - 105, -h - 143, '#413946');
  if (i % 2) {
    laundry(x - 51, -h - 99);
    for (const u of [-51, 42]) rect(x + u, -h - 104, 2, 61, '#765042');
  }
  rect(x - 139, -80, 278, 80, a);
  for (let u = -128; u < 130; u += 37) {
    rect(x + u, -58, 33, 49, '#343f40');
    rect(x + u + 2, -54, 29, 34, '#927454');
    rect(x + u + 3, -52, 26, 23, '#ffc470');
    rect(x + u, -32, 33, 3, '#534739');
  }
  rect(x - 21, -58, 42, 58, '#442f29');
  rect(x - 17, -54, 34, 54, '#785039');
  rect(x - 13, -50, 26, 34, '#352f2b');
  rect(x + 10, -22, 3, 3, '#ffda84');
  for (let k = 0; k < 20; k++)
    box(
      x - 140 + 14 * k,
      22,
      14,
      22,
      9,
      k % 2 ? a : '#ead5ac',
      k % 2 ? a : '#fff2ce',
      '#915e40',
      73,
    );
  rect(x - 139, -106, 278, 28, a);
  for (let k = 0; k < 20; k++)
    rect(x - 132 + 14 * k, -61, 14, 4, k % 2 ? '#5f3629' : '#d8ae83');
  rect(x - 137, -104, 274, 1, '#ffda9d9c');
  rect(x - 137, -80, 274, 1, '#f2c48e');
  textAt(shops[i].split('').join(' '), x - 29, -84, 21, '#372c31');
  textAt(shops[i].split('').join(' '), x - 30, -86, 21);
  textAt(
    ['FLORIST', 'BOOKS', 'COFFEE', 'BAKERY', 'MARKET'][i],
    x + 76,
    -88,
    12,
    '#ffe2a5',
  );
  for (let j = 0; j < 22; j++) {
    const u = x - 124 + j * 11;
    if (Math.abs(u - x) > 23)
      rect(
        u,
        -40 - noise(j) * 10,
        6,
        9 + noise(j) * 8,
        ['#7d4227', '#f6db91', '#879153'][j % 3],
      );
  }
}
function street() {
  ground(-2400, -2000, 4800, 4000, '#93a267');
  ground(-2400, 0, 4800, 730, '#dccba9');
  for (let x = -1600; x < 1600; x += 48) ground(x, 0, 1, 730, '#63432722');
  for (let y = 0; y < 730; y += 42) ground(-1600, y, 3200, 1, '#63432722');
  ground(-2400, 218, 4800, 284, '#676665');
  for (let y of [218, 496]) ground(-2400, y, 4800, 6, '#fff2d1');
  for (let x = -1600; x < 1600; x += 84) ground(x, 358, 48, 4, '#e5bf78');
  for (let y = 234; y < 490; y += 24) ground(132, y, 96, 13, '#eee5cf');
  paving();
  centers.forEach(shop);
  streetscape();
  fixtures();
}
function draw() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(
    c.width / 2 - camera.x - 0.36 * camera.y,
    c.height / 2 - 0.62 * camera.y,
  );
  if (inside) room();
  else outdoors();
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
    const w = (36 * p.img.width) / p.img.height;
    const h = p.img.height,
      bob = Math.abs(step) === 2 ? 1 : 0;
    if (!p.moving) g.drawImage(p.img, -w / 2, -36, w, 36);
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
          h * 0.28,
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
  [-340, 80, 220, 60, 90],
  [-345, 170, 280, 54, 40],
  [130, 75, 160, 54, 100],
  ...[-235, 214].flatMap((x) => [
    [x - 53, 380, 106, 88, 32],
    [x - 99, 357, 36, 42, 22],
    [x + 65, 357, 36, 42, 22],
  ]),
  [104, 514, 204, 56, 30],
];
function room() {
  rect(-3000, -3000, 6000, 6000, '#412f2a');
  ground(-410, 0, 820, 560, '#b67c51');
  for (let i = 0; i < 28; i++)
    ground(-410, i * 20, 820, 18, ['#ddb17b', '#d3a272', '#e2b47e'][i % 3]);
  box(-420, 0, 840, 24, 184, '#f0cd94', '#ffe3aa');
  for (let x of [-420, 400])
    box(x, 560, 20, 560, 125, '#815038', '#edb982', '#ae7653');
  cafeWall();
  rect(-90, -140, 180, 101, '#784833');
  rect(-84, -134, 168, 89, '#34463b');
  textAt('山 茶 咖 啡', 0, -100, 20);
  textAt('COFFEE   /   09 — 20', 0, -72, 12);
  ground(-340, 237, 680, 202, '#984c37');
  ground(-330, 248, 660, 180, '#bd7049');
  for (let j = 0; j < 37; j++)
    for (const y of [160, 256]) {
      rect(-244 + 18 * j + (y - 160) * 0.58, y, 8, 4, '#ffd288');
      rect(-242 + 18 * j + (y - 160) * 0.58, y + 5, 4, 3, '#78362a');
    }
  for (let j = 0; j < 28; j++)
    for (let k = 0; k < 5; k++)
      ground(-385 + k * 160 + (j % 2) * 65, j * 20, 2, 18, '#8d462e55');
  for (const x of [-362, 342]) {
    box(x - 15, 115, 31, 27, 37, '#b85c3f', '#70392d');
    for (let j = 0; j < 16; j++) {
      const u = x + 42 + Math.sin(j * 7) * 23,
        v = -22 + noise(j) * 41;
      line(x + 39, 36, u, v, '#465234', 3);
      rect(u - 5, v, 13, 11, j % 2 ? '#718d42' : '#486542');
      rect(u - 2, v - 3, 9, 5, '#a1ae4b');
    }
  }
  function item([x, y, w, d, h]: number[], i: number) {
    ground(x - 4, y - d, w + 20, d + 14, '#3c1f1644');
    const seat = h < 32;
    box(x, y, w, d, h, seat ? '#486056' : '#8a5034', '#c1854f', '#56362c');
    box(
      x - 3,
      y + 3,
      w + 6,
      d + 6,
      5,
      seat ? '#698571' : '#bc804a',
      seat ? '#97a276' : '#ffda95',
      '#70452f',
      h,
    );
    if (i === 0 || i === 2) {
      for (let j = 0; j < 3; j++) {
        const v = 0.62 * y - h + 7 + j * 27;
        rect(x + 0.36 * y + 7, v, w - 14, 22, '#52332a');
        for (let u = 10; u < w - 14; u += 7)
          rect(
            x + 0.36 * y + u,
            v + 2 + Math.floor(noise(u + j) * 6),
            6,
            20 - Math.floor(noise(u + j) * 6),
            ['#fbd398', '#a94231', '#638271', '#d6833f', '#c1bca6', '#53626b'][
              (u + j) % 6
            ],
          );
      }
    }
    if (i === 0 || i === 2)
      for (let j = 0; j < 3; j++)
        for (let u = 11; u < w - 14; u += 7)
          rect(x + 0.36 * y + u, 0.62 * y - h + 20 + j * 27, 4, 2, '#ffe7ad99');
    if (i === 1) {
      box(-310, 152, 74, 33, 36, '#454642', '#ccbfa4', '#342b27', 45);
      for (let k = 0; k < 5; k++)
        box(
          -185 + k * 19,
          158,
          12,
          12,
          13,
          '#ffe4bf',
          '#fff5de',
          '#93684a',
          45,
        );
    }
    if (i === 1) counter();
    if (seat)
      box(x, y - d + 6, w, 8, 20, '#687845', '#aabc7a', '#465233', h + 5);
    if (h === 32)
      box(x + 44, y - 38, 17, 16, 19, '#f5dfbd', '#739460', '#af7050', 37);
    if (h === 32) {
      for (const u of [22, 85]) cup(x + u + 124, 174);
      rect(x + 169, 161, 18, 6, '#506c37');
      for (let n = 0; n < 4; n++)
        rect(
          x + 169 + n * 5,
          153 + Math.sin(n) * 4,
          5,
          6,
          n % 2 ? '#ffd229' : '#f06635',
        );
    }
    if (i === 4 || i === 8 || i === 9) {
      const img = walkers[i === 9 ? 1 : i === 4 ? 4 : 0].img;
      const u = x + 0.36 * y + (i === 9 ? 72 : 12),
        v = 0.62 * y - h - 5;
      if (img.naturalWidth)
        g.drawImage(
          img,
          0,
          0,
          img.width,
          img.height * 0.8,
          u - 9,
          v - 26,
          18,
          28,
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
    rect(x, -194, 2, 90, '#453629');
    g.fillStyle = '#87432a';
    g.beginPath();
    g.arc(x, -85, 29, Math.PI, 2 * Math.PI);
    g.fill();
    rect(x - 24, -86, 48, 6, '#ffd166');
    rect(x - 13, -84, 26, 6, '#ffffc3');
    halo(x, -79, 67, '#ffae437f');
    const glow = g.createRadialGradient(x, -85, 1, x, -85, 152);
    glow.addColorStop(0, '#fff7ae85');
    glow.addColorStop(1, '#ffbf3800');
    g.fillStyle = glow;
    g.fillRect(x - 155, -240, 310, 310);
  }
  ground(-48, 536, 96, 24, '#ffdd93');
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
function vehicles() {
  for (const { x, y, color, dir } of cars) {
    ground(x - 56, y - 25, 121, 63, '#271d1a55');
    for (const u of [-34, 34]) {
      g.fillStyle = '#302e2a';
      g.beginPath();
      g.arc(x + u + 0.36 * (y + 25), 0.62 * (y + 25) - 9, 10, 0, 7);
      g.fill();
    }
    box(x - 54, y + 24, 108, 48, 16, color, color, '#713e30', 10);
    box(x - 31, y + 20, 62, 40, 15, '#3a454c', '#fbdfaa', '#67808a', 26);
    box(x - 2, y + 21, 4, 3, 15, color, color, color, 26);
    rect(
      x + dir * 49 + 0.36 * (y + 24) - 4,
      0.62 * (y + 24) - 23,
      8,
      5,
      '#ffe9ad',
    );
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

function tree(x: number, y: number, size: number) {
  ground(x - 26, y - 20, 77, 46, '#40382445');
  box(x - 6, y, 12, 12, size, '#865237', '#ac7641');
  g.save();
  g.translate(x + 0.36 * y, 0.62 * y - size);

  const palette = [
    '#283f39',
    '#315644',
    '#457147',
    '#649443',
    '#8bad4b',
    '#baca59',
    '#e5d979',
  ];
  g.scale(size / 80, size / 80);
  line(-2, 46, -35, 2, '#583723', 7);
  line(2, 36, 34, -13, '#674231', 6);
  for (const [u, v, r] of [
    [0, 8, 57],
    [-31, 0, 35],
    [32, -8, 34],
    [-15, -31, 38],
    [15, -39, 29],
  ]) {
    for (let j = -r; j <= r; j += 4)
      for (let i = -r; i <= r; i += 4) {
        const d = Math.hypot(i, j * 1.12) / r;
        const n = noise(x + Math.floor(i / 10) * 47 + Math.floor(j / 8) * 13);
        if (d > 0.88 + n * 0.21) continue;
        const k = Math.max(
          0,
          Math.min(6, Math.floor(3.4 - d * 2 - (j / r) * 2 - i / r + n * 2)),
        );
        rect(
          Math.round((i + u) / 4) * 4,
          Math.round((j + v) / 4) * 4,
          4,
          4,
          palette[k],
        );
        if (noise(i * 23 + j + x) > 0.88)
          rect(i + u, j + v, 4, 2, palette[Math.min(6, k + 1)]);
      }
  }
  g.restore();
}
function streetscape() {
  for (const x of centers) {
    tree(x - 169, 55, 78);
    for (const u of [x - 96, x + 95]) {
      box(u - 15, 23, 30, 23, 19, '#b0623d', '#809236');
      for (let i = 0; i < 6; i++)
        rect(
          u - 10 + i * 5,
          Math.sin(i) * 4 - 12,
          5,
          6,
          i % 2 ? '#ffca44' : '#fff9ce',
        );
    }
    if (x === 360 || x === -720) {
      stall(x - 30, 125);
    } else {
      const b = x - (x === 0 ? 126 : 156);
      ground(b, 155, 95, 48, '#47362544');
      box(b, 184, 74, 22, 15, '#674c37', '#cb8342');
      for (let i = 0; i < 3; i++)
        box(b, 166, 74, 4, 5, '#a65a31', '#e29a52', '#674c37', 16 + i * 7);
    }
    tree(x + 34, 770, x === 360 ? 59 : 72);
    if (x !== 0) tree(x - 110, 806, x === -360 ? 65 : 86);
  }
}
const blurLayer = document.createElement('canvas');
const blur = blurLayer.getContext('2d')!;
function focus() {
  const w = c.width,
    h = c.height;
  // Blur only the distant roofline and nearest foreground.
  const band = Math.ceil(h * 0.28);
  if (blurLayer.width !== w || blurLayer.height !== band) {
    blurLayer.width = w;
    blurLayer.height = band;
  }
  for (const y of [0, h - band]) {
    blur.clearRect(0, 0, w, band);
    blur.save();
    blur.filter = 'blur(3px)';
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
  const tint = g.createLinearGradient(0, 0, 0, h);
  tint.addColorStop(0, period === 3 ? '#422e710d' : '#ffdfa533');
  tint.addColorStop(0.5, '#ffbf5305');
  tint.addColorStop(1, '#34190844');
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
  rect(-21, 0, 49, 3, '#463d3966');
  for (const u of [-14, 14]) {
    ring(u, -7, 7, '#282e32', 3);
    ring(u, -7, 5, '#bba88c', 1);
  }
  const paint = motor ? '#bd4532' : '#317586';
  line(-14, -7, -5, -18, paint);
  line(-5, -18, 0, -7, paint);
  line(-14, -7, 0, -7, paint);
  line(0, -7, 10, -19, paint);
  line(14, -7, 9, -23, '#333741');
  rect(5, -24, 8, 3, '#34323d');
  rect(-11, -20, 10, 3, '#352c2a');
  if (motor) {
    rect(-16, -16, 18, 8, paint);
    rect(-17, -20, 15, 4, '#2e2d35');
    rect(9, -19, 7, 7, '#ffc364');
  } else rect(12, -22, 9, 6, '#95704b');
  g.restore();
}
function stall(x: number, y: number) {
  g.save();
  g.translate(x, y);
  rect(-48, -4, 110, 9, '#442d2855');
  for (const u of [-34, 34]) {
    ring(u, -6, 6, '#30353c', 4);
    rect(u, -63, 3, 51, '#644031');
  }
  rect(-43, -33, 88, 23, '#a64232');
  rect(-46, -34, 93, 5, '#ffd89a');
  textAt('鲜 榨 果 汁', 0, -14, 12);
  for (let i = 0; i < 22; i++)
    rect(
      -38 + (i % 11) * 7,
      -41 + Math.floor(i / 11) * 5,
      6,
      5,
      ['#f6b128', '#98af48', '#ee6d32'][i % 3],
    );
  for (let i = 0; i < 10; i++) {
    rect(-51 + i * 10, -70, 10, 15, i % 2 ? '#d55339' : '#ffe7af');
    rect(-51 + i * 10, -56, 10, 5, i % 2 ? '#91392c' : '#dfb881');
  }
  g.restore();
}
function fixtures() {
  for (const [i, x] of centers.entries()) {
    const u = x + 120;
    rect(u - 3, 28, 6, 99, '#354043');
    rect(u - 7, 112, 14, 15, '#384242');
    rect(u - 24, 25, 28, 4, '#333a40');
    rect(u - 29, 29, 15, 13, '#584836');
    rect(u - 27, 31, 11, 9, '#ffde91');
    rect(u - 31, 24, 19, 4, '#373433');
    box(x - 38, 195, 18, 18, 27, '#426659', '#90a58b');
    rect(x + 34, 99, 12, 5, '#1c3738');
    if (i % 2 === 0) {
      rect(x + 153, 108, 9, 19, '#b93926');
      rect(x + 149, 114, 17, 6, '#98251f');
      rect(x + 152, 106, 11, 4, '#f3763d');
    }
    if (i !== 1) cycle(x - 55, 40, i % 2 === 0);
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
    rect(x + 132, -111, 30, 5, '#513328');
    rect(x + 145, -108, 24, 67, '#54322c');
    rect(x + 147, -106, 20, 63, '#ffd996');
    [...['花房', '书局', '咖啡', '面包', '商店'][i]].forEach((t, j) =>
      textAt(t, x + 157, -82 + j * 23, 16, '#923627'),
    );
  }
}
function laundry(x: number, y: number) {
  line(x, y, x + 94, y, '#54454a', 1);
  for (let j = 0; j < 4; j++) {
    const u = x + j * 22 + 4,
      color = ['#ecdfba', '#467189', '#c65744', '#eee1d1'][j];
    rect(u, y, 18, 8, color);
    rect(u + 3, y, 12, j % 2 ? 23 : 16, color);
    rect(u + 4, y - 2, 2, 4, '#664233');
    rect(u + 11, y - 2, 2, 4, '#664233');
    rect(u + 11, y + 6, 3, 10, '#47333c33');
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
    for (const x of [-165, 138]) halo(x, 35, 215, '#ffab454a');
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
  if (period !== 1) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = [0.43, 0, 0.74, 1][period];
    for (const [i, x] of centers.entries()) {
      halo(x, 16, 158, '#ff963c7a', 0.37);
      halo(x, -93, 141, '#ffae5544', 0.18);
      textAt(shops[i].split('').join(' '), x - 30, -86, 21, '#ffd995');
      for (let u = -128; u < 130; u += 37)
        if (Math.abs(u + 16) > 22) {
          rect(x + u + 3, -52, 26, 20, '#ffae5895');
          halo(x + u + 16, -42, 39, '#ffac4788');
        }
      for (let y = 108; y < (i % 2 ? 216 : 324); y += 108)
        for (let u = -110; u <= 100; u += 60)
          if (noise(x + u + y) > 0.61) {
            rect(x + u + 4, -y - 73, 32, 46, '#ffb6498f');
            halo(x + u + 18, -y - 52, 58, '#ffae4c63');
          }
      halo(x + 157, -74, 49, '#ff862fa6');
      rect(x + 147, -106, 20, 63, '#ffad5399');
      halo(x + 99, 35, 54, '#ff9e35bd');
      rect(x + 93, 31, 11, 9, '#fff8b4');
      halo(x + 111, 128, 88, '#ffbb5879', 0.42);
      if (i === 1) halo(x + 82, 332, 89, '#ff9632ad');
      if (i === 3 || i === 0) halo(x - 30, 87, 59, '#ff9632ad');
    }
    for (const car of cars)
      halo(
        car.x + car.y * 0.36 + car.dir * 58,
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
    if (img.naturalWidth) g.drawImage(img, -8, -36 + nod, 17, 36 - nod);
    rect(6, -15 + nod * 2, 5, 3, '#d49f70');
    g.restore();
  }
}
function cup(x: number, y: number) {
  rect(x - 8, y, 17, 3, '#65322677');
  rect(x - 5, y - 8, 10, 9, '#fff0cf');
  rect(x - 4, y - 8, 8, 2, '#643125');
  ring(x + 6, y - 4, 3, '#ffdfa1', 1);
  rect(x - 3, y - 14, 2, 4, '#fffbdb99');
}
function counter() {
  rect(-256, 15, 67, 19, '#2d3532');
  for (let i = 0; i < 3; i++) {
    const x = -248 + i * 20;
    ring(x, 20, 3, '#d9b27b');
    rect(x - 1, 24, 3, 6, '#e0c69a');
    cup(x, 48);
  }
  for (let i = 0; i < 4; i++) {
    const x = -174 + i * 10;
    rect(x, 24, 8, 21, '#733c25');
    rect(x + 1, 27, 6, 9, '#f7d28d');
    rect(x + 2, 19, 4, 6, '#523225');
  }
  for (let i = 0; i < 10; i++) rect(-276 + i * 27, 71, 2, 31, '#58332788');
  rect(-194, 76, 90, 22, '#512e26');
  textAt('请 在 此 取 餐', -149, 92, 12);
  rect(-39, 29, 28, 22, '#4a3328');
  rect(-36, 31, 22, 16, '#344a48');
  textAt('¥', -25, 45, 12);
}
function cafeWall() {
  rect(-375, -161, 217, 103, '#894831');
  rect(-370, -156, 207, 93, '#273e39');
  textAt('本 日 手 冲', -266, -145, 14);
  for (const [i, t] of [
    '山茶拿铁     18',
    '桂花美式     15',
    '焦糖布丁     12',
  ].entries())
    textAt(t, -267, -130 + i * 13, 12);
  for (const x of [-147, 100, 338]) {
    rect(x, -148, 43, 65, '#794632');
    rect(x + 3, -145, 37, 59, '#ffdb95');
    rect(x + 7, -141, 29, 35, x === 100 ? '#749084' : '#ce6135');
    ring(x + 22, -124, 9, '#ffe8ae', 4);
    textAt(x === 100 ? '豆' : '茶', x + 21, -90, 14, '#633428');
  }
  rect(155, -166, 174, 113, '#633626');
  rect(
    161,
    -160,
    162,
    99,
    ['#a5baca', '#a4d7d5', '#fe9552', '#243169'][period],
  );
  for (let i = 0; i < 5; i++) {
    const x = 162 + i * 32;
    rect(x, -124 + (i % 2) * 11, 31, 57, i % 2 ? '#c77a52' : '#e3b47a');
    for (let j = 0; j < 3; j++)
      rect(x + 3 + j * 10, -100, 7, 15, period === 3 ? '#ffcf6b' : '#46606a');
    rect(x, -82, 31, 16, '#aa4031');
  }
  for (let j = 0; j < 4; j++) rect(159 + j * 54, -161, 5, 102, '#623826');
  rect(160, -132, 163, 5, '#74402e');
  for (let i = 0; i < 10; i++)
    rect(157 + i * 17, -165, 16, 12, i % 2 ? '#a63c28' : '#fff0c6');
}
document.fonts
  .load('12px "Fusion Pixel 12px Proportional zh_hans"')
  .then(() => (block.height = 0));


resize();
requestAnimationFrame(tick);

export {};

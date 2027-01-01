// Local coordinates in the existing fixture cache. People here are seated or behind stock.
type Brush = CanvasRenderingContext2D;
function brush(g: Brush) {
  return (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
}
const ink = '#36212a',
  paper = '#ffebbc',
  copper = '#b36a37';

export function pages(g: Brush, x: number, y: number) {
  const r = brush(g);
  r(x - 14, y, 28, 11, '#74332c');
  for (const dx of [-13, 1]) {
    r(x + dx, y - 1, 12, 10, '#d4a86f');
    r(x + dx, y - 2, 12, 9, paper);
    for (let k = 0; k < 3; k++) r(x + dx + 2, y + k * 2, k === 2 ? 5 : 8, 1, '#aa805e');
  }
  r(x + 8, y - 2, 2, 14, '#cc4534');
}

export function shopGuest(g: Brush, x: number, y: number, baker: boolean) {
  g.save();
  g.translate(x, y);
  const r = brush(g),
    shirt = baker ? '#738989' : '#964633';
  r(-8, -22, 16, 20, ink);
  r(-7, -21, 14, 18, shirt);
  r(-5, -19, 10, 15, baker ? paper : '#b86143');
  r(-8, -36, 16, 14, ink);
  r(-6, -38, 12, 4, ink);
  r(-6, -31, 12, 9, '#df9164');
  r(-5, -30, 10, 7, '#ffce94');
  for (const i of [-4, 2]) {
    r(i, -29, 3, 3, ink);
    r(i, -21, 2, 8, shirt);
    r(i * 2, -16, 4, 5, '#ffc68d');
  }
  r(-1, -24, 3, 1, '#a85b44');
  if (baker) {
    r(-9, -38, 18, 6, paper);
    r(-6, -41, 12, 5, '#fff6de');
    r(-9, -34, 18, 2, '#dcb581');
    r(-3, -13, 6, 5, copper);
  } else {
    r(-6, -29, 12, 1, ink);
    r(-10, -36, 5, 6, ink);
    pages(g, 0, -15);
  }
  g.restore();
}

export function registerTop(g: Brush, books: boolean) {
  const r = brush(g);
  if (books) {
    pages(g, 85, -14);
    r(104, -16, 2, 14, ink);
    r(104, -13, 2, 2, paper);
    r(114, -10, 10, 7, '#7b3027');
    r(116, -16, 6, 7, '#c16e40');
  } else {
    for (const x of [72, 90, 108]) {
      const y = x === 90 ? -29 : -23;
      r(x, y, 17, -3 - y, '#995428');
      r(x + 1, y, 13, -5 - y, '#dfa55c');
      r(x, y, 17, 2, paper);
      r(x + 5, y + 8, 6, 6, '#aa4526');
      r(x + 7, y + 9, 2, 4, paper);
    }
  }
}

export function bookLabels(g: Brush, w: number, h: number, seed: number) {
  const r = brush(g);
  for (let x = 12; x < w - 36; x += 60) {
    const slot = Math.abs(seed + (x - 12) / 60);
    if (slot % 3 === 0) continue;
    const y = -Math.floor(h / 3);
    if (slot % 3 === 1) {
      for (let k = 0; k < 3; k++) {
        const a = x + 2 * (k % 2);
        r(a, y - 6 * k - 6, 21, 6, [ink, '#5e7067', '#96402c'][k]);
        r(a + 2, y - 6 * k - 5, 19, 3, '#e4bc85');
      }
      r(x + 13, y - 16, 2, 9, '#d84a32');
      continue;
    }
    r(x, y, 25, 6, ink);
    r(x + 1, y, 23, 5, '#dfad60');
    for (let k = 0; k < 4; k++) r(x + 4 + k * 4, y + 2, 3, 1, ink);
    for (let k = 0; k < 5; k++) {
      const hh = 12 + (Math.abs(seed + k * 7) % 9);
      const xx = x + 5 * k;
      r(xx, y - hh, 5, hh, ink);
      r(xx, y - hh, 4, hh, ['#944738', '#57706a', '#d59650', '#904737', '#686148'][k]);
      r(xx, y - hh + 2, 3, 1, paper);
      r(xx, y - 4, 4, 1, '#daa165');
    }
  }
}

export function pastry(g: Brush, x: number, y: number, n: number) {
  const r = brush(g);
  if (n % 4 === 0) {
    r(x + 2, y - 8, 14, 8, '#974221');
    r(x, y - 10, 18, 6, copper);
    r(x + 2, y - 12, 14, 6, '#ffc264');
    r(x + 6, y - 10, 6, 4, '#9b331c');
    r(x + 7, y - 10, 3, 1, paper);
  } else if (n % 4 === 3) {
    r(x + 1, y - 7, 16, 7, '#95482b');
    r(x + 2, y - 10, 14, 8, '#693324');
    r(x + 4, y - 12, 10, 4, '#a4562b');
    for (let k = 0; k < 3; k++) r(x + 4 + k * 4, y - 10 + (k % 2), 2, 3, paper);
  } else {
    for (let k = 0; k < 5; k++) {
      const dy = Math.abs(k - 2) * (n % 4 === 1 ? 2 : 1);
      r(x + k * 3, y - 10 + dy, 5, 10 - dy, '#973e19');
      r(x + k * 3, y - 11 + dy, 4, 8 - dy, n % 4 === 2 ? '#e59b42' : '#dc7932');
      r(x + k * 3, y - 11 + dy, 3, 2, k % 2 ? paper : '#ffc765');
    }
  }
}

export function breadTray(g: Brush, w: number, h: number, seed: number) {
  const r = brush(g),
    y = -h;
  // Right-hand rear island at (152,307), behind the tray.
  if (seed === 152 + 307) shopGuest(g, 44, y - 13, true);
  r(-9, y - 20, w - 1, 17, '#58342a');
  r(-8, y - 19, w - 3, 14, '#b0a490');
  r(-6, y - 18, w - 7, 1, '#ffecbe');
  r(-6, y - 7, w - 7, 2, '#80604d');
  for (let i = 0; i < 5; i++) if ((seed + i) % 7) pastry(g, i * 20 - 5, y - 6, i + seed);
  for (let k = 0; k < 2; k++) {
    r(97 + k * 7, y - 20, 3, 14, '#62504a');
    r(97 + k * 7, y - 20, 1, 14, '#fff3d0');
    r(96 + k * 7, y - 9, 5, 4, '#e2caa3');
  }
  r(97, y - 21, 10, 2, ink);
  r(22, y - 5, 20, 7, paper);
  r(26, y - 2, 11, 1, copper);
  const glow = g.createRadialGradient(53, y - 12, 1, 53, y - 12, 58);
  glow.addColorStop(0, '#ffb03438');
  glow.addColorStop(1, '#ffac3000');
  g.fillStyle = glow;
  g.fillRect(-5, y - 70, 116, 116);
}

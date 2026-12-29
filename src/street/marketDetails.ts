// Draw once inside the existing furniture cache. Local origin is the front edge of the worktop.
type Brush = CanvasRenderingContext2D;
function paint(g: Brush) {
  return (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
}
const ink = '#35232a',
  cream = '#ffedbe',
  leaf = '#547638',
  jade = '#416f66';

function visitor(g: Brush, x: number, y: number, florist: boolean) {
  g.save();
  g.translate(x, y);
  const r = paint(g);
  const coat = florist ? jade : '#9d5038';
  r(-8, -21, 17, 21, ink);
  r(-7, -20, 15, 19, coat);
  r(-4, -19, 9, 16, florist ? '#e1b479' : '#663746');
  r(-8, -36, 16, 15, ink);
  r(-6, -39, 12, 5, ink);
  r(-5, -37, 8, 2, '#694439');
  r(-6, -32, 12, 10, '#d88957');
  r(-5, -31, 10, 8, '#ffcd96');
  for (const dx of [-4, 2]) {
    r(dx, -29, 2, 3, ink);
    r(dx * 2, -17, 5, 8, coat);
    r(dx * 2, -11, 5, 4, '#ffcc93');
  }
  r(-1, -24, 3, 1, '#924333');
  if (florist) {
    r(-11, -39, 7, 7, ink);
    r(-10, -34, 5, 2, '#df8a74');
    r(-1, -16, 3, 11, leaf);
    r(-3, -19, 7, 5, '#f78c88');
    r(-2, -18, 3, 2, cream);
  } else {
    r(-9, -36, 15, 5, '#586883');
    r(-9, -32, 19, 2, '#a2a8af');
    r(-9, -9, 19, 8, '#955928');
    for (let k = -8; k < 10; k += 4) r(k, -8, 2, 6, '#efbd71');
    r(-9, -10, 19, 2, cream);
  }
  g.restore();
}

function bouquet(g: Brush, x: number, y: number) {
  const r = paint(g);
  for (let k = 0; k < 9; k++) {
    r(x - 15 + k, y + 2 * k, 30 - 2 * k, 3, k % 2 ? '#dba16e' : '#e8b37d');
    r(x - 13 + k, y + 2 * k, 2, 2, cream);
  }
  for (const [dx, dy, c] of [
    [-12, -5, leaf],
    [6, -6, leaf],
    [-6, -10, '#ac3956'],
    [-10, -2, '#eb8578'],
    [2, -4, '#fff0ca'],
    [-3, 0, '#cb4862'],
  ] as const) {
    r(x + dx, y + dy, 8, 6, c);
    r(x + dx + 2, y + dy - 2, 4, 9, c);
    r(x + dx + 2, y + dy + 1, 3, 2, '#ffc775');
  }
  r(x - 10, y + 13, 20, 3, '#98343d');
  r(x - 3, y + 15, 3, 7, '#e46458');
}

export function floristBench(g: Brush, x: number, y: number, w: number) {
  const r = paint(g);
  if (y === 334 && (x === -265 || x === 241)) return;
  if (y === 193) {
    visitor(g, w - 30, -20, true);
    r(-7, -20, w - 1, 17, '#886246');
    r(-5, -19, w - 5, 14, '#bf936a');
    bouquet(g, 20, -23);
    for (let i = 0; i < 3; i++) {
      r(43 + i * 7, -32, 7, 26, ['#af7164', '#dbc29c', '#8eafb1'][i]);
      r(44 + i * 7, -32, 5, 3, cream);
    }
    r(76, -13, 18, 3, leaf);
    r(6, -8, 26, 2, '#77492e88');
    for (let k = 0; k < 3; k++) {
      r(44 + k * 7, -32, 2, 25, '#fffed777');
      r(48 + k * 7, -32, 2, 25, '#44231666');
    }
    for (let k = 0; k < 5; k++) r(69 + k * 5, -8 - (k % 2) * 3, 3, 2, k % 2 ? leaf : '#ec9391');
    r(87, -16, 7, 4, '#a4b158');
    r(72, -11, 5, 5, '#e58c81');
  } else if (y === 464) {
    // Galvanised watering can, soil tray and snips.
    r(4, -26, 26, 21, '#304c49');
    r(5, -24, 23, 17, '#64918a');
    r(8, -23, 3, 15, '#add2ba');
    r(4, -26, 26, 2, cream);
    r(9, -34, 16, 3, jade);
    r(9, -33, 3, 9, jade);
    r(22, -33, 3, 9, jade);
    for (let k = 0; k < 7; k++) r(28 + k * 2, -15 - 2 * k, 4, 4, '#77a99b');
    r(39, -30, 7, 6, '#c1c3a2');
    r(50, -19, 37, 14, '#a35f42');
    r(52, -18, 33, 9, '#452d25');
    for (let k = 0; k < 9; k++) r(54 + k * 3, -16 + (k % 3), 2, 2, '#97704e');
    for (const d of [0, 7]) {
      r(53 + d, -9, 6, 6, '#a83e31');
      r(55 + d, -8, 2, 3, ink);
      r(57 + d / 7, -17, 2, 9, '#d3d2b8');
    }
  } else {
    const colors = x < 0 ? ['#c66168', '#fcaf82'] : ['#e1c9ff', '#f3e69e'];
    for (let i = 0; i < 3; i++) {
      const cx = i * 23 + 3,
        top = -28 - ((i * 7 + Math.abs(x)) % 15);
      r(cx - 2, -7, 20, 4, '#351b1980');
      r(cx, -18, 17, 13, '#9c5133');
      r(cx + 2, -16, 4, 10, '#d17949');
      r(cx - 2, -21, 21, 5, '#db8858');
      r(cx, -21, 17, 3, ink);
      r(cx + 8, top, 2, -18 - top, leaf);
      for (let k = 0; k < 4; k++) r(cx + (k % 2 ? 1 : 9), top + k * 3, 8, 4, k % 2 ? leaf : '#94a952');
      for (let k = 0; k < 6; k++) {
        const lx = cx + (k % 2 ? 12 : -1),
          ly = top + 5 + k * 2;
        r(lx, ly, 7, 3, k % 2 ? '#446336' : '#637c32');
        r(lx + 2, ly, 3, 1, '#b9bc61');
      }
      r(cx + 3, top - 4, 12, 6, colors[i % 2]);
      r(cx + 6, top - 7, 6, 12, colors[i % 2]);
      r(cx + 7, top - 3, 4, 4, cream);
      r(cx + 5, top - 5, 3, 2, '#ffffff9c');
      r(cx + 10, top, 4, 2, '#b14c6555');
      r(cx + 14, -26, 2, 8, '#d3be88');
      r(cx + 11, -28, 8, 5, cream);
      r(cx + 13, -26, 4, 1, ink);
    }
  }
}

export function fruitBench(g: Brush, x: number, y: number, w: number) {
  const r = paint(g);
  if (y === 289) visitor(g, 88, -22, false);
  const cut = x < 0;
  for (let i = 0; i < 3; i++) {
    const a = i * 46 - 9;
    if (cut && i === 1) {
      r(a, -24, 44, 21, '#e1b373');
      for (let k = 0; k < 7; k++) {
        r(a + 3 + 2 * k, -23 + 2 * k, 36 - 4 * k, 3, leaf);
        r(a + 5 + 2 * k, -23 + 2 * k, 32 - 4 * k, 2, k < 5 ? '#ec5646' : cream);
      }
      for (let k = 0; k < 5; k++) r(a + 10 + k * 5, -21 + (k % 2) * 4, 2, 2, ink);
      r(a + 28, -9, 13, 4, '#ecb140');
      r(a + 38, -12, 5, 4, cream);
      continue;
    }
    if (i === 1 && y === 442) {
      // A low wicker tray of whole melons beside the cut samples.
      r(a, -21, 44, 17, '#795031');
      for (let k = 0; k < 2; k++) {
        const mx = a + 2 + 20 * k;
        r(mx, -23, 19, 13, '#345332');
        r(mx + 3, -26, 13, 19, '#467036');
        for (let j = 0; j < 3; j++) r(mx + 4 + 5 * j, -24, 2, 14, '#8ca444');
        r(mx + 4, -22, 4, 2, '#e0e59f');
      }
      for (let k = 0; k < 11; k++) r(a + k * 4, -10, 3, 6, k % 2 ? '#d69747' : '#e2b169');
      continue;
    }
    const color = [jade, '#995630', '#475c73'][i];
    r(a, -24, 44, 21, color);
    r(a + 2, -22, 40, 13, ink);
    for (let k = 0; k < 8; k++) {
      if (y === 289 && i === 2 && k > 4) break;
      const px = a + 2 + (k % 4) * 10,
        py = -24 + Math.floor(k / 4) * 7 - ((k + i * 3) % 3);
      r(px + 1, py + 2, 8, 8, '#743522');
      r(
        px,
        py + 1,
        9,
        6,
        ['#d95131', '#f79726', '#a4b542', '#993b52'][(i + (cut ? 1 : y === 289 ? 2 : 0)) % 4],
      );
      r(
        px + 2,
        py,
        5,
        8,
        ['#eb6a3e', '#ffaf33', '#bac95b', '#bd4c60'][(i + (cut ? 1 : y === 289 ? 2 : 0)) % 4],
      );
      r(px + 1, py + 6, 7, 2, '#7b211859');
      r(px + 1, py + 1, 3, 2, cream);
      r(px + 6, py - 2, 4, 2, leaf);
    }
    for (let k = 0; k < 7; k++) r(a + 2 + k * 6, -7, 4, 2, '#30252799');
  }
  r(w - 23, -19, 16, 11, cream);
  r(w - 21, -17, 12, 2, ink);
  r(w - 21, -13, 8, 1, ink);
  r(w - 18, -21, 2, 16, '#994637');
}

export function marketGlow(g: Brush, w: number, h: number, florist: boolean) {
  const r = paint(g);
  const sheen = g.createRadialGradient(w / 2, -h, 0, w / 2, -h, w * 0.55);
  sheen.addColorStop(0, florist ? '#95ffdf30' : '#bce7ff26');
  sheen.addColorStop(1, '#beedfe00');
  g.fillStyle = sheen;
  g.fillRect(0, -h - 44, w, h + 44);
  for (let k = 0; k < 12; k++) {
    const x = (k * 31 + h) % w,
      y = -h + ((k * 13) % h);
    r(x, y, 2, 2, '#6bafba88');
    r(x, y, 1, 1, '#ffffffcf');
  }
}

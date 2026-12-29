// Local fixture coordinates. All details share the existing furniture cache.
type Ctx = CanvasRenderingContext2D;
const dark = '#302329',
  steel = '#627478',
  paper = '#ffebbe';
const wrappers = ['#bb5135', '#c38b34', '#49827a', '#9b4751', '#577494', '#849245'];

function brush(g: Ctx) {
  return (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
}

export function checkout(g: Ctx, w: number) {
  const r = brush(g);
  // Folded kraft bag and handles.
  r(69, -31, 29, 28, '#855436');
  r(70, -29, 23, 25, '#d5a46b');
  r(72, -27, 18, 3, '#efc988');
  r(76, -39, 12, 2, paper);
  for (const x of [76, 86]) r(x, -38, 2, 10, paper);
  r(77, -20, 9, 7, '#588371');
  r(79, -22, 4, 11, '#588371');
  // Thermal printer beside the original till.
  r(w - 57, -17, 25, 14, dark);
  r(w - 55, -17, 21, 5, steel);
  r(w - 53, -36, 16, 21, '#fff6d8');
  for (let i = 0; i < 4; i++) r(w - 51, -33 + i * 4, i === 3 ? 6 : 11, 1, '#7b6456');
  r(w - 39, -10, 3, 2, '#86cf99');
  r(w - 33, -7, 26, 5, steel);
  for (let i = 0; i < 6; i++) r(w - 31 + i * 4, -6, 2, 2, paper);
}

function shopper(g: Ctx, x: number, y: number) {
  const r = brush(g);
  r(x - 9, y - 21, 18, 24, dark);
  r(x - 8, y - 20, 16, 19, '#547281');
  r(x - 5, y - 21, 11, 17, '#dfb474');
  r(x - 9, y - 36, 17, 16, dark);
  r(x - 6, y - 38, 11, 6, dark);
  r(x + 5, y - 36, 7, 7, '#583732');
  r(x - 7, y - 31, 12, 10, '#efaf76');
  r(x - 6, y - 30, 9, 7, '#ffcb8f');
  for (const dx of [-6, 0]) r(x + dx, y - 29, 2, 3, dark);
  r(x - 4, y - 24, 3, 1, '#a35736');
  r(x - 10, y - 15, 18, 7, '#43606d');
  r(x - 9, y - 19, 10, 14, '#b5493b');
  r(x - 8, y - 16, 8, 6, paper);
  r(x - 11, y - 11, 4, 5, '#ffc98e');
  r(x - 2, y - 11, 5, 5, '#ffc98e');
}

export function storeShelf(g: Ctx, w: number, h: number, seed: number, island: boolean) {
  const r = brush(g);
  const cool = h === 74;
  const rows = island ? 1 : h > 60 ? 3 : 2;
  const columns = w < 90 ? 1 : 3;
  const span = Math.floor(w / columns);
  if (island && w === 121) shopper(g, 62, -h - 19);
  r(0, -h, w, h, cool ? '#243f49' : dark);
  for (let j = 0; j < rows; j++) {
    const y = -Math.floor((j * h) / rows) - 5;
    for (let col = 0; col < columns; col++) {
      const start = col * span + 3;
      const style = cool ? 0 : 1 + (Math.abs(seed + j + col) % 3);
      const pitch = [10, 14, 12, 16][style];
      const count = Math.floor((span - 4) / pitch);
      for (let k = 0; k < count; k++) {
        const x = start + k * pitch;
        const n = Math.abs(seed + col * 2 + j * 3 + Math.floor(k / 3));
        const color = wrappers[n % wrappers.length];
        if (!cool && k === count - 1 && n % 5 === 0) continue;
        if (style === 0) {
          r(x + 1, y - 13, 8, 13, color);
          r(x + 3, y - 17, 4, 5, color);
          r(x + 2, y - 18, 6, 2, paper);
          r(x + 1, y - 9, 8, 5, paper);
          r(x + 3, y - 8, 4, 3, color);
          r(x + 2, y - 13, 1, 11, '#ffffff88');
        } else if (style === 1) {
          r(x, y - 14, 13, 14, color);
          r(x + 1, y - 16, 10, 2, paper);
          r(x + 9, y - 14, 4, 14, '#2717224d');
          r(x + 1, y - 11, 7, 5, paper);
          r(x + 2, y - 5, 4, 1, paper);
        } else if (style === 2) {
          r(x, y - 11, 10, 11, color);
          r(x, y - 12, 10, 2, '#d8cdb4');
          r(x + 1, y - 1, 8, 1, steel);
          r(x + 2, y - 8, 6, 4, paper);
          r(x + 1, y - 10, 2, 9, '#ffdfa955');
        } else {
          r(x + 1, y - 14, 13, 13, color);
          r(x, y - 16, 15, 2, color);
          r(x, y - 2, 15, 2, color);
          r(x + 3, y - 11, 9, 6, '#f5cd6e');
          r(x + 5, y - 10, 5, 4, dark);
          r(x + 2, y - 15, 2, 11, '#ffffff44');
        }
      }
      r(start - 2, y, span, 5, cool ? steel : '#895738');
      r(start - 2, y, span, 1, cool ? '#cefbff' : '#cf9560');
      const tag = start + Math.floor(span / 2) - 11;
      r(tag, y - 2, 17, 7, paper);
      r(tag + 1, y - 1, 4, 5, '#ae4735');
      r(tag + 6, y, 9, 1, dark);
      r(tag + 6, y + 2, 6, 1, dark);
    }
  }
  for (let x = 0; x <= w - 2; x += span) {
    r(x, -h, 3, h, cool ? steel : '#74432d');
    r(x, -h, 1, h, cool ? '#e7faf4' : '#cb8953');
  }
  if (cool) {
    r(0, -h, w, h, '#96dff528');
    r(1, -h, w - 2, 4, '#e6fffe');
    for (let x = 0; x < w; x += span) {
      for (let j = 0; j < 30; j++) r(x + 35 - j, -h + 6 + j * 2, 6, 2, '#ffffff33');
      r(x + span - 9, -48, 4, 22, dark);
      r(x + span - 8, -47, 2, 19, '#c8e1d9');
    }
    r(w - 3, -h, 3, h, steel);
  }
}

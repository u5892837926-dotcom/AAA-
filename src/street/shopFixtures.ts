import { storeShelf } from './storeDetails';
import { bookLabels, breadTray, pastry } from './shopDetails';
// Sizes are world units. The renderer and swept collision both use the same footprints.
export type Fixture = [
  number,
  number,
  number,
  number,
  number,
  'shelf' | 'oven' | 'island' | 'cart' | 'fern' | 'reading',
];
export function inventoryLayout(shop: number): Fixture[] {
  const stock: Fixture[] = [];
  const shelf = (x: number, y: number, w: number, h: number) => stock.push([x, y, w, 28, h, 'shelf']);
  switch (shop) {
    case 0:
      shelf(-330, 67, 170, 72);
      shelf(36, 68, 145, 60);
      for (const x of [-265, -156, 136, 241]) stock.push([x, 334, 79, 48, 25, 'island']);
      stock.push(
        [171, 193, 128, 40, 32, 'island'],
        [-196, 464, 100, 40, 26, 'island'],
        [186, 456, 70, 36, 61, 'fern'],
      );
      break;
    case 1:
      shelf(-350, 66, 225, 92);
      shelf(-74, 64, 217, 72);
      shelf(181, 74, 160, 84);
      shelf(-302, 321, 172, 57);
      shelf(-310, 477, 206, 52);
      stock.push(
        [191, 190, 102, 50, 22, 'reading'],
        [153, 353, 105, 48, 22, 'reading'],
        [86, 472, 150, 35, 24, 'island'],
      );
      break;
    case 3:
      stock.push([-308, 78, 184, 43, 92, 'oven']);
      shelf(17, 74, 175, 73);
      shelf(226, 67, 102, 76);
      for (const x of [-231, 152]) for (const y of [307, 452]) stock.push([x, y, 135, 46, 26, 'island']);
      break;
    case 4:
      shelf(-350, 62, 190, 72);
      shelf(-103, 62, 210, 68);
      shelf(148, 75, 180, 74);
      for (const x of [-286, 154]) for (const y of [315, 465]) shelf(x, y, 156, 52);
      stock.push([202, 195, 121, 46, 25, 'island'], [-90, 350, 57, 34, 22, 'island']);
      break;
    case 5:
      shelf(-339, 66, 199, 60);
      shelf(1, 60, 110, 63);
      stock.push([179, 146, 115, 52, 104, 'cart'], [-245, 319, 105, 51, 98, 'cart']);
      for (const x of [-240, 123]) stock.push([x, 442, 156, 58, 24, 'island']);
      stock.push([140, 289, 146, 51, 31, 'island']);
  }
  return stock;
}

export function drawStock(
  g: CanvasRenderingContext2D,
  shop: number,
  width: number,
  height: number,
  kind: Fixture[5],
  seed: number,
  assets: { props: HTMLImageElement; cafe: HTMLImageElement },
) {
  const r = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const ink = '#271a1b',
    brass = '#edb566';
  const colors = ['#af5141', '#b7772e', '#4e7758', '#d0af75', '#4e6567', '#873337'];
  if (shop === 4) return storeShelf(g, width, height, seed, kind === 'island');
  if (kind === 'oven') {
    r(0, -height, width, height, '#50423e');
    for (let x = 3; x < width - 5; x += width / 2) {
      for (const y of [-height + 4, -height + 45]) {
        r(x, y, width / 2 - 5, 39, '#a49582');
        r(x + 3, y + 4, width / 2 - 22, 30, ink);
        r(x + 6, y + 8, width / 2 - 28, 21, '#a93e1d');
        r(x + 6, y + 21, width / 2 - 28, 8, '#ed8c33');
        for (let k = 0; k < 4; k++) {
          r(x + 9 + k * 15, y + 18, 13, 8, '#963e13');
          r(x + 10 + k * 15, y + 16, 11, 7, '#ffbf55');
        }
        r(x + 7, y + 7, width / 2 - 31, 2, brass);
        for (let k = 0; k < 3; k++)
          r(x + width / 2 - 15, y + 7 + k * 8, 5, 5, k ? '#322c2a' : '#fb5531');
      }
    }
    return;
  }
  if (shop === 1 && assets.cafe.naturalWidth) {
    g.drawImage(
      assets.cafe,
      Math.abs(seed * 11) % 910,
      456,
      720,
      Math.min(416, height * 4),
      0,
      -height,
      width,
      height,
    );
    if(kind==='shelf') bookLabels(g,width,height,seed);
    return;
  }
  if (shop === 3 && kind === 'island') breadTray(g,width,height,seed);
  const rows = kind === 'island' ? 1 : Math.max(1, Math.floor(height / (shop === 0 ? 29 : 20)));
  r(0, -height, width, height, ink);
  for (let j = 0; j < rows; j++) {
    const y = -Math.round((j * height) / rows) - 6;
    r(0, y, width, 6, '#744227');
    r(0, y, width, 1, brass);
    if (shop === 0 && kind === 'island') {
      for (let k = 4; k < width - 18; k += 20) {
        r(k, y - 12, 14, 12, '#9c5133');
        r(k + 2, y - 11, 3, 10, '#c77748');
        r(k - 1, y - 15, 16, 4, '#de9359');
      }
    } else if (shop === 0) {
      for (let x = 1; x < width - 20; x += 28) {
        if (assets.props.naturalWidth)
          g.drawImage(assets.props, 1034 + (x % 3) * 101, 40, 270, 484, x, y - 43, 31, 43);
      }
    } else {
      for (let x = 5; x < width - 9; x += shop === 3 ? 21 : 10) {
        const n = Math.abs(Math.floor(x * 19 + j * 31 + seed));
        if (shop === 3) {
          pastry(g,x,y,n + Math.floor(j / 2));
        } else if (shop === 5) {
          for (let k = 1; k >= 0; k--) {
            const v = y - 9 - k * 8;
            r(x + 1, v + 1, 7, 8, '#672b1f');
            r(x, v + 2, 9, 5, ['#de4931', '#fdac24', '#8bac3a', '#bd3f42'][(j + Math.abs(seed) + Math.floor(x * 3 / width)) % 4]);
            r(x + 1, v + 2, 3, 2, '#ffe194');
            r(x + 5, v - 2, 4, 2, '#6c9236');
          }
        } else {
          if ((n + j) % 4 === 0) {
            r(x, y - 13, 9, 13, colors[(n + 2) % 6]);
            r(x, y - 13, 9, 2, brass);
            r(x + 1, y - 6, 7, 3, '#ebd7a9');
            continue;
          }
          const h = 10 + (n % 6);
          r(x + 2, y - h - 2, 4, 2, brass);
          r(x, y - h, 8, h, colors[n % 6]);
          r(x, y - h + 3, 8, 4, '#eee1ae');
          r(x + 1, y - h, 1, h, '#ffefcb66');
          r(x + 6, y - h, 2, h, '#120d183d');
        }
      }
    }
    for (let x = 13; x < width - 12; x += 38) r(x, y + 1, 9, 4, '#f6db9c');
  }
  for (let x = 0; x <= width; x += Math.ceil(width / 3)) {
    r(x, -height, 3, height, '#613620');
    r(x, -height, 1, height, '#bf874f');
  }
  if (shop === 5) {
    // Decorative price cards, never quote an invented shop price.
    g.save();
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const cx = Math.round(width * (i + 0.5) / 3);
      r(cx - 12, -12, 24, 12, '#ffe4a6');
      g.fillStyle = '#983329';
      g.fillText('¥', cx - 6, -6);
      r(cx, -7, 9, 2, '#82432c');
      r(cx, -4, 6, 1, '#82432c');
    }
    g.restore();
  }
}

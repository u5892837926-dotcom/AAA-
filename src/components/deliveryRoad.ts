// The simulation still uses longitudinal distance x. Positive distance is ahead of the rider.
export type Traffic = {
  x: number;
  lane: number;
  passed: boolean;
  speed: number;
  isGreenZone?: boolean;
  kind: number;
};
export const laneX = (i: number) => 180 + i * 120;
export const roadY = (x: number) => 684 - x;
type G = CanvasRenderingContext2D;
const ink = '#191c26';
function paint(g: G) {
  return (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
}
function tile(w: number, h: number, draw: (g: G) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  return c;
}
// Half-resolution atlases keep hard stepped edges while the road scrolls at full resolution.
function vehicle(kind: number) {
  return tile(50, 82, (g) => {
    const r = paint(g);
    function box(x: number, y: number, w: number, h: number, c: string) {
      r(x + 2, y, w - 4, h, c);
      r(x, y + 2, w, h - 4, c);
    }
    if (kind < 2) {
      const hero = kind === 0;
      const yellow = hero ? '#ffbb28' : '#68c4b7';
      box(18, 19, 15, 49, '#13121d85');
      box(22, 18, 6, 46, ink);
      box(20, 20, 10, 36, '#893c27');
      box(21, 22, 8, 23, yellow);
      r(22, 21, 6, 3, '#fff4ba');
      for (const x of [14, 32]) {
        r(x, 29, 5, 14, ink);
        r(x + 1, 31, 3, 9, '#596672');
        r(x, 26, 5, 5, ink);
        r(x + 1, 27, 3, 2, '#c0ebed');
      }
      box(16, 35, 18, 16, ink);
      box(17, 36, 16, 13, hero ? '#e97c17' : '#5f81a1');
      r(17, 37, 16, 2, '#fff2b2');
      box(17, 27, 16, 16, ink);
      box(18, 28, 14, 13, yellow);
      r(19, 29, 11, 3, '#fff2c9');
      r(18, 32, 14, 3, '#213444');
      r(20, 32, 6, 1, '#8dcbd2');
      r(21, 36, 4, 2, '#fff6cc');
      box(15, 45, 20, 16, ink);
      box(16, 46, 18, 12, yellow);
      r(17, 46, 16, 2, '#fff3c3');
      r(17, 57, 16, 2, '#974122');
      r(22, 60, 6, 2, '#ff523b');
      if (hero) {
        r(20, 50, 9, 4, '#813e19');
        r(23, 49, 7, 2, '#813e19');
        r(22, 51, 5, 1, '#ffeaa0');
      }
      return;
    }
    const truck = kind === 3,
      top = truck ? 6 : 12;
    const body = truck ? '#c16736' : kind === 2 ? '#5783a1' : '#c0bdb0';
    const edge = truck ? '#ffb662' : kind === 2 ? '#a2d1e0' : '#faf4db';
    box(12, top + 3, 31, 83 - top * 2, '#0a0e18a8');
    box(10, top, 30, 82 - top * 2, ink);
    box(11, top + 1, 28, 79 - top * 2, body);
    r(12, top + 3, 26, 2, edge);
    r(12, top + 5, 2, 45, edge);
    r(36, top + 4, 2, 46, '#1a203550');
    for (const x of [12, 32]) {
      r(x, top + 2, 6, 2, '#fff8c5');
      r(x, 78 - top, 6, 3, '#be3730');
      r(x + 1, 78 - top, 4, 1, '#ff9659');
    }
    r(22, 79 - top, 6, 2, '#9dcbee');
    r(7, top + 20, 36, 3, ink);
    r(7, top + 20, 36, 1, edge);
    box(13, top + 11, 24, 35, '#192938');
    r(15, top + 12, 20, 6, '#35566a');
    for (let i = 0; i < 6; i++) r(16 + i, top + 12 + i, 6, 1, '#6895a7');
    box(15, top + 20, 20, 19, body);
    r(16, top + 20, 18, 2, edge);
    if (truck) {
      box(8, 29, 34, 46, ink);
      r(9, 30, 32, 41, '#999792');
      r(10, 31, 29, 38, '#eee2cc');
      for (let i = 0; i < 7; i++) {
        r(12 + i * 4, 32, 1, 36, '#aeaba5');
        r(13 + i * 4, 32, 1, 36, '#fffae1');
      }
      r(9, 71, 32, 2, '#64564e');
    }
  });
}
function block() {
  return tile(300, 480, (g) => {
    const r = paint(g);
    let seed = 31;
    const rand = (n: number) => {
      seed = (seed * 16807) % 2147483647;
      return Math.floor((seed * n) / 2147483647);
    };
    r(0, 0, 300, 480, '#494953');
    for (let i = 0; i < 20000; i++)
      r(rand(300), rand(480), rand(4) + 1, 1, rand(2) ? '#ffffff0a' : '#14122318');
    for (let lane = 0; lane < 3; lane++) {
      const x = 90 + lane * 60;
      for (const k of [-15, 12]) r(x + k, 0, 5, 480, '#11182115');
      if (lane) for (let y = 0; y < 480; y += 48) r(x - 31, y, 2, 23, '#eee5cecc');
    }
    for (let j = 0; j < 3; j++) {
      const x = 90 + j * 60;
      for (let k = 0; k < 6; k++) r(x - 2 - k, 320 + k, 4 + k * 2, 1, '#e6e3d69f');
      r(x - 2, 326, 4, 15, '#e6e3d69f');
    }
    for (let k = 0; k < 14; k++) r(68 + k * 12, 144, 8, 40, '#ece4caca');
    r(65, 195, 170, 2, '#ece4ca');
    for (let side = 0; side < 2; side++) {
      g.save();
      if (side) {
        g.translate(300, 480);
        g.rotate(Math.PI);
      }
      r(0, 0, 58, 480, '#756e68');
      for (let y = 0; y < 480; y += 12)
        for (let x = 0; x < 56; x += 14) r(x, y, 13, 11, ['#ada28c', '#a19987', '#afa593'][rand(3)]);
      r(56, 0, 4, 480, '#423f40');
      r(55, 0, 3, 480, '#e9dab6');
      r(62, 0, 2, 480, '#ecc678');
      for (let y = 0; y < 480; y += 120) {
        const fabric = ['#ad4435', '#26716a', '#c58432', '#82483f'][y / 120];
        r(0, y + 2, 37, 116, '#28213177');
        r(0, y, 27, 114, '#4b3831');
        for (let j = 0; j < 14; j++) r(0, y + 3 + j * 8, 24, 6, j % 3 ? '#9b6953' : '#704840');
        r(22, y + 4, 12, 103, fabric);
        for (let j = 0; j < 13; j++) r(22, y + 5 + j * 8, 11, 4, '#f7dfb4');
        r(33, y + 4, 2, 103, '#33243373');
        r(22, y + 4, 2, 103, '#fff1b555');
        r(42, y + 14, 12, 13, '#534e46');
        for (let k = 0; k < 6; k++) r(60, y + 48 + k * 2, 4, 1, '#1d2230');
        for (let j = 0; j < 7; j++) {
          const x = 34 + rand(24),
            v = y + 18 + rand(30);
          r(x + 3, v + 3, 18, 18, '#11132445');
          for (let k = 0; k < 65; k++) {
            const dx = rand(19) - 9,
              dy = rand(19) - 9;
            if (dx * dx + dy * dy > 90) continue;
            r(
              x + dx,
              v + dy,
              4,
              4,
              ['#b3bf55', '#839a43', '#557a3f', '#315b3a', '#203f32'][
                Math.max(0, Math.min(4, Math.floor((dx + dy + rand(10) + 11) / 6)))
              ],
            );
          }
        }
      }
      g.restore();
    }
  });
}
export function createRoad(g: G) {
  const street = block(),
    sprites = [0, 1, 2, 3, 4].map(vehicle);
  const r = paint(g);
  let travel = 0;
  return (dt: number, speed: number, traffic: Traffic[], lane: number, dash: number, impact: number) => {
    travel = (travel + dt * 345 * speed * (impact > 0 ? 0.62 : 1)) % 960;
    g.imageSmoothingEnabled = false;
    for (let y = Math.round(travel) - 960; y < 720; y += 960) g.drawImage(street, 0, y, 600, 960);
    for (const o of traffic) {
      const x = laneX(o.lane),
        y = Math.round(roadY(o.x));
      if (o.isGreenZone) {
        r(x - 47, y - 29, 94, 58, '#42ebab42');
        for (let k = -1; k <= 1; k++)
          for (let i = 0; i < 14; i++)
            r(x - 28 + i * 4, y + k * 14 + Math.abs(7 - i) * 2, 4, 6, '#8dffcc');
      } else g.drawImage(sprites[o.kind], x - 50, y - 82, 100, 164);
    }
    const x = laneX(lane),
      y = roadY(110);
    if (dash > 0)
      for (let i = 0; i < 18; i++)
        r(x - 24 + i * 3, y + 34, 2, 24 + ((i * 31 + travel) % 74), '#ffca6a80');
    g.drawImage(sprites[0], x - 50, y - 82, 100, 164);
    if (impact > 0) r(0, 0, 600, 720, 'rgba(255,66,27,' + impact * 0.32 + ')');
  };
}

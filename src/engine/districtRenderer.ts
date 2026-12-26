import type { Facing } from './streetMotion';
import { bindStreet, brush as b, withBrush } from '../street';
import { drawCar, drawRider } from '../streetVehicles';
import {
  paintLamp,
  paintSurface,
  lampFalloff,
  resetLampCache,
  type LampSurface,
} from '../streetLamp';
import { getRasterImage, type RpgRenderFrameInput } from './rpgCanvasRenderer';
import { getVehicleRenderCoords, getWalkerRenderCoords } from './roadGraph';
import { projectHD, zoomHD } from './districtLayout';

const {
  material: m,
  shade,
  rect,
  plane,
  ground,
  prop,
  halo,
  textAt,
  noise,
} = b;
type Layer = { y: number; paint: () => void };
type Figure = {
  x: number;
  y: number;
  dir: number;
  facing: Facing;
  stride: number;
  moving: boolean;
  img: HTMLImageElement;
};
type Site = {
  x: number;
  y: number;
  kind: number;
  title: string;
  short: string;
  id?: string;
};
const sites: Site[] = [];
function row(y: number, list: [number, number, string, string, string?][]) {
  for (const [x, kind, title, short, id] of list)
    sites.push({
      x: x * 36 + 0.36 * y * 44,
      y: y * 44 * 0.62,
      kind,
      title,
      short,
      id,
    });
}
row(13, [
  [4, 0, '江湾冷库', '冷链'],
  [13, 2, '金海货运', '物流'],
  [22, 1, '南港码头', '码头', 'dock_suburb'],
]);
row(24, [
  [42, 0, '时代公寓', '公寓'],
  [51, 1, 'CBD 写字楼', '金融', 'cbd_office'],
  [60, 4, '东桥证券', '证券'],
]);
row(36, [
  [4, 0, '德仁药房', '药房'],
  [13, 2, '老城区 · 骑楼茶馆', '茶馆', 'old_town'],
  [24, 1, '新城工业园', '招工', 'industrial_park'],
  [77, 1, '大学城', '书局', 'university_town'],
  [84, 3, '日和面包', '烘焙'],
  [91, 4, '技能培训中心', '培训', 'training_center'],
]);
row(68, [
  [6, 1, '东桥书局', '书局'],
  [16, 2, '城中村 · 幸福里', '出租', 'urban_village'],
  [26, 3, '日和面包', '面包'],
  [43, 4, '百利便利店', '便利'],
  [58, 2, '不夜食街', '夜市', 'night_market'],
  [78, 0, '中心医院', '急诊', 'hospital'],
  [92, 1, '东桥派出所', '警务', 'police_station'],
]);
row(100, [
  [5, 4, '锦江花苑', '房产'],
  [15, 2, '发记酒楼', '酒楼'],
  [25, 1, '上河旅社', '旅社'],
  [43, 3, '中原市场', '菜市'],
  [58, 2, '巷口小吃', '小吃'],
  [78, 1, '河畔书店', '书局'],
  [92, 0, '桥南药房', '药房'],
]);

// Use the original street facade atlas, preserving the 54-unit doorway.
const signColors = ['#24504a', '#273e53', '#802c25', '#8e4e27', '#255746'];
const buildings = new Map<Site, HTMLCanvasElement>();
const block = document.createElement('canvas');
function clearScenery() {
  buildings.clear();
  block.width = 0;
  resetLampCache();
}
Promise.allSettled([
  ...Object.values(m).map((img) => img.decode()),
  document.fonts.ready,
]).then(clearScenery);
function building(site: Site) {
  const prior = buildings.get(site);
  if (prior) return prior;
  const canvas = document.createElement('canvas');
  canvas.width = 412;
  canvas.height = 488;
  const g = canvas.getContext('2d')!;
  g.translate(214, 464);
  withBrush(g, () => {
    const { kind: i, title, short } = site;
    b.shop(0, i, title);
    b.wallDetails(0, i, short);
    rect(-123, -106, 245, 33, '#38261e');
    rect(-120, -103, 239, 27, signColors[i]);
    for (let k = 0; k < 90; k++)
      rect(
        noise(k) * 222 - 119,
        -102 + noise(k + 44) * 23,
        noise(k + 1) * 12,
        2,
        '#25141a24',
      );
    for (const y of [-102, -78]) rect(-119, y, 237, 1, '#f7c986ad');
    for (const x of [-113, 113])
      for (const y of [-98, -81]) rect(x, y, 2, 2, '#ebbc78');
    textAt(title, 0, -82, title.length > 7 ? 17 : 20, '#ffe1ac');
    for (const y of [-110, -46]) rect(110, y, 48, 4, '#392621');
    rect(138, -108, 24, 68, '#4b2d26');
    rect(140, -106, 20, 64, '#ffe2a3');
    [...short].forEach((ch, j) => textAt(ch, 150, -81 + j * 23, 16, '#8b281c'));
    for (const side of [-1, 1]) {
      const u = side * 97;
      prop(2, u, 7, 50, 49);
      shade(u, 9, 31, 6, 0.68);
    }
    b.carton(76, 16, i);
    b.carton(63, 23, i + 1);
    b.streetBoard(42, 23, short[0]);
    b.cycle(-58, 28, true);
    if (i === 2 || i === 0) b.cycle(-113, 35, false);
  });
  buildings.set(site, canvas);
  return canvas;
}

function pavement() {
  if (block.width > 300) return;
  block.width = 416;
  block.height = 252;
  const g = block.getContext('2d')!;
  g.translate(70, 0);
  withBrush(g, () => {
    plane(m.paving, -220, 0, 600, 430, 0.24);
    plane(m.asphalt, -220, 211, 600, 210, 1.5);
    ground(-220, 211, 600, 5, '#e9dbbaa1');
  });
}

function scenery(
  g: CanvasRenderingContext2D,
  site: Site,
  night: number,
  open: boolean,
) {
  const { kind: i, title, short } = site;
  const canvas = building(site);
  const h = [324, 216, 324, 216, 324][i];
  if (!night) {
    g.drawImage(canvas, -214, -464);
    return;
  }
  g.save();
  g.globalAlpha = night;
  b.apartment(-68, -160, 36, 38, i + 1, false);
  b.apartment(18, -160, 38, 38, i + 2, i === 3);
  if (h > 216) b.apartment(-27, -262, 38, 38, i + 1, false);
  rect(-126, -h, 1.6, h, '#abcdff8a');
  rect(-120, -108, 240, 1, '#93b3e6b2');
  if (open) {
    b.nightSign(150, -74, i, false, short);
    b.nightSign(-110, -52, i, true, short);
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = night * 0.76;
    g.drawImage(canvas, 122, 394, 184, 66, -92, -70, 184, 66);
    textAt(title, 0, -82, title.length > 7 ? 17 : 20, '#ffc383');
    halo(0, -36, 82, '#ff913848', 0.64);
    b.organicLobe(g, 9, 14, 104, 49, '#ffa44e', 0.87, i, 0.52);
    b.organicLobe(g, 10, 13, 48, 29, '#ffcf73', 0.79, i + 2, 0.48);
  } else {
    rect(-31, -42, 62, 21, '#130f19ec');
    textAt('已打烊', 0, -27, 13);
  }
  g.restore();
}

const fixtures: {
  sx: number;
  sy: number;
  halfW: number;
  h: number;
  kind: LampSurface;
}[] = [
  { sx: 120, sy: 127, halfW: 6, h: 38, kind: 'pole' },
  { sx: 77, sy: 122, halfW: 24, h: 28, kind: 'planter' },
  { sx: 36, sy: 121, halfW: 9, h: 20, kind: 'bin' },
  { sx: 157, sy: 127, halfW: 6, h: 16, kind: 'hydrant' },
];
function fixture(kind: LampSurface) {
  if (kind === 'pole') {
    shade(120, 127, 18, 5, 0.7);
    rect(118, 22, 4, 105, '#29323c');
    rect(115, 116, 10, 11, '#343d3f');
    rect(93, 19, 29, 4, '#282831');
    rect(93, 22, 12, 12, '#66482f');
    rect(95, 24, 8, 8, '#ffe6a5');
  } else if (kind === 'planter') b.planter(77, 122, 47);
  else if (kind === 'bin') b.box(-41, 195, 14, 10, 20, '#456559', '#94a184');
  else {
    rect(154, 114, 6, 13, '#bb3926');
    rect(151, 117, 12, 4, '#98251f');
    rect(153, 111, 8, 3, '#f3763d');
  }
}

function road(g: CanvasRenderingContext2D, y: number) {
  plane(m.asphalt, -900, y - 74, 5500, 148, 1.5);
  ground(-900, y - 74, 5500, 148, '#8b806c44');
  for (let x = -900; x < 4400; x += 82) ground(x, y, 46, 3, '#e0bc74');
  for (const side of [-1, 1]) {
    for (let x = -900; x < 4400; x += 34)
      ground(x, y + side * 78 - 4, 33, 8, '#c9b999cc');
    ground(-900, y + side * 71, 5500, 4, '#e8ddc8bb');
  }
  for (const cross of [34, 68]) {
    const x = cross * 36;
    plane(m.asphalt, x - 76, y - 130, 152, 260, 1.5);
    for (const s of [-1, 1])
      for (let j = 0; j < 8; j++)
        ground(x + 110 * s - 32, y - 70 + j * 18, 64, 10, '#f7ebd098');
  }
  for (let x = 3; x < 99; x += 9) {
    const u = x * 36 + 0.36 * y;
    g.save();
    g.translate(u, y * 0.62 - 11);
    g.scale(1, 0.62);
    b.ring(0, 0, 14, '#272735');
    b.ring(0, 0, 11, '#948673');
    for (let k = -6; k <= 6; k += 3) rect(-8, k, 16, 1, '#2e2928');
    g.restore();
  }
}

function gateway(x: number, y: number, title: string) {
  const u = x * 36 + y * 15.84,
    v = y * 27.28;
  for (const s of [-1, 1]) {
    rect(u + 78 * s - 4, v - 106, 8, 106, '#692b20');
    rect(u + 78 * s - 7, v - 12, 14, 14, '#726152');
    prop(2, u + 78 * s, v + 2, 46, 52);
  }
  rect(u - 89, v - 121, 178, 37, '#522219');
  rect(u - 85, v - 117, 170, 29, '#97392a');
  rect(u - 96, v - 125, 192, 6, '#473538');
  rect(u - 86, v - 118, 172, 2, '#ffcf7e');
  textAt(title, u, v - 96, 20, '#ffecb8');
}

function wetStreet(
  g: CanvasRenderingContext2D,
  site: Site,
  t: number,
  night: number,
) {
  g.save();
  g.translate(site.x, site.y);
  for (let i = 0; i < 30; i++)
    b.organicLobe(
      g,
      noise(i) * 360 - 180,
      noise(i + 35) * 264 + 25,
      18 + noise(i + 13) * 59,
      9,
      '#071530',
      0.56,
      i,
    );
  g.globalCompositeOperation = 'screen';
  for (const dx of [0, 150, -110]) {
    const color = dx === 0 ? '#ffd9a2' : dx > 0 ? '#ff7545' : '#a1dfff';
    const y = dx === 0 ? 45 : 67;
    halo(dx, y, 58, color + '66', 0.44);
    for (let j = 0; j < 29; j++) {
      const w = noise(j + 3) * (dx === 0 ? 100 : 33);
      g.globalAlpha =
        (0.22 + night * 0.41) * (1 - Math.abs(j - 14) / 15) * noise(j + 1);
      rect(dx - w * 0.5 + Math.cos(j + t * 6) * 3, y + j - 14, w, 1, color);
    }
  }
  for (let j = 0; j < 52; j++) {
    const p = (t * 1.4 + noise(j + 46)) % 1;
    g.globalAlpha = (1 - p) * 0.72;
    g.strokeStyle = '#d2edff';
    g.lineWidth = 0.73;
    g.beginPath();
    g.ellipse(
      noise(j) * 348 - 174,
      noise(j + 1) * 335 + 8,
      1 + 9 * p,
      1 + p * 3,
      0,
      0,
      Math.PI * 2,
    );
    g.stroke();
  }
  g.restore();
}

export function figure(
  path: string,
  index: number,
  x: number,
  y: number,
  facing: Facing,
  moving: boolean,
  t: number,
): Figure {
  return {
    x,
    y,
    dir: facing === 'left' ? -1 : 1,
    facing,
    moving,
    img:
      getRasterImage('./assets/sprites/' + path + '.png') ??
      b.walkers[index % 8].img,
    stride: t * 76 + index * 9,
  };
}

const tint = {
  dawn: '#bfc6e8',
  day: '#fff9ec',
  dusk: '#ec996d',
  night: '#455888',
};
const actors = document.createElement('canvas');
const lampShade = document.createElement('canvas');
function layersFor(ctx: CanvasRenderingContext2D, surface: HTMLCanvasElement) {
  if (
    surface.width !== ctx.canvas.width ||
    surface.height !== ctx.canvas.height
  ) {
    surface.width = ctx.canvas.width;
    surface.height = ctx.canvas.height;
  }
  const g = surface.getContext('2d')!;
  g.resetTransform();
  g.clearRect(0, 0, surface.width, surface.height);
  g.setTransform(ctx.getTransform());
  return g;
}
export function renderDistrict(f: RpgRenderFrameInput, umbrella: number) {
  const {
    ctx: g,
    dayPhase: phase,
    rainy: wet,
    timeSec: t,
    hero,
    roadNet: net,
  } = f;
  if (!net) return;
  bindStreet(g, t, phase, wet, false, umbrella);
  const light = { dawn: 0.32, day: 0, dusk: 0.68, night: 1 }[phase];
  const z = zoomHD;
  const u = (f.width / 2 - f.camTx) / z,
    v = (f.height / 2 - f.camTy) / z;
  const visible = (x: number, y: number, margin = 120) =>
    Math.abs(x - u) < f.width / (2 * z) + margin &&
    Math.abs(y - v) < f.height / (2 * z) + margin;
  g.save();
  g.translate(f.camTx, f.camTy);
  g.scale(z, z);
  g.imageSmoothingEnabled = false;
  rect(-1800, -1500, 9500, 6400, '#8e7764');
  plane(m.paving, -1600, -1200, 7500, 6900, 0.24);
  for (const x of [34, 68]) {
    plane(m.asphalt, x * 36 - 76, -800, 152, 6100, 1.5);
    for (let y = -720; y < 4800; y += 88) ground(x * 36, y, 3, 45, '#e6ca91');
    for (const side of [-1, 1])
      ground(x * 36 + side * 74, -700, 3, 5800, '#ead5aa');
  }
  for (const y of [42.5, 73.5])
    if (Math.abs(v - y * 27.28) < 490) road(g, y * 44);
  for (const polygon of net.buildingPolygons) {
    const [x1, y1] = polygon[0],
      [x2, y2] = polygon[2];
    plane(m.paving, x1 * 36, y1 * 44, (x2 - x1) * 36, (y2 - y1) * 44, 0.38);
    ground(x1 * 36, y1 * 44, (x2 - x1) * 36, (y2 - y1) * 44, '#34263397');
    for (let k = x1 + 1; k < x2; k += 2.25) {
      const px = k * 36 + y1 * 15.84,
        py = y1 * 27.28;
      if (visible(px, py, 150)) {
        shade(px, py + 14, 89, 18, 0.55);
        prop(2, px, py + 28, 85, 55 + noise(k) * 24);
        if (k % 3 > 1.5) prop(0, px, py + 50, 168, 172);
      }
    }
  }
  const shops = sites.filter((s) => visible(s.x, s.y, 460) && s.y < v + 260);
  for (const s of shops) {
    const x = s.x,
      y = s.y;
    g.save();
    g.translate(x, y);
    if (m.alleys.naturalWidth) {
      const w = m.alleys.width / 4;
      g.drawImage(
        m.alleys,
        w * (s.kind % 4),
        0,
        w,
        m.alleys.height,
        -218,
        -310,
        100,
        310,
      );
    }
    g.transform(1, 0, -0.41, 1, 0, 0);
    shade(-18, 12, 195, 46, 0.83);
    g.restore();
  }
  for (const s of shops) {
    g.save();
    g.translate(s.x, s.y);
    scenery(g, s, 0, true);
    for (let j = 0; j < 3; j++) {
      g.strokeStyle = '#261c26ba';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-186, -181 + j * 6);
      g.quadraticCurveTo(0, -78 + j * 6, 186, -181 + j * 6);
      g.stroke();
    }
    g.restore();
  }
  // Keep the through routes clear between the plaza gardens and the arcades.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const py = 28 + i * 2.6;
      const a = (51 + side * 5.7) * 36 + py * 15.84,
        d = py * 27.28;
      if (!visible(a, d, 136)) continue;
      shade(a, d, 94, 14, 0.72);
      if (i % 2) prop(0, a, d, 112, 127);
      else b.planter(a, d, 82);
      prop(3, a + side * 72, d + 12, 46, 26);
    }
    for (let i = 0; i < 6; i++) {
      const py = 49 + i * 3;
      const a = (51 + side * 4.5) * 36 + py * 15.84,
        d = py * 27.28;
      if (!visible(a, d, 182)) continue;
      const cloth = signColors[i % 5];
      g.save();
      g.translate(a, d);
      shade(0, 0, 87, 13, 0.76);
      if (m.alleys.naturalWidth)
        g.drawImage(
          m.alleys,
          ((i % 4) * m.alleys.width) / 4,
          0,
          m.alleys.width / 4,
          m.alleys.height,
          -58,
          -170,
          116,
          170,
        );
      rect(-59, -96, 118, 23, cloth);
      textAt(
        ['桥南百货', '潮玩专柜', '日用小铺', '老字号', '新城服饰', '家用五金'][
          i
        ],
        0,
        -80,
        13,
      );
      for (let k = 0; k < 12; k++)
        rect(-60 + k * 10, -74, 10, 14, k % 2 ? cloth : '#eec78e');
      if (i % 2) b.stall(-9, 2);
      else {
        b.cycle(0, 0, true);
        prop(2, 29, 3, 38, 45);
      }
      g.restore();
    }
  }
  gateway(51, 33, '市中心广场');
  gateway(51, 57, '东桥商业街');
  // The back of a city block is cut away as the camera reaches its north pavement.
  for (const y of [7, 27, 49, 60, 85, 94])
    for (const x of [30, 38, 64, 72]) {
      const a = x * 36 + y * 15.84,
        d = y * 27.28;
      if (!visible(a, d, 180)) continue;
      shade(a, d, 76, 12, 0.73);
      prop(0, a, d, 110, 125);
      b.cycle(a - 31, d + 10, x === 38);
    }
  g.save();
  g.globalCompositeOperation = 'multiply';
  rect(u - 1700, v - 980, 3400, 1960, tint[phase]);
  if (wet) rect(u - 1700, v - 980, 3400, 1960, '#a9c2e5');
  if (!wet && phase !== 'night') {
    g.transform(1, 0, -0.65, 1, 0.65 * v, 0);
    for (let k = -2; k <= 2; k++) shade(u + k * 380, v + 3, 106, 650, 0.28);
  }
  g.restore();
  const figures: Figure[] = [];
  function add(
    path: string,
    index: number,
    x: number,
    y: number,
    facing: Facing,
    moving: boolean,
  ) {
    if (!visible(x * 36 + y * 15.84, y * 27.28)) return;
    const actor=figure(path,index,36*x,44*y,facing,moving,t);
    if (index===0 && hero.stride!==undefined) actor.stride=hero.stride/zoomHD;
    figures.push(actor);
  }
  const heroSprite =
    hero.wealthTier >= 3
      ? 'tycoon'
      : hero.wealthTier >= 2
        ? 'entrepreneur'
        : hero.originId;
  add(
    'hero/' + heroSprite,
    0,
    hero.x,
    hero.y,
    hero.facing,
    hero.isMoving,
  );
  for (const [i, n] of f.worldNpcs.entries())
    add('npcs/' + n.npc.id, i + 1, n.x, n.y, 'down', false);
  for (const [i, w] of f.walkers.entries()) {
    const p = getWalkerRenderCoords(w, net);
    add(
      'walkers/' +
        [
          'student',
          'commuter',
          'auntie',
          'elder',
          'office_lady',
          'student_amber',
        ][i % 6],
      i + 1,
      p.x,
      p.y,
      p.facingLeft ? 'left' : 'right',
      w.pauseTimer <= 0 && (umbrella === 0 || umbrella === 1),
    );
  }
  const layer: Layer[] = [];
  const act = layersFor(g, actors),
    shine = layersFor(g, lampShade);
  pavement();
  // Position each lamp group from the kerb so its light texture and feet
  // share the same paving/asphalt boundary on both rows of shops.
  const lit = shops
    .filter(
      (s) =>
        [36, 68].includes(Math.round(s.y / 27.28)) &&
        Math.abs(s.x - u) < f.width / (2 * z) + 280,
    )
    .map((s) => {
      const roadY = Math.round(s.y / 27.28) === 36 ? 42.5 : 73.5;
      return { ...s, x: s.x + 34, y: (roadY * 44 - 74 - 211) * 0.62 };
    });
  for (const s of shops) {
    const { x, y } = s;
    const open = !s.id || f.locationOpenMap.get(s.id) !== false;
    if (light) {
      g.save();
      g.translate(x, y);
      scenery(g, s, light, open);
      g.restore();
    }
    if (wet) wetStreet(g, s, t, light);
  }
  for (const s of lit) {
    const { x, y } = s;
    if (light) {
      g.save();
      g.translate(x, y);
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = light;
      const people = figures.map((p) => ({
        ...p,
        x: p.x - x + (0.36 * y) / 0.62,
        y: p.y - y / 0.62,
      }));
      paintLamp(g, block, 120, wet, fixtures, people, 36, [70, 0]);
      g.restore();
    }
    for (const a of fixtures) {
      layer.push({
        y: y + a.sy,
        paint: () => {
          act.save();
          act.translate(x, y);
          fixture(a.kind);
          act.restore();
          if (light) {
            shine.save();
            shine.translate(x, y);
            paintSurface(shine, a, a.kind, 120, wet, (ctx) =>
              b.paintSilhouette(ctx, () => fixture(a.kind)),
            );
            shine.restore();
          }
        },
      });
    }
    layer.push({
      y: y + 117,
      paint: () => {
        shade(x - 64, y + 117, 35, 7, 0.7);
        if (s.id === 'night_market' || s.kind === 3) b.stall(x - 65, y + 117);
        else prop(3, x - 65, y + 117, 46, 26);
      },
    });
  }
  for (const [i, p] of figures.entries()) {
    const x = p.x + p.y * 0.36,
      y = p.y * 0.62;
    if (wet)
      b.reflectActor(g, x, y, 20, () => b.person({ ...p, x: 0, y: 0 }, i - 1));
    layer.push({
      y,
      paint: () => {
        const paint = () => b.person(p, i - 1);
        paint();
        if (!light) return;
        const lamp = lit.find(
          (s) => lampFalloff(x - s.x - 120, y - s.y - 127, wet) > 0,
        );
        if (lamp) {
          shine.save();
          shine.translate(lamp.x, lamp.y);
          paintSurface(
            shine,
            { sx: x - lamp.x, sy: y - lamp.y },
            'walker',
            120,
            wet,
            (ctx) =>
              b.paintSilhouette(ctx, () => {
                ctx.translate(-lamp.x, -lamp.y);
                paint();
              }),
          );
          shine.restore();
        }
      },
    });
  }
  for (const node of f.trashNodes) {
    const x = node.x * 36 + node.y * 15.84,
      y = node.y * 27.28;
    layer.push({
      y,
      paint: () => {
        b.carton(x, y, 0);
        halo(x, y - 5, 22, '#ffe58288');
      },
    });
  }
  const traffic =
    f.showPolicePatrol && f.policeCar
      ? [...f.vehicles, f.policeCar]
      : f.vehicles;
  for (const [i, car] of traffic.entries()) {
    const pos = getVehicleRenderCoords(car, net);
    const x = pos.x * 36 + pos.y * 15.84,
      y = pos.y * 27.28 + 12;
    if (!visible(x, y)) continue;
    const vertical = Math.abs(pos.angleDeg) === 90;
    const dir = pos.angleDeg === 180 || pos.angleDeg === -90 ? -1 : 1,
      van = car.kind === 'van';
    const rider = i % 5 === 4 && car.kind !== 'police';
    const distance = car.progress * 36;
    if (wet)
      b.reflectActor(g, x, y, rider ? 36 : 90, (ctx) => {
        if (vertical) ctx.transform(0.36, 0.62, -0.64, 0.72, 0, 0);
        if (rider) {
          ctx.scale(dir, 1);
          drawRider(ctx, i % 2 === 0, b.walkers[i % 8].img, distance, m.parked);
        } else {
          drawCar(ctx, van, dir, car.kind === 'police' ? 2 : i % 4, distance);
          if (light) b.drawVehicleLights(0, 0, van, dir);
        }
      });
    layer.push({
      y,
      paint: () => {
        act.save();
        act.translate(x, y);
        if (vertical) act.transform(0.36, 0.62, -0.64, 0.72, 0, 0);
        shade(0, -5, 94, 17, 0.86);
        if (rider) {
          act.scale(dir, 1);
          drawRider(act, i % 2 === 0, b.walkers[i % 8].img, distance, m.parked);
        } else {
          drawCar(act, van, dir, car.kind === 'police' ? 2 : i % 4, distance);
          if (car.kind === 'police') {
            rect(-12, -58, 12, 6, '#e84237');
            rect(0, -58, 12, 6, '#4287ef');
          }
          if (light) {
            shine.save();
            shine.translate(x, y);
            if (vertical) shine.transform(0.36, 0.62, -0.64, 0.72, 0, 0);
            withBrush(shine, () => b.drawVehicleLights(0, 0, van, dir));
            shine.restore();
          }
        }
        act.restore();
      },
    });
  }
  if (wet) b.rainCurtain(false);
  withBrush(act, () =>
    layer.sort((a, b) => a.y - b.y).forEach((l) => l.paint()),
  );
  g.save();
  g.resetTransform();
  g.drawImage(actors, 0, 0);
  if (light) {
    act.resetTransform();
    act.globalCompositeOperation = 'source-in';
    act.fillStyle = tint[phase];
    act.fillRect(0, 0, actors.width, actors.height);
    act.globalCompositeOperation = 'source-over';
    g.globalCompositeOperation = 'multiply';
    g.drawImage(actors, 0, 0);
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = light;
    g.drawImage(lampShade, 0, 0);
  }
  g.restore();
  for (const s of lit)
    if (light) {
      halo(s.x + 99, s.y + 28, 20, '#ffab479e');
      rect(s.x + 95, s.y + 24, 8, 8, '#fff6bd');
    }
  if (f.walkDestPoint) {
    const [a, d] = projectHD(...f.walkDestPoint);
    b.ring(a / z, d / z, 9, '#ffe1a6aa', 1.5);
  }
  if (wet) b.rainCurtain(true);
  g.restore();
  b.focus();
}

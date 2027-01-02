import { advanceWalk, clearance, laneOffset } from './engine/rooms/ambientWalk';
import { shopLanes } from './street/shopLanes';
import { checkout } from './street/storeDetails';
import { paperWipe } from './street/chapters';
import {
  RESIDENTIAL_BOUNDS,
  RESIDENTIAL_BUILDINGS,
  RESIDENTIAL_HOME_DOOR,
  RESIDENTIAL_KIOSK,
  RESIDENTIAL_LANDLORD_DOOR,
  RESIDENTIAL_SOLIDS,
  RESIDENTIAL_SPAWN,
  alleyReturnPoint,
  isAtAlleyPortal,
  resolveResidentialProximity,
} from './engine/residentialMotion';
import { HOME_SOLIDS, drawHomeRoom, resolveHomeStation } from './street/homeRoom';
import { drawResidentialScene, type ResidentialNeighborRender } from './street/residentialScene';
import {
  advanceDriver,
  contactKnockback,
  crossing,
  findTouchedBox,
  keepInCrosswalk,
  loopHalf,
  walkingRoute,
} from './engine/streetTraffic';
import { pages, registerTop } from './street/shopDetails';
import { floristBench, fruitBench, marketGlow } from './street/marketDetails';
import { inventoryLayout, drawStock, type Fixture } from './street/shopFixtures';
import { NPC_SCHEDULE_MAP } from './engine/worldClock';
import { periodFromClockMinutes,clockMinutesFromPeriod } from './engine/streetSession';
import {
  activePedestrianCount,
  advanceWander,
  isShopOpenAt,
  mixColor,
  shopLightLevel,
  shopOpenFactor,
  skyAt,
  type SkyState,
} from './engine/cityClock';
import { pixelAudio } from './engine/audio';
import {
  createStaggeredUmbrella,
  stepStaggeredUmbrella,
  stepUmbrella,
  heldUmbrella,
  type StaggeredUmbrellaState,
} from './engine/umbrella';
import { layoutNearbyLabels } from './street/nameLabels';
import { streetPose } from './street/heroFrames';
import { preloadPoses } from './street/paperAtlas';
import {
  alleyBounds,
  fullStreetBounds,
  streetLanes,
  bikeBox,
  carBox,
  cafeBounds,
  cafeTarget,
  cameraTransform,
  contains,
  expand,
  followCamera,
  homeIndoorTarget,
  moveActor,
  projectStep,
  sandboxScaleFor,
  slide,
  streetBounds,
  type Facing,
} from './engine/streetMotion';
import { drawCar, drawBike, drawRider, SEDAN, VAN, sandboxScale } from './streetVehicles';
import {
  arm,
  bulbHeight,
  lampFalloff,
  paintLamp,
  paintSurface,
  type LampSurface,
  poleOffset,
  poleY,
  resetLampCache,
} from './streetLamp';
import {
  STREET_SHOP_CENTERS,
  registerStreetController,
  resolveStreetProximity,
  type HomeVisualState,
  type StreetWorldSnapshot,
  type StreetZone,
} from './street/streetBridge';
// The standalone demo installs its input and loop explicitly. React supplies
// its own canvas, clock and controls for the district and indoor views.
let c = document.createElement('canvas');
let g = c.getContext('2d')!;
let paintingLightMask = false;
function paintSilhouette(ctx: CanvasRenderingContext2D, paint: () => void) {
  const previous = g;
  g = ctx;
  paintingLightMask = true;
  try {
    paint();
  } finally {
    paintingLightMask = false;
    g = previous;
  }
}
const shops = STREET_SHOP_CENTERS.map(s=>s.name);
const centers = STREET_SHOP_CENTERS.map(s=>s.centerX);
const accents = ['#547760', '#395367', '#934839', '#c58338', '#386860', '#983d28'];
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
  alleys: load('street/alleys'),
  drinks: load('tex3d/props/crate_drink'),
  snacks: load('tex3d/props/crate_snack'),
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
const patternCache = new WeakMap<
  CanvasRenderingContext2D,
  WeakMap<HTMLImageElement, CanvasPattern>
>();
function tile(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
) {
  if (!img.naturalWidth) return;
  let perImg = patternCache.get(g);
  if (!perImg) {
    perImg = new WeakMap();
    patternCache.set(g, perImg);
  }
  let fill = perImg.get(img);
  if (!fill) {
    const created = g.createPattern(img, 'repeat');
    if (!created) return;
    perImg.set(img, created);
    fill = created;
  }
  fill.setTransform(new DOMMatrix().scale(scale));
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}
function fillScreen(color: string) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  g.restore();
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
  if (paintingLightMask) return;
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
let sandbox=false,minute=510,clockPaused=false;
let cachedSkyMinute=Number.NaN,cachedSky:SkyState=skyAt(510);
function sky():SkyState{
  if(cachedSkyMinute!==minute){
    cachedSkyMinute=minute;
    cachedSky=skyAt(minute);
  }
  return cachedSky;
}
let doorNotice:{text:string,x:number,until:number}|null=null;
const PERSON = 36;
const actorSize = () => sandbox ? sandboxScale.person : PERSON;
const streetScale=()=>sandbox?sandboxScaleFor({width:c.width,height:c.height}):WORLD_SCALE;
const carScale = () => sandbox ? sandboxScale.vehicle : 1;
function streetCar(ctx:CanvasRenderingContext2D,van:boolean,dir:number,paint:number,distance=0){
 ctx.save();
 ctx.scale(carScale(),carScale());
 drawCar(ctx, van, dir, paint, distance / carScale(), sandbox ? sandboxScale.cargoHeight : VAN.height);
 ctx.restore();
}
// Physics and artwork use the same world units as before. Only the camera scales
// to frame the hero at 68px (1440x900) and focus on 1-2 immediate storefronts.
const WORLD_SCALE = 68 / PERSON;
const FLOOR = 3 * PERSON;
const depths = [164, 96, 69, 82, 102, 108];
const signLabels = ['花房', '书局', '咖啡', '面包', '商店', '果行'];
const sideLabels = ['鲜花', '旧书', '手冲', '烘焙', '杂货', '鲜果'];
const neon = ['#62ffc2', '#57cfff', '#ff4945', '#ff9840', '#51eddf', '#ff8758'];
const heights = [3, 2, 3, 2, 3, 2].map((n) => n * FLOOR);
const widths = [246, 272, 266, 242, 259, 248];
const alleys = streetLanes;
const LAMP_TOP = poleY - bulbHeight - 9;
const poles = centers.map((x) => x + poleOffset);
function streetLightAt(sx: number, sy: number) {
  let peak = 0;
  for (const x of poles)
    peak = Math.max(peak, lampFalloff(sx - x, sy - poleY, rain));
  return peak;
}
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
function shop(x: number, i: number, label = shops[i]) {
  const h = heights[i],
    w = widths[i],
    left = x - w / 2;
  const col = [1, 0, 1, 2, 0, 2][i];
  const img = material.facade;
  // Roof and side share the projection of the old demo. Front faces use
  // separate UV regions so the door stays 54px tall for every roof height.
  const depth = depths[i];
  box(left, 0, w, depth, h, '#765040', '#635e58', '#302431');
  if (img.naturalWidth) {
    g.save();
    g.translate(left, 0);
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    g.drawImage(img, 1026, 0, 506, 573, -depth, -h, depth, h);
    rect(-depth, -h, depth, h, '#151626b0');
    for (let k = -depth + 11; k < 0; k += 46) rect(k, -h, 4, h, '#15142175');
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
    const lintel = sandbox ? sandboxScale.doorway + 4 : 58;
    g.drawImage(img, sx, 580, sw, 164, u, -FLOOR, w + 10, FLOOR - lintel);
    g.drawImage(img, sx, 744, sw, 260, u, -lintel, w + 10, lintel-4);
    g.drawImage(img, sx, 1004, sw, 20, u, -4, w + 10, 4);
    if (i > 0 && i < 4) {
      const signX = [39, 539, 1047][col];
      g.drawImage(img, signX, 584, 441, 89, x - 103, -104, 206, 28);
    }
    const sy = h > 300 ? 0 : 305;
    g.drawImage(img, sx, sy, sw, 580 - sy, left, -h, w, h - FLOOR);
    g.restore();
  }
  if (i === 0 || i >= 4) {
    rect(left, -FLOOR, w, 36, accents[i]);
    rect(left, -101, w, 2, '#e7d499');
    textAt(label, x, -80, 20);
  }
  if (sandbox) {
    const ink = accents[i];
    if(i===5 && material.props.naturalWidth){
      for(const dx of [-95,42]){
        rect(x+dx-3,-57,62,52,'#49291e');
        for(let row=0;row<3;row++)g.drawImage(material.props,630,225,265,109,x+dx,-55+row*16,56,16);
      }
    }
    rect(x-91,-101,182,24,'#2c1915');
    rect(x-90,-100,180,22,ink);
    rect(x-87,-99,174,1,'#ffdf9b99');
    for(const sign of [-1,1]){
      const u=x+sign*68;
      rect(u-6,-90,13,2,'#e9c783');
      rect(u-1,-93,3,8,'#e9c783');
    }
    textAt([...label].join(' '),x,-83,16,'#fff1c5');
  }
  // Tiled parapets and utility sheds sit above the apartment walls.
  plane(material.paving, left, -depth, w, depth, 0.28, h);
  ground(left, -depth, w, depth, '#39273766', h);
  box(left - 4, 3, w + 8, 9, 6, '#51382f', '#d4b486', '#3f3741', h);
  box(left + 24, -27, 72, depth / 2, 29, '#775446', '#d6ba8b', '#302836', h);
  for (let j = 0; j < 7; j++)
    rect(left + 10 + j * 8, -h - 55, 4, 19, '#3a2c29');
  if (i === 1 || i === 4)
    stamp(material.terrace, left - 30, -h - 112, w + 18, 120);
  else {
    stamp(material.foliage, left + 83, -h - 37, 93, 38);
    rect(left + 133, -h - 96, 2, 82, '#42312d');
    for (let j = -2; j <= 2; j++)
      line(
        left + 128 + j * 9,
        -h - 87,
        left + 138 + j * 9,
        -h - 103,
        '#42312d',
        1,
      );
    line(left + 106, -h - 95, left + 161, -h - 95, '#42312d');
    box(left + w - 66, -13, 46, 30, 41, '#859493', '#bec3b4', '#414447', h);
    for (let j = 0; j < 4; j++)
      rect(left + w - 71, -h - 14 - 11 * j, 46, 2, '#464349');
  }
  shade(x, 7, w * 0.82, 12, 0.57);
  for (const sign of [-1, 1]) {
    const u = x + sign * (w / 2 - 4);
    rect(u, -h, 4, h, '#3e3029');
    rect(u + 1, -h, 1, h, '#cf9360');
    for (let y = 12; y < h; y += 48) rect(u - 1, -y, 6, 3, '#302729');
  }
}
function sideStreets() {
  const atlas = material.alleys;
  for (const [i, x] of alleys.entries()) {
    const start = centers[i] + widths[i] / 2;
    const end = centers[i + 1] - widths[i + 1] / 2;
    const depth = [284, 277, 250, 287, 269][i];
    const w = end - start - 13;
    // The upper lane turns behind the exposed side of the next building.
    g.save();
    g.translate(start, 0);
    g.transform(1, 0, 0.025, 1, 0, 0);
    if (atlas.naturalWidth) {
      const sw = atlas.naturalWidth / 4;
      g.drawImage(
        atlas,
        (i % 4) * sw + 3,
        4,
        sw - 6,
        atlas.naturalHeight - 8,
        0,
        -depth,
        w,
        depth,
      );
    }
    const fog = g.createLinearGradient(0, -depth, 0, 0);
    fog.addColorStop(0, '#222737e1');
    fog.addColorStop(0.5, '#1b1f354f');
    fog.addColorStop(1, '#19141c28');
    g.fillStyle = fog;
    g.fillRect(0, -depth, w, depth);
    g.restore();
    for (let j = 0; j < 4; j++) {
      const a = x - 21 + j * 2;
      box(a, j * 6, 48, 7, 3, '#594739', '#b4a58d', '#4b463f', 9 - j * 3);
      for (let n = 0; n < 5; n++)
        rect(a + 4 + noise(n + j) * 38, j * 6 - 8, 3, 1, '#e7d8b4a0');
    }
  }
  if(sandbox) for(const [i,x] of alleys.entries()){
    const y=-188;
    rect(x-30,y-27,60,27,'#312a27');
    for(let k=-29;k<30;k+=7)rect(x+k,y-26,5,24,'#675347');
    rect(x-29,y-25,58,3,'#d7b875');
    textAt('居民院落',x,y-9,10);
    rect(x-4,y-34,8,6,'#ffd078');
    halo(x,y-29,45,'#ffd895d9');
    halo(x,y+18,24,'#ffbd653d',1.8);
    for(const side of [-1,1]){
      const u=x+side*29;
      carton(u,-38-18*(i%3),i);
      prop(2,u,-19-i*3,17,23);
    }
    for(let j=0;j<3;j++){
      g.beginPath();
      g.moveTo(x-58,-199-j*6);
      g.quadraticCurveTo(x,-165,x+60,-207+j*3);
      g.strokeStyle='#19171f';g.lineWidth=1.2;g.stroke();
    }
  }
  // Stepped blocks continue behind the far ends of the five playable shops.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const x = side * (1080 + j * 260) + (side>0?360:0) - 110,
        y = -48 - (j % 3) * 56;
      box(x, y, 223, 160, FLOOR * 3, '#665543', '#997554', '#38303b');
      stamp(
        j % 2 ? material.brick : material.tile,
        x + 0.36 * y,
        0.62 * y - 324,
        223,
        324,
      );
      tree(x + 13, y + 35, 70);
    }
  }
}
function roadDetails() {
  // Only faint wheel tracks remain below the painted lane markings.
  for (const y of [270, 318, 409, 457]) {
    for (let j = 0; j < 6; j++) ground(-1600, y + 2 * j, 3200, 2, '#13131c0a');
  }
  for (const x of [-1080, -590, -90, 520, 1040]) {
    for (const [dir, y] of [
      [-1, 294],
      [1, 434],
    ]) {
      g.save();
      g.transform(dir, 0, 0.36, 0.62, x + 0.36 * y, y * 0.62);
      rect(-36, -5, 54, 10, '#efe7cc9c');
      for (let k = 0; k < 21; k++)
        rect(12 + k, -20 + k, 1, 41 - 2 * k, '#efe7ccab');
      for (let k = 0; k < 47; k++)
        rect(-34 + noise(k) * 70, noise(k + 2) * 20 - 10, 4, 2, '#38363a8c');
      g.restore();
    }
  }
  for (const x of [-780, -373, 34, 429, 820]) {
    g.save();
    g.transform(1, 0, 0.36, 0.62, x, 244);
    ring(0, 0, 24, '#e9d6ad99', 3);
    textAt('20', 0, 8, 23, '#ede2c9a6');
    g.restore();
  }
  for (let i = 0; i < 630; i++) {
    const x = noise(i) * 2400 - 1200,
      y = (i % 2 ? 134 : 312) + noise(i + 19) * 21 - 10;
    rect(
      x,
      y,
      1 + noise(i + 2) * 6,
      2,
      ['#bd7b39', '#69422f', '#e6ca8c', '#595329'][i % 4],
    );
    if (i % 11 === 0) rect(x, y - 3, 6, 4, '#fff7de99');
  }
}
function carton(x: number, y: number, index: number) {
  shade(x, y, 19, 5, 0.75);
  if (index % 3 === 0) {
    rect(x - 10, y - 13, 20, 13, '#8a5132');
    rect(x - 9, y - 12, 18, 10, '#be874e');
    rect(x - 11, y - 16, 19, 4, '#ecc088');
    rect(x - 2, y - 15, 3, 13, '#e5c482');
    rect(x + 2, y - 10, 5, 4, '#ede0be');
  } else
    stamp(
      index % 2 ? material.drinks : material.snacks,
      x - 11,
      y - 17,
      22,
      17,
    );
}
function streetBoard(x: number, y: number, label: string) {
  shade(x, y, 22, 5, 0.8);
  line(x - 8, y, x - 4, y - 32, '#513323', 3);
  line(x + 9, y - 32, x + 15, y, '#714735', 3);
  rect(x - 11, y - 32, 24, 28, '#bf8849');
  rect(x - 9, y - 30, 20, 24, '#263e3c');
  textAt(label, x + 1, y - 19, 10);
  rect(x - 5, y - 15, 12, 1, '#ffe5a3');
  rect(x - 4, y - 11, 8, 1, '#ffe5a3');
}
function planter(x: number, y: number, w: number) {
  shade(x, y, 1.1 * w, 7, 0.8);
  rect(x - w / 2, y - 12, w, 12, '#623426');
  for (let j = 0; j < w - 2; j += 6)
    rect(x - w / 2 + 1 + j, y - 11, 5, 10, '#a9623e');
  stamp(material.foliage, x - w * 0.58, y - 33, w * 1.16, 26);
  for (let i = 0; i < 18; i++) {
    const u = x + noise(i + x) * w - w / 2,
      v = y - 14 - noise(i + 2) * 11;
    rect(u, v, 3, 3, i % 2 ? '#ed7051' : '#ffd686');
    rect(u + 1, v, 1, 1, '#fff7bf');
  }
}
function wallDetails(x: number, i: number, label = sideLabels[i]) {
  const h = heights[i];
  // Balconies and utility connections are anchored to the side columns.
  for (let floor = 1; floor < h / FLOOR; floor++) {
    const side = (i + floor) % 2 ? 1 : -1,
      u = x + side * 92,
      v = -floor * FLOOR - 24;
    line(u + 8, v, u + 15, v + 7, '#483a34', 3);
    rect(u - 16, v - 17, 35, 21, '#594d47');
    rect(u - 17, v - 20, 34, 20, '#d4c7ab');
    rect(u - 17, v - 20, 34, 2, '#eedabb');
    ring(u - 6, v - 10, 7, '#5b5147', 3);
    for (let n = -5; n <= 5; n += 2) rect(u - 11, v - 10 + n, 11, 1, '#80776c');
    for (let n = 0; n < 6; n++) rect(u + 5, v - 16 + 2 * n, 9, 1, '#675e51');
    if ((i + floor) % 2 === 0) {
      line(x - 68, v - 8, x + 48, v - 5, '#201d21', 1);
      for (let n = 0; n < 5; n++) {
        const a = x - 62 + n * 21,
          b = v - 8 + Math.floor(n * 0.7);
        const color = ['#c4644b', '#ead5af', '#518691', '#e5bb77', '#eae3d8'][
          n
        ];
        rect(a, b, 16, 6, color);
        rect(a + 3, b, 10, n % 2 ? 18 : 13, color);
        rect(a + 10, b, 3, 13, '#1816224d');
        rect(a + 4, b - 2, 2, 3, '#5a392c');
      }
    }
  }
  const a = x - 108;
  rect(a - 14, -79, 28, 4, '#3f3330');
  rect(a - 15, -75, 26, 46, '#291f21');
  rect(
    a - 13,
    -73,
    22,
    42,
    ['#47765f', '#386175', '#934530', '#9c5227', '#385951','#962d23'][i],
  );
  [...label].forEach((ch, k) => textAt(ch, a - 2, -57 + k * 19, 14));
  rect(a + 6, -27, 13, 21, '#585655');
  rect(a + 7, -26, 10, 10, '#989185');
}
const PARKED_Y = 602;
const parkedCars: [screenX: number, paint: number, van: boolean][] = [
  [-834, 2, false],
  [-576, 3, false],
  [-97, 1, false],
  [123, 2, false],
  [551, 2, true],
  [823, 0, false],
];
const southStalls = [
  [-325, 376],
  [255, 394],
  [-710, 390],
];
type ColBox = { x0: number; x1: number; y0: number; y1: number };
type Occluder = { sx: number; sy: number; halfW: number; h: number };
type StreetProp = {
  y: number;
  col?: ColBox;
  occlude?: Occluder;
  surface?: LampSurface;
  paint: () => void;
};
function toWorld(sx: number, sy: number): [number, number] {
  const wy = sy / 0.62;
  return [sx - 0.36 * wy, wy];
}
function buildStreetProps(): StreetProp[] {
  const list: StreetProp[] = [];
  const addScreen = (
    sx: number,
    sy: number,
    halfW: number,
    depthBack: number,
    depthFront: number,
    paint: () => void,
    shadowH = 0,
    surface?: LampSurface,
  ) => {
    const [wx, wy] = toWorld(sx, sy);
    list.push({
      y: wy,
      col:
        halfW > 0
          ? {
              x0: wx - halfW,
              x1: wx + halfW,
              y0: wy - depthBack,
              y1: wy + depthFront,
            }
          : undefined,
      surface,
      occlude: shadowH > 0 ? { sx, sy, halfW, h: shadowH } : undefined,
      paint,
    });
  };
  for (const [i, x] of centers.entries()) {
    // Street trees
    if (i === 0 || i === 1) {
      const tx = x - 147,
        ty = 58;
      list.push({
        y: ty,
        col: { x0: tx - 14, x1: tx + 14, y0: ty - 12, y1: ty + 5 },
        paint: () => tree(tx, ty, 72),
      });
    }
    if (i === 3) {
      const tx = x + 213,
        ty = 80;
      list.push({
        y: ty,
        col: { x0: tx - 14, x1: tx + 14, y0: ty - 12, y1: ty + 5 },
        paint: () => tree(tx, ty, 60),
      });
    }
    if (i % 2) {
      const tx = x + 99,
        ty = 747;
      list.push({
        y: ty,
        paint: () => tree(tx, ty, 66),
      });
    }
    // Storefront potted plants
    for (const dir of [-1, 1]) {
      const u = x + dir * 103;
      const pw = dir === 1 ? 50 : 43,
        ph = dir === 1 ? 52 : 40;
      addScreen(
        u,
        15,
        pw * 0.34,
        12,
        4,
        () => {
          shade(u, 13, 59, 10, 0.8);
          prop(2, u, 15, pw, ph);
        },
        36,
      );
    }
    // Curbside stalls or benches
    if (i === 0 || i === 3) {
      addScreen(x - 30, 125, 29, 20, 5, () => stall(x - 30, 125), 48);
    } else {
      const u = x - (x === 0 ? 49 : 82);
      addScreen(
        u,
        118,
        22,
        13,
        4,
        () => {
          shade(u - 5, 118, 37, 6, 0.88);
          prop(3, u, 118, 46, 26);
        },
        24,
      );
    }
    // South sidewalk potted plants
    if (i === 2 || i === 4) {
      addScreen(x + 145, 408, 20, 12, 5, () => prop(2, x + 145, 408, 61, 61));
    }
    // Streetlamp pole
    const lampX = poles[i];
    addScreen(
      lampX,
      poleY,
      7,
      8,
      4,
      () => {
        const top = LAMP_TOP;
        shade(x + 112, 126, 23, 6, 0.72);
        rect(lampX - 2, top + 4, 4, 104, '#354043');
        rect(lampX - 5, 116, 10, 11, '#384242');
        rect(lampX - 24, top + 1, 26, 3, '#333a40');
        rect(lampX - 27, top + 4, 12, 11, '#584836');
        rect(lampX - 25, top + 6, 8, 7, '#ffde91');
        rect(lampX - 29, top, 16, 4, '#373433');
      },
      38,
      'pole',
    );
    // Trash bin (world coordinates)
    list.push({
      y: 195,
      surface: 'bin',
      col: { x0: x - 40, x1: x - 23, y0: 183, y1: 197 },
      occlude: { sx: x - 31 + 0.36 * 195, sy: 0.62 * 195, halfW: 9, h: 20 },
      paint: () => {
        box(x - 38, 195, 13, 10, 20, '#426659', '#90a58b');
        rect(x + 34, 103, 9, 3, '#1c3738');
      },
    });
    // Fire hydrant
    if (i % 2 === 0) {
      addScreen(
        x + 157,
        127,
        6,
        7,
        4,
        () => {
          rect(x + 154, 114, 6, 13, '#b93926');
          rect(x + 151, 117, 12, 4, '#98251f');
          rect(x + 153, 111, 8, 3, '#f3763d');
        },
        16,
        'hydrant',
      );
      // Utility pole (base y-sorted; overhead cables stay on static layer)
      const a = x - 127;
      addScreen(
        a + 4,
        36,
        7,
        8,
        4,
        () => {
          rect(a, -210, 8, 246, '#645649');
          rect(a, -210, 3, 246, '#917f68');
          rect(a - 17, -199, 44, 5, '#423a37');
          for (let j = 0; j < 3; j++)
            rect(a - 12 + j * 15, -207, 6, 9, '#465059');
          for (let j = 0; j < 4; j++) rect(a, 3 + j * 7, 8, 4, '#f3b432');
        },
        44,
      );
      // Storefront parked bikes (west side, clear of doorway corridor)
      addScreen(x - 62, 39, 26, 11, 4, () => cycle(x - 62, 39, true), 28);
      addScreen(x - 120, 47, 25, 11, 4, () => cycle(x - 120, 47, false), 26);
    } else {
      const pole = x + 109;
      addScreen(
        pole + 3,
        36,
        6,
        8,
        4,
        () => {
          rect(pole, -228, 6, 264, '#463733');
          rect(pole, -228, 2, 264, '#bc8f60');
          rect(pole - 17, -220, 41, 4, '#41352b');
          for (let j = 0; j < 3; j++)
            rect(pole - 11 + 12 * j, -226, 5, 8, '#453d39');
        },
        44,
      );
    }
    // Storefront board, cartons, planter, bikes, and stalls
    const label = ['花', '书', '茶', '包', '米', '果'][i];
    addScreen(x + 49, 28, 12, 10, 4, () => streetBoard(x + 49, 28, label), 30);
    addScreen(x + 71, 21, 10, 9, 4, () => carton(x + 71, 21, i), 18);
    addScreen(x + 87, 27, 10, 9, 4, () => carton(x + 87, 27, i + 1), 18);
    addScreen(x - 76, 16, 19, 12, 4, () => planter(x - 76, 16, 36), 28);
    addScreen(
      x + 117,
      45,
      26,
      11,
      4,
      () => cycle(x + 117, 45, i % 2 === 1),
      28,
    );
    if (i !== 2)
      addScreen(
        x + 76,
        51,
        26,
        11,
        4,
        () => cycle(x + 76, 51, i % 2 === 0),
        26,
      );
    if (i % 2) {
      addScreen(x - 76, 48, 29, 18, 5, () => stall(x - 76, 48), 50);
    } else {
      addScreen(x - 145, 118, 10, 9, 4, () => carton(x - 145, 118, i + 1), 18);
      addScreen(x - 124, 117, 10, 9, 4, () => carton(x - 124, 117, i), 18);
      addScreen(x - 142, 103, 10, 9, 4, () => carton(x - 142, 103, i), 18);
    }
    // Curbside planter (i===3 shifted clear of crosswalk at world x=180)
    const px = i !== 3 ? x + 78 : x - 165;
    addScreen(px, 122, 24, 13, 4, () => planter(px, 122, 47), 28, 'planter');
    // South sidewalk parked bikes & planters
    if (i === 1 || i === 4) {
      const u = i === 4 ? x - 67 : x - 108;
      for (const [j, dx] of [-28, 14, 56].entries()) {
        const bx = u + dx,
          by = 374 + j * 4;
        addScreen(bx, by, 25, 11, 4, () => cycle(bx, by, j !== 1));
      }
      addScreen(u + 68, 404, 31, 13, 4, () => planter(u + 68, 404, 62));
    }
  }
  if(sandbox) for(const [x,y] of [[100,214],[260,514]]){
    const u=x+.36*y, v=.62*y;
    addScreen(u,v,4,4,3,()=>{
      shade(u,v,12,4,.66);
      rect(u-2,v-62,4,62,'#312c30');
      rect(u-1,v-60,1,59,'#bdb594');
      for(const skin of [0,3]){
        g.beginPath(); g.moveTo(u-17+skin,v-72+skin);
        g.lineTo(u+17-skin,v-72+skin);g.lineTo(u,v-40-skin);
        g.closePath();g.fillStyle=skin?'#fff5cf':'#b73225';g.fill();
      }
      textAt('让',u,v-56,11,'#571d17');
    },51)
  }
  // Parked cars & vans on south kerbside bays
  for (const [screenX, paint, van] of parkedCars) {
    const wx = screenX - 0.36 * PARKED_Y;
    list.push({
      y: PARKED_Y,
      col: carBox({x:wx,y:PARKED_Y},van,carScale()),
      paint: () => {
        g.save();
        g.translate(screenX, 0.62 * PARKED_Y);
        streetCar(g, van, 1, paint);
        g.restore();
      },
    });
  }
  // South stalls and their adjacent cartons
  for (const [sx, sy] of southStalls) {
    addScreen(sx, sy, 29, 20, 5, () => stall(sx, sy));
    for (let k = 0; k < 3; k++) {
      const cx = sx + 35 + k * 19,
        cy = sy - 3 + (k % 2) * 5;
      addScreen(cx, cy, 10, 9, 4, () => carton(cx, cy, k));
    }
  }
  return list;
}
function streetGeometry() {
  const streetProps = buildStreetProps();
  const lampCasters = streetProps.flatMap((p) => (p.occlude ? [p.occlude] : []));
  const propBoxes = streetProps.flatMap((p) => (p.col ? [p.col] : []));
  const streetSolids = propBoxes.map((b) => expand(b));
  const walkerSolids = propBoxes.map((b) => expand(b, 8, 4));
  return { streetProps, lampCasters, streetSolids, walkerSolids };
}
let geometry: ReturnType<typeof streetGeometry>;

function trafficSolids() {
  return [
    ...cars.map((car) => expand(carBox(car, car.dir < 0,carScale()))),
    ...riders.map((bike) => expand(bikeBox(bike))),
  ];
}
function marketDetails() {
  for (const [i, x] of centers.entries()) {
    wallDetails(x, i);
    if (i % 2 === 1) {
      const pole = x + 109;
      for (let j = 0; j < 3; j++) {
        g.strokeStyle = '#1f1b20db';
        g.lineWidth = j === 0 ? 2 : 1;
        g.beginPath();
        g.moveTo(pole, -219 + 6 * j);
        g.quadraticCurveTo(pole - 184, -162 + 3 * j, pole - 596, -201 + 5 * j);
        g.stroke();
      }
    }
  }
  // Only flat ground parking bay lines live on the static layer; parked cars
  // and all street props are y-sorted with pedestrians in drawTraffic().
  for (const [x] of parkedCars) {
    g.save();
    g.translate(x, 0.62 * PARKED_Y);
    rect(-87, -42, 174, 2, '#ffefc576');
    for (const u of [-87, 87]) rect(u, -42, 2, 53, '#ffefc576');
    g.restore();
  }
}
function streetEdges(){
  // Stop the paths at construction railings, leaving the through road open.
  for(const side of [-1,1]){
    const edge = side<0 ? fullStreetBounds.x0-14 : fullStreetBounds.x1+14;
    const start = side<0 ? edge-520 : edge;
    for(const y of [0,506]){
      ground(start,y,520,208,'#364032aa');
      for(let n=0;n<12;n++){
        const x=edge+side*(44+n*41);
        const depth=y+20+noise(n*7)*129;
        if(n%3===1) {
          tree(x,depth,53+noise(n)*21);
          planter(x+.36*depth+18,.62*depth+2,48);
        } else if(n%3===2) {
          box(x,depth,34,34,38,'#624329','#956943');
          carton(x+.36*depth,.62*depth-38,n);
        } else prop(2,x+.36*depth,.62*depth,67,54);
      }
      for(let j=0;j<9;j++){
        const d=y+22+j*22;
        box(edge-4,d,8,21,21,'#4b4139','#efb654','#965b2d');
        box(edge-4,d,8,21,7,'#201e23','#eac376','#242227',8);
        if(j%2===0)box(edge-5,d,10,6,32,'#563931','#ffe0a4');
      }
      const sx=edge+.36*(y+74)+side*43;
      const sy=.62*(y+74);
      rect(sx-2,sy-88,4,81,'#403d38');
      rect(sx-38,sy-85,76,37,'#302627');
      rect(sx-36,sy-83,72,33,'#eab759');
      textAt(side<0?'西桥施工':'东堤检修',sx,sy-69,12,'#39201c');
      textAt('行人止步',sx,sy-56,10,'#39201c');
    }
  }
  // A canal behind the opposite pavement, with an unbroken stone parapet.
  ground(-2300,689,4600,680,'#213944');
  for(let i=0;i<1400;i++){
    const y=690+noise(i)*310;
    ground(noise(i+16)*3600-1800,y,8+noise(i+31)*56,1.8,i%2?'#7593939a':'#152834');
  }
  for(let x=-1500;x<1680;x+=56){
    box(x,700,56,20,22,'#574d46','#a69880');
    box(x,700,6,20,31,'#483e3e','#b9a888');
    if(x%3===0)tree(x,817,54);
  }
}
function street() {
  ground(-3200, -2000, 6400, 4000, '#655b50');
  plane(material.paving, -2800, -700, 5600, 2700, 0.24);
  ground(-2800, -650, 5600, 650, '#1319278f');
  backdrop();
  sideStreets();
  plane(material.asphalt, -2800, 218, 5600, 284, 1.5);
  ground(-2800, 218, 5600, 284, '#7a70604a');
  for (let y of [218, 496]) ground(-2400, y, 4800, 6, '#fff2d1');
  for (let x = -1600; x < 1600; x += 84) ground(x, 358, 48, 4, '#e5bf78');
  for (let y = 234; y < 490; y += 24) ground(crossing.west, y, crossing.east-crossing.west, 13, '#eee5cf');
  // Transverse stop lines before each lane approach to the zebra crossing.
  ground(crossing.west - 18, 366, 6, 126, '#f2ead4cc');
  ground(crossing.east + 12, 226, 6, 126, '#f2ead4cc');
  paving();
  if(sandbox) streetEdges();
  roadDetails();
  // Stencils sit outside the stop lines on the approach to the crossing.
  for (const [x, y, dir] of [
    [134, 268, 1],
    [492, 182, -1],
  ]) {
    g.save();
    g.translate(x, y);
    g.transform(dir, 0, 0.36, 0.58 * dir, 0, 0);
    textAt('让 行', 0, 9, 26, '#e9e0bea6');
    for (let i = 0; i < 4; i++) rect(46 + 8 * i, -39, 3, 78, '#e4dfc498');
    for (let i = 0; i < 132; i++)
      rect(noise(i) * 118 - 38, noise(i + 2) * 70 - 35, 3, 2, '#34323a8f');
    g.restore();
  }
  for (const x of centers) {
    ground(x - 126, -35, 251, 56, '#1c172149');
    shade(x + 133, -22, 107, 138, 0.68);
  }
  centers.forEach((x, i) => shop(x, i));
  for (const x of centers) {
    shade(x, 136, 209, 10, 0.57);
    shade(x, 311, 183, 15, 0.53);
  }
  contactShadows();
  streetscape();
  fixtures();
  marketDetails();
  cables();
  festoons(false);
}
function festoons(lit: boolean) {
  for (const [start, end, top] of [
    [-620, -241, -165],
    [109, 465, -164],
  ]) {
    if (!lit) {
      g.beginPath();
      g.strokeStyle = '#271c18';
      g.lineWidth = 1.5;
      g.moveTo(start, top);
      g.quadraticCurveTo((start + end) / 2, top + 64, end, top);
      g.stroke();
    }
    for (let i = 1; i < 14; i++) {
      const t = i / 14,
        x = start + t * (end - start),
        y = top + 128 * t * (1 - t);
      if (lit) {
        halo(x, y + 7, 5, '#ffa42aca');
        rect(x - 1, y + 6, 3, 3, '#fff4d6');
        continue;
      }
      rect(x - 1, y, 2, 6, '#432e20');
      rect(x - 2, y + 5, 4, 4, '#ffe196');
    }
  }
}
let menuViewMode = false;
let menuSavedMinute = 720;
let menuSavedRain = false;
let lastFootstepBucket = 0;
function applyCamera(ctx: CanvasRenderingContext2D) {
  // The residential courtyard and the rental home reuse the street and shop
  // projections unchanged: one fixed sandbox zoom, slanted top-down view.
  const t=cameraTransform({width:c.width,height:c.height},streetScale(),sandbox,inside,camera);
  ctx.setTransform(t.scale,0,0,t.scale,t.x,t.y);
}
const PERF_ON =
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).has('perf');
const perfSamples: {
  frameMs: number[];
  drawMs: number[];
  stages: Record<string, number[]>;
} = { frameMs: [], drawMs: [], stages: {} };
let perfLastTick = 0;
function perfRec(name: string, ms: number) {
  if (!PERF_ON) return;
  let arr = perfSamples.stages[name];
  if (!arr) arr = perfSamples.stages[name] = [];
  arr.push(ms);
  if (arr.length > 120) arr.shift();
}
function perfReset() {
  perfSamples.frameMs.length = 0;
  perfSamples.drawMs.length = 0;
  perfSamples.stages = {};
  perfLastTick = 0;
}
function perfStats(arr: number[]) {
  if (!arr.length) return { avg: 0, p95: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const avg = arr.reduce((s, v) => s + v, 0) / arr.length;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return { avg: Number(avg.toFixed(2)), p95: Number(p95.toFixed(2)) };
}
let zone: StreetZone = 'street';
let homeInside = false;
let lastAlleyIndex = 2;
let homeVisualState: HomeVisualState = {
  renting: false,
  bedLevel: 1,
  deskLevel: 1,
  applianceLevel: 1,
  activeNeighbors: [],
};
const neighborSprites = {
  neighbor_qin: sprite('walkers/elder'),
  neighbor_mei: sprite('walkers/auntie_navy'),
  neighbor_ma: sprite('npcs/old_hai'),
} as const;
let trackedResidentialX: number | undefined;
const neighborUmbrellas = new Map<ResidentialNeighborRender['id'], StaggeredUmbrellaState>();
function updateNeighborUmbrellas(dt: number) {
  const active = homeVisualState.activeNeighbors ?? [];
  for (const id of neighborUmbrellas.keys()) {
    if (!active.some(n => n.id === id)) neighborUmbrellas.delete(id);
  }
  for (const n of active) {
    // Arrivals already have shelter or an open umbrella. Only weather changes animate.
    if (n.sheltered) {
      neighborUmbrellas.delete(n.id);
      continue;
    }
    const state = neighborUmbrellas.get(n.id) ?? createStaggeredUmbrella(rain);
    neighborUmbrellas.set(n.id, stepStaggeredUmbrella(state, rain, dt, rain ? pickOpenDelay : pickCloseDelay));
  }
}
function getResidentialNeighbors(): ResidentialNeighborRender[] {
  return (homeVisualState.activeNeighbors ?? []).map((n) => ({
    ...n,
    img: neighborSprites[n.id],
    umbrellaProgress: neighborUmbrellas.get(n.id)?.progress ?? 0,
    spriteKey: n.id === 'neighbor_qin' ? 'elder' : n.id === 'neighbor_mei' ? 'mei' : 'ma',
  }));
}
function isKioskOpenAt(m: number): boolean {
  const norm = ((m % 1440) + 1440) % 1440;
  return norm >= 390 && norm < 1350;
}
// Shops frame with cafeTarget; the rental home shares it except at its south
// doorway, where the view eases down to keep the hero above the HUD.
function indoorTarget(p: {x:number; y:number}) {
  return homeInside ? homeIndoorTarget(p) : cafeTarget(p);
}
function enterHomeRoom() {
  if (menuViewMode) return;
  paperWipe(c);
  doorNotice = null;
  zone = 'residential';
  inside = true;
  homeInside = true;
  resetContactFeedback();
  umbrellaProgress = 0;
  player.x = 0;
  player.y = 505;
  player.facing = 'up';
  player.dir = 1;
  player.stride = 0;
  player.moving = false;
  const t = indoorTarget(player);
  camera.x = t.x;
  camera.y = t.y;
  keys.clear();
  pixelAudio.play('door');
  emitStateChange(true);
}
function leaveHomeRoom() {
  if (menuViewMode) return;
  paperWipe(c);
  doorNotice = null;
  zone = 'residential';
  inside = false;
  homeInside = false;
  resetContactFeedback();
  umbrellaProgress = 0;
  player.x = RESIDENTIAL_HOME_DOOR.x;
  player.y = RESIDENTIAL_HOME_DOOR.y + 22;
  player.facing = 'down';
  player.dir = 1;
  player.stride = 0;
  player.moving = false;
  camera.x = player.x;
  camera.y = player.y;
  keys.clear();
  pixelAudio.play('door');
  emitStateChange(true);
}
function enterResidentialZone(alleyIdx = 2) {
  if (menuViewMode) return;
  lastAlleyIndex = Math.max(0, Math.min(streetLanes.length - 1, alleyIdx));
  paperWipe(c);
  doorNotice = null;
  inside = false;
  homeInside = false;
  zone = 'residential';
  resetContactFeedback();
  umbrellaProgress = 0;
  player.x = RESIDENTIAL_SPAWN.x;
  player.y = RESIDENTIAL_SPAWN.y;
  player.facing = 'up';
  player.dir = 1;
  player.stride = 0;
  player.moving = false;
  camera.x = player.x;
  camera.y = player.y;
  keys.clear();
  pixelAudio.play('door');
  emitStateChange(true);
}
function leaveResidentialZone() {
  if (menuViewMode) return;
  paperWipe(c);
  doorNotice = null;
  inside = false;
  homeInside = false;
  zone = 'street';
  resetContactFeedback();
  umbrellaProgress = 0;
  const pt = alleyReturnPoint(lastAlleyIndex);
  player.x = pt.x;
  player.y = pt.y;
  player.facing = 'down';
  player.dir = 1;
  player.stride = 0;
  player.moving = false;
  camera.x = player.x;
  camera.y = player.y;
  keys.clear();
  pixelAudio.play('door');
  emitStateChange(true);
}
function draw() {
  const tStart = PERF_ON ? performance.now() : 0;
  applyCamera(g);
  g.imageSmoothingEnabled = false;

  if (inside && homeInside) {
    drawHomeRoom({
      ctx: g,
      width: c.width,
      height: c.height,
      nowMs: last,
      sky: sky(),
      rain,
      levels: {
        bedLevel: homeVisualState.bedLevel,
        deskLevel: homeVisualState.deskLevel,
        applianceLevel: homeVisualState.applianceLevel,
      },
      playerY: player.y,
      nearStation: resolveHomeStation(player.x, player.y),
      wood: material.wood,
      rug: material.rug,
      drawPlayer: () => person(player, -1),
    });
  } else if (inside) {
    if (block.height !== 1900) paintBlock();
    const t0 = PERF_ON ? performance.now() : 0;
    room();
    if (PERF_ON) perfRec('room', performance.now() - t0);
    const t1 = PERF_ON ? performance.now() : 0;
    lighting();
    if (PERF_ON) perfRec('lighting', performance.now() - t1);
  } else if (zone === 'residential') {
    drawResidentialScene({
      ctx: g,
      width: c.width,
      height: c.height,
      nowMs: last,
      sky: sky(),
      rain,
      renting: homeVisualState.renting,
      kioskOpen: isKioskOpenAt(minute),
      trackedTargetX: trackedResidentialX,
      player,
      neighbors: getResidentialNeighbors(),
      heroUmbrella: umbrellaProgress,
      heroScale: actorSize() / PERSON,
      reflectActor,
      drawHeroReflection: () => person({ ...player, x: 0, y: 0 }),
      drawNeighborUmbrella(n, column) {
        return drawUmbrella(n.id === 'neighbor_mei' ? 3 : n.id === 'neighbor_ma' ? 4 : 1,
          0, false, n.umbrellaProgress, n.facing, column, 30 / 1.15);
      },
      materials: {
        paving: material.paving,
        tile: material.tile,
        brick: material.brick,
        foliage: material.foliage,
        drinks: material.drinks,
        snacks: material.snacks,
        parked: material.parked,
        props: material.props,
      },
      drawPlayer: () => person(player, -1),
      paintRainCurtain: rainCurtain,
      drawDoorNotice: () => {
        if (!doorNotice) return;
        if (last >= doorNotice.until) { doorNotice = null; return; }
        const remain = (doorNotice.until - last) / 1400;
        const u = player.x + 0.36 * player.y;
        const v = 0.62 * player.y - 68;
        const msgW = Math.max(128, doorNotice.text.length * 13 + 24);
        g.save();
        g.globalAlpha = Math.min(1, remain * 3);
        rect(u - msgW / 2, v - 14, msgW, 22, '#231812eb');
        textAt(doorNotice.text, u, v + 2, 12, '#ffd591');
        g.restore();
      },
    });
  } else {
    renderLitOutdoors();
  }
  contactFeedback();
  g.resetTransform();
  const tf = PERF_ON ? performance.now() : 0;
  focus();
  if (PERF_ON) perfRec('focus', performance.now() - tf);
  const tm = PERF_ON ? performance.now() : 0;
  if (!menuViewMode) minimap();
  if (PERF_ON) perfRec('minimap', performance.now() - tm);
  if (!hudDelegated && !menuViewMode) hud();
  if (PERF_ON) {
    const now = performance.now();
    perfSamples.drawMs.push(now - tStart);
    if (perfSamples.drawMs.length > 120) perfSamples.drawMs.shift();
    if (perfLastTick > 0) {
      perfSamples.frameMs.push(now - perfLastTick);
      if (perfSamples.frameMs.length > 120) perfSamples.frameMs.shift();
    }
    perfLastTick = now;
  }
}
function resize() {
  c.width = innerWidth;
  c.height = innerHeight;
  draw();
}

function sprite(name: string) {
  const img = new Image();
  img.src = './assets/sprites/' + name + '.png';
  return img;
}
type StreetPerson = {
  stride: number;
  moving: boolean;
  x: number;
  y: number;
  img: HTMLImageElement;
  dir: number;
  facing: Facing;
};
const player = {
  facing: 'down' as Facing,
  stride: 0,
  moving: false,
  x: 0,
  y: 128,
  img: sprite('hero/hero'),
  dir: 1,
};
const camera = { x: 0, y: 128 };
const keys = new Set<string>();
let inputLocked = false;
let hudDelegated = false;
let lastNotifyTime = 0;
let lastDiscreteKey = '';
const interactListeners = new Set<(snap: StreetWorldSnapshot) => void>();
const changeListeners = new Set<(snap: StreetWorldSnapshot) => void>();
function getWorldSnapshot(): StreetWorldSnapshot {
  if (inside && homeInside) {
    const canExitCafe = Math.abs(player.x) <= 52 && player.y >= 490;
    const homeStation = resolveHomeStation(player.x, player.y) ?? undefined;
    return {
      x: player.x,
      y: player.y,
      inside: true,
      zone: 'residential',
      room: 'home',
      period,
      rain,
      minute: sandbox ? Math.floor(minute) : undefined,
      shopsOpen: sandbox
        ? Object.fromEntries(STREET_SHOP_CENTERS.map((shop) => [shop.id, isShopOpenAt(shop.id, minute)]))
        : undefined,
      nearestShopId: null,
      nearestShopName: null,
      canEnterCafe: false,
      canExitCafe,
      nearCafeBar: false,
      homeStation,
    };
  }
  if (zone === 'residential' && !inside) {
    const rprox = resolveResidentialProximity(player.x, player.y, getResidentialNeighbors());
    return {
      x: player.x,
      y: player.y,
      inside: false,
      zone: 'residential',
      period,
      rain,
      minute: sandbox ? Math.floor(minute) : undefined,
      shopsOpen: sandbox
        ? Object.fromEntries(STREET_SHOP_CENTERS.map((shop) => [shop.id, isShopOpenAt(shop.id, minute)]))
        : undefined,
      nearestShopId: null,
      nearestShopName: null,
      canEnterCafe: false,
      canExitCafe: false,
      nearCafeBar: false,
      canExitResidential: rprox.canExitToStreet,
      nearHomeDoor: rprox.nearHomeDoor,
      nearLandlordBoard: rprox.nearLandlordBoard,
      nearKiosk: rprox.nearKiosk,
      nearNeighborId: rprox.nearestNeighbor?.id,
      nearNeighborName: rprox.nearestNeighbor?.name,
    };
  }
  const prox = resolveStreetProximity(player.x, player.y, inside);
  if (sandbox && inside) {
    const site=STREET_SHOP_CENTERS[roomIndex];
    prox.nearCafeBar = player.x>=-325 && player.x<=-40 && player.y>=114 && player.y<=245;
    prox.nearestShopId = prox.nearCafeBar ? site.id : null;
    prox.nearestShopName = prox.nearCafeBar ? site.name : null;
  }
  const nearby = sandbox && !inside && !prox.nearestShopId
    ? walkers.findIndex((p,i) => i < centers.length && p.wait <= 0 && Math.hypot(player.x-p.x,player.y-p.y)<48)
    : -1;
  const alleyPortal = sandbox && !inside ? isAtAlleyPortal(player.x, player.y) ?? undefined : undefined;
  return {
    x: player.x,
    y: player.y,
    inside,
    zone: 'street',
    alleyPortal,
    speakerShop: STREET_SHOP_CENTERS[nearby]?.id,
    minute:sandbox?Math.floor(minute):undefined,
    shopsOpen:sandbox?Object.fromEntries(STREET_SHOP_CENTERS.map((shop)=>[shop.id,isShopOpenAt(shop.id,minute)])):undefined,
    room:inside?STREET_SHOP_CENTERS[roomIndex].id:undefined,
    entrance: sandbox && !inside && player.y>=0 ? prox.nearestShopId??undefined : undefined,
    period,
    rain,
    ...prox,
  };
}
function emitStateChange(force = false) {
  const snap = getWorldSnapshot();
  const openKey = sandbox ? STREET_SHOP_CENTERS.map((shop) => (isShopOpenAt(shop.id, minute) ? '1' : '0')).join('') : '';
  const discreteKey = `${snap.zone ?? 'street'}|${snap.inside}|${snap.room ?? ''}|${snap.period}|${snap.rain}|${snap.nearestShopId ?? ''}|${snap.canEnterCafe}|${snap.canExitCafe}|${snap.nearCafeBar}|${snap.alleyPortal ?? ''}|${snap.canExitResidential ?? ''}|${snap.nearHomeDoor ?? ''}|${snap.nearLandlordBoard ?? ''}|${snap.nearKiosk ?? ''}|${snap.nearNeighborId ?? ''}|${snap.homeStation ?? ''}|${snap.minute ?? ''}|${openKey}`;
  const now = performance.now();
  if (!force && discreteKey === lastDiscreteKey && now - lastNotifyTime < 120) {
    return;
  }
  lastDiscreteKey = discreteKey;
  lastNotifyTime = now;
  for (const listener of changeListeners) listener(snap);
}
function toggleInsideCafeDoor(): boolean {
  if (menuViewMode) return false;
  if (!inside && sandbox) {
    const entrance=getWorldSnapshot().entrance;
    if(!entrance) return false;
    if(!isShopOpenAt(entrance,minute)){
      const shop=STREET_SHOP_CENTERS.find(s=>s.id===entrance)!;
      doorNotice={text:shop.name+' 已打烊',x:shop.centerX,until:last+1400};
      return false;
    }
    roomIndex=STREET_SHOP_CENTERS.findIndex(s=>s.id===entrance);
  } else if (Math.abs(player.x)>52 || (inside ? player.y < 490 : player.y > 135)) return false;
  paperWipe(c);
  placeAtDoor(!inside);
  pixelAudio.play('door');
  emitStateChange(true);
  return true;
}
const UMBRELLA_PALETTES = [
  ['#2d4361', '#48688c', '#88abc7'], // deep navy
  ['#8f3834', '#ba544a', '#e68f7e'], // muted crimson
  ['#2f5c52', '#478273', '#85b8a8'], // forest teal
  ['#b37e2e', '#d9a44c', '#f5d48a'], // warm mustard
  ['#574261', '#7c628a', '#b69ec2'], // slate plum
  ['#88a2b5', '#b9d1e0', '#e6f3fa'], // clear vinyl
];
let umbrellaProgress = 0;
const pickOpenDelay = () => 0.15 + Math.random() * 1.7;
const pickCloseDelay = () => 0.15 + Math.random() * 1.25;
function drawUmbrella(
  paletteIdx: number,
  bob: number,
  isHero: boolean,
  progress: number,
  facing: Facing,
  column: number,
  width = 24,
) {
  if (progress <= 0) return;
  const [dark, mid, hi] = isHero
    ? ['#1d2940', '#385373', '#8caaca']
    : UMBRELLA_PALETTES[paletteIdx % UMBRELLA_PALETTES.length];
  const {
    handX: hx,
    handY,
    tipX: cx,
    tipY,
    radius: r,
    depth,
    fan,
    draw,
  } = heldUmbrella(progress, facing, column, width);
  const hy = handY, cy = tipY + bob;
  g.save();
  g.globalAlpha = draw;
  // The authored sprite is painted next, masking the shaft at the hair and face.
  const strokePole = (x: number, y: number, u: number, v: number) => {
    line(x, y, u, v, '#231c25', 2);
    line(x, y, u, v, '#d0b990', .75);
  };
  strokePole(hx, hy, cx, cy);
  const grip = () => {
    const side = facing === 'left' || facing === 'down' ? -1 : 1;
    rect(hx - 1, hy + 1, 2, 4, '#321e1a');
    rect(hx - .5, hy + 1, 1, 3, '#bd7746');
    rect(hx - 1 + side, hy + 4, 2, 1, '#502d21');
  };
  if (facing === 'up') grip();
  g.restore();
  g.save();
  g.globalAlpha = draw;
  g.translate(cx, cy);
  if (!isHero && paletteIdx % UMBRELLA_PALETTES.length === 5)
    g.globalAlpha *= 0.76;
  // Five fabric gores pivot about the ferrule. The centre stays over the head
  // even as the actor changes facing or the walking sprite bobs.
  g.fillStyle = '#191525aa';
  g.beginPath();
  g.ellipse(0, depth, r * 0.96, 2 * fan, 0, 0, Math.PI * 2);
  g.fill();
  const ribs = [-1, -0.64, -0.22, 0.22, 0.64, 1];
  const colors = [dark, mid, hi, mid, dark];
  for (let i = 0; i < 5; i++) {
    const a = r * ribs[i],
      b = r * ribs[i + 1];
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(a * 0.91, depth * (1 - fan) * 0.5, a, depth);
    g.quadraticCurveTo((a + b) * 0.5, depth - 1.6 * fan, b, depth);
    g.quadraticCurveTo(b * 0.91, depth * (1 - fan) * 0.5, 0, 0);
    g.fillStyle = colors[i];
    g.fill();
    g.strokeStyle = dark;
    g.lineWidth = 0.55;
    g.stroke();
  }
  rect(-0.8, -1.5, 1.6, 2.3, '#ebcd95');
  if (fan < 0.1) rect(-r, depth * 0.59, 2 * r, 1.4, '#30283a');
  if (rain && fan > 0.75) {
    for (const side of [-1, 1]) {
      const phase = (last * 0.0019 + paletteIdx * 0.227 + side * 0.31 + 1) % 1;
      const fall = phase * phase;
      g.globalAlpha = (1 - phase * 0.8) * fan;
      const x = side * r - fall * 2.2,
        y = depth + fall * 23;
      rect(x - 0.5, y, 1, 1.6 + phase * 2.5, '#cbf4ff');
      rect(x - 0.9, y + 1, 1.7, 0.75, '#ecffff');
    }
  }
  g.restore();
  if (facing === 'up') return;
  // Near arm: expose only the section below the shoulder. Leave the palm
  // pixels between shaft and hooked grip intact, including during folding.
  return () => {
    g.save();
    g.globalAlpha = draw;
    if (cy < hy - 1) {
      const xAt = (y: number) => hx + (cx - hx) * (y - hy) / (cy - hy);
      const end = Math.max(cy, -21);
      strokePole(xAt(hy - 1), hy - 1, xAt(end), end);
    }
    grip();
    g.restore();
  };
}
function drawPersonShadow(p: StreetPerson, step: number) {
  // Grounded contact shadow directly beneath feet
  const s = sky();
  g.fillStyle = s.night > 0.5 && !inside && streetLightAt(p.x+.36*p.y,.62*p.y) > .1 ? '#120e184a' : '#120e18ac';
  g.beginPath();
  g.ellipse(
    step * 0.4,
    0,
    10 + Math.abs(step) * 0.8,
    3.6 - Math.abs(step) * 0.3,
    0,
    0,
    Math.PI * 2,
  );
  g.fill();

  // Directional cast shadow driven by sunlight (day/dusk) or nearest light (night)
  let dx = -16;
  let dy = 8;
  let alpha = rain ? 0.18 : 0.36;
  if (inside) {
    dx = -8 - 10 * (1 - s.night);
    dy = 6 + 3 * (1 - s.night);
    alpha = 0.24 + 0.08 * (1 - s.night);
  } else if (s.sunStrength > 0.03) {
    // Sun elevation drives shadow direction and length (long at sunrise / sunset).
    dx = s.shadowDx;
    dy = s.shadowDy;
    alpha = rain ? 0.28 * Math.max(0.35, s.sunStrength) : s.shadowAlpha;
  } else {
    // Night / dawn: cast shadow dynamically away from nearest dominant light source
    const sx = p.x + 0.36 * p.y;
    const sy = 0.62 * p.y;
    let bestD = 145;
    let bestLx = sx;
    let bestLy = sy - 20;
    const check = (lx: number, ly: number, weight = 1) => {
      const d = Math.hypot(sx - lx, (sy - ly) * 1.25) / weight;
      if (d < bestD) {
        bestD = d;
        bestLx = lx;
        bestLy = ly;
      }
    };
    for (const [i, x] of centers.entries()) {
      check(x, 0, 1.15); // glowing shop doorway
      if (i === 0 || i === 3) check(x - 30, 125, 0.72);
      if (i % 2) check(x - 76, 48, 0.72);
    }
    for (const car of cars) {
      const hx =
        car.x +
        car.y * 0.36 +
        car.dir * carScale() * ((car.dir > 0 ? SEDAN : VAN).length / 2 - 2);
      check(hx, car.y * 0.62 - 14, 1.1);
    }
    if (bestD < 140) {
      const vx = sx - bestLx;
      const vy = sy - bestLy;
      const dist = Math.max(8, Math.hypot(vx, vy));
      const prox = 1 - bestD / 145;
      const len = 14 + 16 * Math.min(1, bestD / 85);
      dx = (vx / dist) * len;
      dy = (vy / dist) * len * 0.56;
      alpha = (rain ? 0.28 : 0.48) * (0.38 + 0.62 * prox);
    } else {
      alpha = 0;
    }
  }
  // The lamp layer already projects the walker into its own pool.
  if (!inside && s.lightAlpha > 0.05)
    alpha *= 1 - Math.min(1, streetLightAt(p.x + 0.36 * p.y, 0.62 * p.y) * 3);
  if (alpha > 0.04) {
    g.save();
    const grad = g.createLinearGradient(0, 0, dx, dy);
    grad.addColorStop(0, `rgba(10, 9, 20, ${alpha.toFixed(2)})`);
    grad.addColorStop(0.65, `rgba(10, 9, 20, ${(alpha * 0.42).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(10, 9, 20, 0)');
    g.fillStyle = grad;
    const px = -dy * 0.25;
    const py = dx * 0.14;
    const norm = Math.max(1, Math.hypot(px, py));
    const nx = (px / norm) * 6.5;
    const ny = (py / norm) * 3.5;
    g.beginPath();
    g.moveTo(-nx, -ny);
    g.lineTo(nx, ny);
    g.lineTo(dx + nx * 1.2, dy + ny * 1.2);
    g.lineTo(dx - nx * 1.2, dy - ny * 1.2);
    g.closePath();
    g.fill();
    g.restore();
  }
}
function person(p: StreetPerson, umbrellaIdx = -1) {
  g.save();
  g.translate(p.x + 0.36 * p.y, 0.62 * p.y);
  g.scale(actorSize()/PERSON,actorSize()/PERSON);
  const { frame, step, bob, column } = streetPose(p.img, p.facing, p.stride, p.moving);
  if (!paintingLightMask) drawPersonShadow(p, step);
  if (p.img.naturalWidth) {
    const uProg =
      'umbrella' in p
        ? (p as (typeof walkers)[number]).umbrella.progress
        : umbrellaProgress;
    const paintGrip = !inside && uProg > 0
      ? drawUmbrella(Math.max(0, umbrellaIdx), bob, umbrellaIdx < 0, uProg, p.facing, column)
      : undefined;
    const heroContact =
      p === player && !inside && !menuViewMode && !paintingLightMask && last < contactUntil;
    const blinkOn = heroContact && Math.floor((contactUntil - last) / 85) % 2 === 0;
    g.imageSmoothingEnabled = false;
    g.save();
    if (blinkOn) g.globalAlpha *= 0.76;
    g.drawImage(frame, -12, -PERSON, 24, PERSON);
    g.restore();
    if (blinkOn) {
      litCtx.clearRect(0, 0, 64, 64);
      litCtx.save();
      litCtx.translate(32, 54);
      litCtx.drawImage(frame, -12, -PERSON, 24, PERSON);
      litCtx.globalCompositeOperation = 'source-atop';
      litCtx.fillStyle = '#ffd080';
      litCtx.fillRect(-32, -54, 64, 64);
      litCtx.restore();
      g.save();
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = 0.58;
      g.drawImage(litScratch, -32, -54);
      g.restore();
    }
    if ('pause' in p && Number(p.pause) > 0 && !uProg) {
      g.save();
      g.scale(p.dir, 1);
      const hand = Math.round(Math.sin(last * 0.007));
      rect(4, -18 + hand, 6, 8, '#242536');
      rect(5, -17 + hand, 4, 5, '#c0e5de');
      rect(4, -12 + hand, 4, 3, '#ecb881');
      g.restore();
    }
    if (!paintingLightMask && !inside && sky().lightAlpha > 0.02) {
      const light = localLightStrength(p.x, p.y);
      if (light > 0.04) {
        litCtx.clearRect(0, 0, 64, 64);
        litCtx.save();
        litCtx.translate(32, 54);
        litCtx.drawImage(frame, -12, -PERSON, 24, PERSON);
        litCtx.globalCompositeOperation = 'source-atop';
        litCtx.fillStyle = '#ffd28a';
        litCtx.fillRect(-32, -54, 64, 64);
        litCtx.restore();
        g.save();
        g.globalCompositeOperation = 'screen';
        g.globalAlpha = Math.min(0.38, light * 0.85 * sky().lightAlpha);
        g.drawImage(litScratch, -32, -54);
        g.restore();
      }
    }
    paintGrip?.();
  }
  g.restore();
}
function resetContactFeedback() {
  contactUntil = 0;
  contactCooldownUntil = 0;
  touching = false;
  knockVx = 0;
  knockVy = 0;
  knockLeft = 0;
}
function placeAtDoor(entering: boolean) {
  inside = entering;
  shopperSeconds = 0;
  resetContactFeedback();
  umbrellaProgress = 0;
  player.x = inside ? 0 : centers[roomIndex];
  player.y = inside ? 512 : sandbox ? 128 : 68;
  player.facing = inside ? 'up' : 'down';
  player.dir = 1;
  player.stride = 0;
  player.moving = false;
  const { x, y } = inside ? cafeTarget(player) : player;
  camera.x = x;
  camera.y = y;
}

let last = performance.now();
let previewStopped=false;
function tick(now: number) {
  if(previewStopped)return;
  if (inside && shopLanes[roomIndex] && !menuViewMode) {
    shopperSeconds = advanceWalk(shopperSeconds, (now - last) / 1000, inputLocked || clockPaused || document.hidden);
  }
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (menuViewMode) {
    umbrellaProgress = 0;
    camera.x = player.x;
    camera.y = player.y;
    const trafficBoxes = trafficSolids();
    traffic(dt, trafficBoxes);
    draw();
    requestAnimationFrame(tick);
    return;
  }
  if(sandbox&&!clockPaused){
    minute=advanceWander(minute,dt);
    period=periodFromClockMinutes(minute);
  }
  umbrellaProgress = inside ? 0 : stepUmbrella(umbrellaProgress, rain, dt);
  if (!inside && zone === 'residential') updateNeighborUmbrellas(dt);
  else neighborUmbrellas.clear();
  const posing = umbrellaProgress > 0 && umbrellaProgress < 1;
  const down = (a: string, b: string) =>
    Number(!inputLocked && !posing && knockLeft <= 0 && (keys.has(a) || keys.has(b)));
  const dx = down('d', 'arrowright') - down('a', 'arrowleft'),
    dy = down('s', 'arrowdown') - down('w', 'arrowup');
  const trafficBoxes = inside || zone === 'residential' ? [] : trafficSolids();
  const bounds = inside
    ? cafeBounds
    : zone === 'residential'
      ? RESIDENTIAL_BOUNDS
      : sandbox
        ? alleyBounds(player)
        : streetBounds;
  const solids = inside
    ? homeInside
      ? HOME_SOLIDS
      : sandbox
        ? [...rooms[roomIndex].solids, { x0: -118, x1: -69, y0: 115, y1: 186 }]
        : rooms[roomIndex].solids
    : zone === 'residential'
      ? RESIDENTIAL_SOLIDS
      : [...geometry.streetSolids, ...trafficBoxes];
  let next = moveActor(player, { x: dx, y: dy }, dt, bounds, solids);
  if (!inside && zone === 'street' && !inputLocked && !menuViewMode) {
    const hitIndex = trafficBoxes.findIndex((b) => findTouchedBox(next, [b]) !== null);
    const hitBox = hitIndex >= 0 ? trafficBoxes[hitIndex] : null;
    if (hitBox && !touching && last >= contactCooldownUntil) {
      contactUntil = last + 950;
      contactCooldownUntil = last + 650;
      const kb = contactKnockback(next, hitBox, 20);
      knockVx = kb.x / KNOCK_DURATION;
      knockVy = kb.y / KNOCK_DURATION;
      knockLeft = KNOCK_DURATION;
      if (hitIndex < cars.length || riders[hitIndex - cars.length]?.motor) warnTraffic();
      else pixelAudio.play('alert');
    }
    touching = hitBox !== null;
  } else {
    touching = false;
  }
  if (knockLeft > 0 && !inside && zone === 'street' && !menuViewMode) {
    const stepDt = Math.min(dt, knockLeft);
    const weight = (knockLeft - stepDt * 0.5) / KNOCK_DURATION;
    const pushed = slide(
      next,
      { x: knockVx * 2 * weight * stepDt, y: knockVy * 2 * weight * stepDt },
      bounds,
      solids,
    );
    next = { ...next, x: pushed.x, y: pushed.y };
    knockLeft = Math.max(0, knockLeft - stepDt);
  }
  Object.assign(player, next);
  player.dir = player.facing === 'left' ? -1 : 1;
  const stepBucket = Math.floor(player.stride / 22);
  if (player.moving && stepBucket !== lastFootstepBucket) {
    lastFootstepBucket = stepBucket;
    pixelAudio.play('footstep');
  }
  const target = inside ? indoorTarget(player) : player;
  Object.assign(camera, followCamera(camera, target, dt));
  if (!inside && zone === 'street') {
    for (let i = 0; i < chatUmbrellas.length; i++) {
      chatUmbrellas[i] = stepStaggeredUmbrella(
        chatUmbrellas[i],
        rain,
        dt,
        rain ? pickOpenDelay : pickCloseDelay,
      );
    }
    traffic(dt, trafficBoxes);
  }
  emitStateChange(false);
  draw();
  requestAnimationFrame(tick);
}
let trackedShopX: number | undefined;
function minimap() {
  if (inside && homeInside) return;
  if (zone === 'residential' && !inside) {
    g.save();
    g.translate(c.width - 210, sandbox ? 112 : 24);
    rect(0, 0, 186, 104, '#151715bb');
    g.strokeStyle = '#ffffff55';
    g.strokeRect(0.5, 0.5, 185, 103);
    const rx = (x: number) => 93 + x * 0.12;
    const ry = (y: number) => 22 + y * 0.17;
    // Buildings + kiosk
    for (const [bi, b] of RESIDENTIAL_BUILDINGS.entries()) {
      rect(rx(b.centerX - b.width / 2), 10, b.width * 0.12, 16, bi === 2 && homeVisualState.renting ? '#c98842aa' : '#d6c4a355');
    }
    rect(rx(RESIDENTIAL_KIOSK.centerX - RESIDENTIAL_KIOSK.width / 2), 13, RESIDENTIAL_KIOSK.width * 0.12, 13, '#4c8e7caa');
    // Courtyard features
    rect(rx(-540), ry(245), 18, 12, '#4a7a9caa');
    rect(rx(-145), ry(255), 14, 12, '#8fa37caa');
    rect(rx(365), ry(245), 16, 12, '#5a82a6aa');
    // South exit arch
    rect(rx(-55), 90, 14, 6, '#ffd080aa');
    if (trackedResidentialX !== undefined) {
      const tx = rx(trackedResidentialX);
      g.strokeStyle = '#ffbf6b';
      g.lineWidth = 2;
      g.strokeRect(tx - 12, 9, 24, 18);
    }
    g.fillStyle = '#ffcb58';
    g.beginPath();
    g.arc(rx(player.x), ry(player.y), 4, 0, 7);
    g.fill();
    g.restore();
    return;
  }
  g.save();
  g.translate(c.width - 210, sandbox?112:24);
  rect(0, 0, 186, 104, '#151715bb');
  g.strokeStyle = '#ffffff55';
  g.strokeRect(0.5, 0.5, 185, 103);
  // North is up, coordinates match the projection-free road plan.
  const mx = (x: number) => 93 + (x - 180) * 0.077;
  rect(7, 44, 172, 25, '#847f7347');
  for (const y of [44, 69]) line(7, y, 179, y, '#e5dec8af', 1);
  for (let x = 10; x < 178; x += 9) rect(x, 56, 4, 1, '#dfc28488');
  for (const [i, x] of alleys.entries()) {
    const a = mx(x),
      bend = i % 2 ? 9 : -9;
    g.beginPath();
    g.moveTo(a, 45);
    g.lineTo(a, 18);
    g.lineTo(a + bend, 13);
    g.lineTo(a + bend, 6);
    g.strokeStyle = '#d8d4c299';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = '#45443d';
    g.lineWidth = 4;
    g.stroke();
    if (i !== 1) rect(a - 2, 69, 4, 21, '#bcbaa66b');
  }
  for (const x of centers) {
    rect(mx(x) - 10, 18, 20, 13, '#d6c4a32e');
    rect(mx(x) - 2, 22, 4, 4, '#fff0cd');
  }
  if (trackedShopX !== undefined) {
    const tx = mx(trackedShopX);
    g.strokeStyle = '#ffbf6b';
    g.lineWidth = 2;
    g.strokeRect(tx - 10, 17, 20, 15);
    g.beginPath();
    g.moveTo(tx - 5, 7);
    g.lineTo(tx + 5, 7);
    g.lineTo(tx, 14);
    g.closePath();
    g.fillStyle = '#ffd291';
    g.fill();
  }

  for (let y = 46; y < 69; y += 4) rect(mx(180) - 4, y, 8, 2, '#fff2d879');
  g.fillStyle = '#ffcb58';
  g.beginPath();
  g.arc(
    inside ? mx(centers[roomIndex]) : mx(player.y < 10 ? projectStep(player).x : player.x),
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
  const hudSky = sky();
  textAt(hudSky.hhmm + '  ' + hudSky.phaseLabel, 82, 49, 14);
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

let inside = false, roomIndex=2;
type Piece = [
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  kind: 'case' | 'bar' | 'table' | 'seat' | 'sofa' | 'plant' | 'books' | Fixture[5],
  guest?: number,
];
function tableGroup(x: number, y: number, guest?: number): Piece[] {
  return [
    [x - 24, y, 48, 40, 18, 'table'],
    [x - 55, y - 7, 24, 24, 10, 'seat', guest],
    [x + 31, y - 7, 24, 24, 10, 'seat'],
  ];
}
// Collision and painter order use the same footprint. Keep the aisle at x=0 free.
const furniture: Piece[] = [
  [-330, 67, 156, 28, 46, 'case'],
  [-311, 162, 189, 30, 23, 'bar'],
  [141, 78, 120, 26, 46, 'case'],
  [285, 72, 54, 27, 34, 'plant'],
  [-91, 51, 54, 23, 21, 'books'],
  [-364, 177, 36, 32, 48, 'plant'],
  ...tableGroup(256, 181, 0),
  ...tableGroup(-232, 303, 4),
  ...tableGroup(-130, 445, 6),
  ...tableGroup(213, 298),
  [163, 488, 86, 32, 12, 'sofa', 1],
  [178, 420, 48, 40, 18, 'table'],
  [264, 462, 45, 34, 39, 'plant'],
  [135, 479, 24, 24, 18, 'books'],
  [-350, 458, 121, 28, 46, 'case'],
  [-213, 454, 26, 28, 42, 'plant'],
  [316, 317, 38, 34, 52, 'plant'],
  [-131, 317, 41, 34, 48, 'plant'],
  [-86, 291, 58, 30, 22, 'books'],
  [140, 290, 36, 27, 35, 'plant'],
  [37, 145, 50, 25, 19, 'books'],
  [97, 150, 33, 30, 36, 'plant'],
  [-295, 343, 36, 29, 17, 'books'],
  [264, 333, 35, 31, 20, 'books'],
  [-57, 473, 28, 27, 35, 'plant'],
];
const rooms = shops.map((_,i) => {
  const pieces: Piece[] = i===2 ? furniture : [
    [-311,162,189,30,23,'bar'],
    [-362,180,37,31,55,'plant'],
    [320,324,38,27,46,'plant'],
    [-327,398,40,30,43,'plant'],
    ...inventoryLayout(i)
  ];
  pieces.sort((a,b)=>a[1]-b[1]);
  const solids = pieces.map(([x,y,w,d])=>expand({x0:x,x1:x+w,y0:y-d,y1:y},11,10));
  return {pieces,solids};
});
function floorRug(x: number, y: number, w: number, d: number) {
  g.save();
  g.transform(1, 0, 0.36, 0.62, 0, 0);
  g.imageSmoothingEnabled = false;
  stamp(material.rug, x, y, w, d);
  rect(x, y, w, d, '#34151c52');
  for (let k = 6; k < w - 7; k += 7) {
    for (const v of [y + 8, y + d - 11]) rect(x + k, v, 3, 3, '#ffe2a385');
    if (k % 3 === 0) {
      rect(x + k, y - 4, 2, 5, '#d7a86c');
      rect(x + k, y + d, 2, 5, '#d7a86c');
    }
  }
  g.restore();
}
function books(x: number, y: number, n: number) {
  const bindings = ['#84372b', '#376054', '#c48b34', '#424359', '#ad5240'];
  for (let j = 0; j < n; j++) {
    const u = x + Math.floor(noise(j + x) * 5),
      v = y - j * 4;
    rect(u, v - 4, 17, 4, bindings[(j + Math.abs(Math.round(x))) % 5]);
    rect(u + 2, v - 3, 14, 2, '#f0d5a1');
  }
}
function gallery(side = false) {
  const textures = [material.facade, material.alleys, material.cafe];
  if (!side)
    for (let k = 0; k < 12; k++) {
      const a = k % 6,
        b = Math.floor(k / 6);
      const x = 4 + 23 * a,
        y = -51 + 24 * b;
      const img = textures[(a + b) % 3];
      rect(x - 1, y, 22, 22, '#2a1416');
      rect(x, y + 1, 20, 20, '#ffe3ae');
      if (img.naturalWidth)
        g.drawImage(
          img,
          160 + a * 125,
          100 + b * 160,
          215,
          228,
          x + 2,
          y + 3,
          16,
          16,
        );
    }
  if (side)
    for (let i = 0; i < 5; i++) {
      const x = 32 + 107 * i;
      rect(x - 3, -107, 68, 92, '#291611');
      rect(x, -104, 62, 85, '#efd3a4');
      const source = textures[i % 3];
      if (source.naturalWidth)
        g.drawImage(source, i * 226, 42, 301, 412, x + 4, -99, 54, 61);
      textAt(
        ['巷口', '雨后', '书市', '晚灯', '山茶'][i],
        x + 31,
        -24,
        12,
        '#703827',
      );
    }
}
const roomView = document.createElement('canvas');
const cafeShellCache = document.createElement('canvas');
const cafeOverlayCache = document.createElement('canvas');
let cafeShellKey = '';
function drawCafeWindowRain() {
  g.save();
  g.beginPath();
  g.rect(143, -201, 257, 201);
  g.clip();
  rect(143, -201, 257, 201, mixColor('#506b8f', '#0a152e', sky().night) + '40');
  g.strokeStyle = '#d9ecff66';
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < 64; i++) {
    const ry = -201 + ((noise(i + 17) * 201 + last * 0.24) % 201);
    const rx = 143 + noise(i) * 257 - (ry + 201) * 0.08;
    g.moveTo(rx, ry);
    g.lineTo(rx - 1.5, ry + 11);
  }
  g.stroke();
  g.restore();
}
function paintCafeShellStatic() {
  if (!roomView.width || roomView.height !== 1060) {
    roomView.width = 2100;
    roomView.height = 1060;
    const ctx = roomView.getContext('2d')!;
    ctx.filter = 'blur(8px)';
    ctx.drawImage(block, 950, 270, 2100, 1060, 0, 0, 2100, 1060);
  }
  rect(-3000, -3000, 6000, 6000, '#100f18');
  g.drawImage(roomView, -1080, -500, 2160, 1280);
  rect(-3000, -3000, 6000, 6000, mixColor('#100e17', '#090a18', sky().night) + 'e0');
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
  if (wall.naturalWidth && roomIndex===2)
    g.drawImage(wall, 0, 0, 1774, 445, -402, -201, 804, 201);
  else if(wall.naturalWidth){
    tile(material.wood,-403,-203,806,204,1);
    rect(-403,-203,806,203,accents[roomIndex]+'ac');
    for(let u=-400;u<402;u+=60){
      rect(u,-200,4,200,'#311c2182');
      rect(u+4,-200,1,200,'#ffc67860');
    }
    g.drawImage(wall,1206,0,568,440,148,-200,252,200);
    g.drawImage(wall,1206,0,466,410,-398,-200,167,165);
    for(const u of [-231,139])rect(u,-201,9,201,'#45291e');
    rect(-128,-148,260,60,'#301f1b');
    rect(-125,-145,254,54,'#d6a460');
    rect(-123,-143,250,50,accents[roomIndex]);
    textAt([...shops[roomIndex]].join('  '),2,-108,29,'#fff0be');
    halo(0,-106,130,'#ffcd633e',.56);
    for (const u of [-224,98]) stamp(material.foliage,u,-201,91,62);
    const board=['鲜花预订　同城急送','旧书回收　以书换书','','手作烘焙　每日两炉','烟酒副食　日用百货','码头直送　当季鲜果'][roomIndex];
    rect(-114,-85,228,24,'#271d19');
    textAt(board,0,-68,14,'#ffe3af');
    for(const u of [-198,128]) {
      rect(u,-204,2,97,'#30201a');
      stamp(material.foliage,u-39,-146,75,57);
    }
  }
  if (sky().night > 0.02) {
    g.save();
    g.globalAlpha = sky().night;
    rect(143, -201, 257, 201, '#0a1937a6');
    g.restore();
  }
  for (const x of [-420, 400]) {
    box(x, 560, 20, 560, 125, '#633625', '#edb982', '#5e4736');
    g.save();
    g.translate(x, 0);
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    if (wall.naturalWidth)
      g.drawImage(wall, 100, 450, 1600, 432, 0, -125, 560, 125);
    rect(0, -125, 560, 125, x < 0 ? '#2010188c' : '#150e13ad');
    for (let j = 0; j < 7; j++) rect(j * 88, -125, 8, 125, '#41291f');
    if (x === 400) gallery(true);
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
  if (roomIndex!==2) {
    ground(-400,0,800,558,accents[roomIndex]+'36');
    floorRug(-298,169,221,83);
    floorRug(-36,350,111,174);
    if(roomIndex===1)floorRug(128,262,176,128);
  } else {
  floorRug(-328, 208, 288, 157);
  floorRug(11, 212, 167, 120);
  floorRug(86, 351, 211, 156);
  floorRug(-198, 373, 146, 117);
  floorRug(174, 102, 165, 112);
  floorRug(-85, 82, 88, 112);
  }
  // A scattering of worn seams and brass tacks follows the plank direction.
  for (let i = 0; i < 710; i++)
    ground(
      noise(i) * 747 - 380,
      noise(i + 9) * 517 + 5,
      2 + noise(i + 3) * 8,
      1,
      i % 3 ? '#2a15152e' : '#ffc88e40',
    );
  g.save();
  if(roomIndex===2) gallery();
  g.restore();
  // Diffuse daylight falls across the timber before the furniture occludes it.
  g.save();
  g.globalCompositeOperation = 'screen';
  if (1 - sky().night > 0.15 && !rain) {
    g.save();
    g.globalAlpha = Math.min(1, 1 - sky().night);
    for (const [x, y, r] of [
      [255, 41, 146],
      [189, 110, 133],
      [110, 194, 96],
    ]) {
      organicLobe(g, x, y, r, r * 0.72, '#ffcf7e', 0.38, y, -0.65);
    }
    g.restore();
  }
  for (const x of [-165, 138]) halo(x + 38, 78, 112, '#ffad483d', 0.6);
  g.restore();
  prop(2, -330, 74, 49, 61);
  prop(2, 393, 77, 46, 54);
}
function cafeShell() {
  const key = `${roomIndex}|${Math.round(minute / 10)}|${rain ? 1 : 0}|${block.height}`;
  if (cafeShellKey !== key) {
    cafeShellCache.width = 2200;
    cafeShellCache.height = 1300;
    const prev = g;
    g = cafeShellCache.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 1100, 520);
    paintCafeShellStatic();
    g = prev;
    cafeShellKey = key;
  }
  fillScreen('#100f18');
  g.drawImage(cafeShellCache, -1100, -520);
  const roomId = STREET_SHOP_CENTERS[roomIndex]?.id;
  const shut = sandbox && roomId ? 1 - shopOpenFactor(roomId, minute) : 0;
  if (shut > 0.01) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = shut * 0.62;
    rect(-1100, -520, 2200, 1300, '#5a4e70');
    g.restore();
  }
  if (rain) drawCafeWindowRain();
}
const pieceCache = new Map<
  Piece,
  { canvas: HTMLCanvasElement; ox: number; oy: number }
>();
const clerk = { ...player, img: sprite('npcs/old_classmate'), x:-94, y:154, facing:'down' as Facing };
function drawClerk(name:string) {
  clerk.img=walkers[roomIndex].img;
  person(clerk);
  const u=clerk.x+.36*clerk.y, v=.62*clerk.y-52;
  const near=getWorldSnapshot().nearCafeBar;
  rect(u-35,v-16,70,17,'#19161cdc');
  textAt(name+'  E',u,v-4,12,near?'#ffcf73':'#fff0cb');
}
// The lower reading chair owns this seated reader, not a second actor or hit area.
// Draw after the cached chair so the atlas can finish loading on a later frame.
const bookReader: StreetPerson = { ...player, x: 0, y: 0, img: sprite('walkers/student_amber') };
function drawSeatedGuest(actor: StreetPerson) {
  shade(0, 1, 20, 4, 0.45);
  g.save();
  g.beginPath();
  g.rect(-18, -50, 36, 40);
  g.clip();
  g.translate(0, 5);
  person(actor);
  g.restore();
  if (actor.facing === 'right') {
    for (const dx of [0, -6]) {
      rect(dx, -12, 12, 5, '#323247');
      rect(dx + 7, -11, 5, 10, '#323247');
      rect(dx + 7, -3, 8, 4, '#261f2d');
      rect(dx + 9, -2, 5, 1, '#9d6b56');
    }
    return;
  }
  for (const dx of [-8, 2]) {
    rect(dx, -12, 6, 10, '#323247');
    rect(dx, -3, 7, 4, '#261f2d');
    rect(dx, -2, 6, 1, '#9d6b56');
  }
}
function drawReadingSeat(x: number, y: number) {
  g.save();
  g.translate(x + 0.36 * y + 10, 0.62 * y - 2);
  drawSeatedGuest(bookReader);
  pages(g, 0, -15);
  for (const dx of [-14, 11]) rect(dx, -13, 4, 5, '#efb77c');
  g.restore();
}
// Behind the right-hand bread island. Paint before the cached tray so its
// rim occludes the apron, without baking a loading frame into the fixture.
function drawBaker(u: number, v: number) {
  g.save();
  g.translate(u, v);
  person(baker);
  rect(-9, -20, 18, 13, '#fff0d0');
  rect(-8, -19, 16, 2, '#966039');
  rect(1, -16, 6, 5, '#d9aa73');
  rect(-10, -43, 20, 7, '#f7e2ba');
  rect(-7, -46, 14, 5, '#fff7e1');
  rect(-10, -37, 20, 2, '#c69461');
  g.restore();
}
let shopperSeconds = 0;
const shopper: StreetPerson = { ...player };
function drawShopper(lane: NonNullable<(typeof shopLanes)[number]>) {
  const pose = laneOffset(lane, shopperSeconds);
  // Existing clearance expects the district grid, not street floor units.
  const alpha = clearance((pose.x - player.x) / 8, (pose.y - player.y) / 7);
  if (!alpha) return;
  shopper.img = visitorArt[lane.sprite];
  shopper.x = pose.x;
  shopper.y = pose.y;
  shopper.facing = pose.moving ? pose.facing : 'down';
  shopper.moving = pose.moving;
  shopper.stride = pose.distance;
  g.save();
  g.globalAlpha *= alpha;
  person(shopper);
  if (!pose.moving) {
    g.translate(pose.x + 0.36 * pose.y, 0.62 * pose.y);
    if (roomIndex === 4) {
      rect(-8, -20, 12, 13, '#b5493b');
      rect(-7, -17, 10, 5, '#fff0cf');
    } else if (roomIndex === 0) {
      rect(-4, -22, 3, 16, '#447342');
      rect(-2, -19, 5, 3, '#8da14e');
      rect(-7, -23, 9, 6, '#d45673');
      rect(-5, -24, 4, 3, '#ffc7af');
    } else {
      rect(-7, -19, 10, 9, '#b4492c');
      rect(-5, -20, 6, 9, '#f59524');
      rect(-3, -22, 5, 3, '#619341');
    }
    for (const x of [-10, 2]) rect(x, -12, 4, 4, '#ffc98e');
  }
  g.restore();
}
function room() {
  const furniture=rooms[roomIndex].pieces;
  if (PERF_ON) {
    const tc = performance.now();
    cafeShell();
    perfRec('cafeShell', performance.now() - tc);
  } else {
    cafeShell();
  }
  function paintItem([x, y, w, d, h, kind]: Piece) {
    const u = x + 0.36 * y,
      v = 0.62 * y;
    shade(u + w / 2 - d * 0.17, v - 3, w * 0.81, d * 0.36, 0.89);
    if(kind==='shelf'||kind==='island'||kind==='oven'){
      box(x,y,w,d,h,'#573121','#9b6742','#3a241f');
      plane(material.wood,x,y-d,w,d,1,h);
      g.save();
      g.translate(u,v);
      drawStock(g,roomIndex,w,h,kind,x+y,material);
      if(kind==='island' && (roomIndex===0 || roomIndex===5)) {
        g.save();
        g.translate(0,-h);
        if(roomIndex===0) {
          floristBench(g,x,y,w);
          if(y===334 && (x===-265 || x===241)) {
            prop(2,16,-3,43,48);
            prop(2,48,-6,43,54);
          }
        }
        else fruitBench(g,x,y,w);
        g.restore();
      } else if(kind==='island' && roomIndex!==3) {
        for(let k=0;k<w-26;k+=28){
          if(roomIndex===1)books(k+5,-h-5,4);
          else stamp(k%3?material.drinks:material.snacks,k,-h-23,25,22);
        }
      }
      if(roomIndex===0 || roomIndex===5) marketGlow(g,w,h,roomIndex===0);
      g.restore();
      if(kind==='oven')halo(u+w/2,v-30,w*.7,'#ff852357',.52);
    } else if(kind==='reading'){
      prop(4,u+8,v,36,42);
      prop(5,u+55,v,76,72);
    } else if(kind==='fern')prop(2,u+w/2,v,w,h);
    else if(kind==='cart')prop(1,u+w/2-9,v,w,h);
    else if (kind === 'case') {
      // Low book cabinets leave the menu and the top of the window visible.
      const height = h;
      box(x, y, w, d, height, '#4b2820', '#aa683b', '#331f19');
      plane(material.wood, x, y - d, w, d, 1.1, height);
      if (material.cafe.naturalWidth)
        g.drawImage(
          material.cafe,
          x < 0 ? 0 : 1010,
          456,
          x < 0 ? 740 : 604,
          297,
          u,
          v - height,
          w,
          height,
        );
      prop(2, u + w - 15, v - height - 3, 22, 25);
      for (let j = 0; j < 3; j++) cup(u + 16 + j * 12, v - height - 4);
    } else if (kind === 'books') {
      box(x, y, w, d, h, '#75452b', '#aa6941', '#45231c');
      plane(material.wood, x, y - d, w, d, 1, h);
      if (material.cafe.naturalWidth)
        g.drawImage(
          material.cafe,
          160,
          553,
          245,
          109,
          u + 2,
          v - h + 2,
          w - 4,
          h - 4,
        );
      for (let j = 0; j < Math.floor(w / 17); j++)
        books(u - 5 + j * 17, v - h - 4, 2 + ((j + Math.abs(x)) % 4));
    } else if (kind === 'plant') {
      prop(2, u + w / 2 - 6, v, w + 10, h + 8);
    } else if (kind === 'bar') {
      box(x, y, w, d, h, '#794226', '#986343', '#341c14');
      tile(material.wood, u, v - h, w, h, 1);
      plane(material.wood, x - 3, y - d, w + 6, d, 1, h);
      rect(u - 3, v - h, w + 6, 2, '#e7a366');
      counter(u, v - h, w);
    } else if (kind === 'table') {
      // Front tabletop edge is 18px above the feet. The rest of this
      // sprite shows depth, cups and the vase above the tabletop.
      prop(5, u + w / 2 - d * 0.18, v, 49, 51);
    } else if (kind === 'sofa') {
      prop(4, u + w / 2 - d * 0.18, v, w, 37);
    } else {
      prop(4, u + w / 2 - d * 0.18, v, 26, 31);
    }
  }
  function item(f: Piece) {
    const [x, y, w, d, , kind, guest] = f;
    if (roomIndex === 3 && kind === 'island' && x === 152 && y === 307)
      drawBaker(x + 0.36 * y + 44, 0.62 * y - 42);
    drawFixture(f);
    if (guest !== undefined) {
      g.save();
      g.translate(x + 0.36 * y + w / 2 - d * 0.18, 0.62 * y - 2);
      drawSeatedGuest(cafeGuests[guest]);
      if (kind === 'sofa') cup(5, -12);
      g.restore();
    }
    if (f[5] === 'reading' && f[0] === 153) drawReadingSeat(f[0], f[1]);
  }
  function drawFixture(f: Piece) {
    const ready =
      material.cafe.naturalWidth &&
      material.props.naturalWidth &&
      material.wood.naturalWidth;
    if (!ready) {
      paintItem(f);
      return;
    }
    let entry = pieceCache.get(f);
    if (!entry) {
      const [x, y, w, d, h] = f;
      const u = x + 0.36 * y;
      const v = 0.62 * y;
      const padX = Math.max(80, Math.ceil(w * 0.55 + d * 0.5));
      const padTop = Math.max(96, Math.ceil(h + d * 0.75 + 48));
      const padBottom = Math.max(36, Math.ceil(d * 0.45 + 16));
      const cw = Math.ceil(w + padX * 2);
      const ch = Math.ceil(padTop + padBottom);
      const ox = Math.floor(u - padX);
      const oy = Math.floor(v - padTop);
      const spriteCanvas = document.createElement('canvas');
      spriteCanvas.width = cw;
      spriteCanvas.height = ch;
      const prev = g;
      g = spriteCanvas.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, -ox, -oy);
      paintItem(f);
      g = prev;
      entry = { canvas: spriteCanvas, ox, oy };
      pieceCache.set(f, entry);
    }
    g.drawImage(entry.canvas, entry.ox, entry.oy);
  }
  const tfurn = PERF_ON ? performance.now() : 0;
  // Merge the two actors into the existing furniture depth order.
  const lane = shopLanes[roomIndex];
  let i = 0;
  const playerFirst = !lane || player.y < lane.y;
  for (let pass = 0; pass < (lane ? 2 : 1); pass++) {
    const isHero = (pass === 0) === playerFirst;
    const depth = isHero || !lane ? player.y : lane.y;
    while (i < furniture.length && furniture[i][1] < depth) item(furniture[i++]);
    if (isHero) person(player);
    else if (lane) drawShopper(lane);
  }
  while (i < furniture.length) item(furniture[i++]);
  if (sandbox && isShopOpenAt(STREET_SHOP_CENTERS[roomIndex].id, minute)) drawClerk(STREET_SHOP_CENTERS[roomIndex].keeper);
  if (PERF_ON) perfRec('cafeFurn', performance.now() - tfurn);
  const tov = PERF_ON ? performance.now() : 0;
  if (!cafeOverlayCache.width) {
    cafeOverlayCache.width = 1100;
    cafeOverlayCache.height = 820;
    const prev = g;
    g = cafeOverlayCache.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 500, 260);
    for (const x of [-165, 138]) {
      rect(x, -194, 2, 96, '#453629');
      g.fillStyle = '#87432a';
      g.beginPath();
      g.arc(x, -85, 14, Math.PI, 2 * Math.PI);
      g.fill();
      rect(x - 12, -86, 24, 3, '#ffd166');
      rect(x - 6, -84, 12, 4, '#ffffc3');
      halo(x, -79, 38, '#ffae437f');
      const glow = g.createRadialGradient(x, -85, 1, x, -85, 84);
      glow.addColorStop(0, '#fff7ae85');
      glow.addColorStop(1, '#ffbf3800');
      g.fillStyle = glow;
      g.fillRect(x - 155, -240, 310, 310);
    }
    ground(-48, 536, 96, 24, '#ca8852');
    ground(-44, 539, 88, 17, '#723a30');
    for (let i = 0; i < 3; i++) {
      const x = 22 + i * 58;
      halo(x, -145, 34, '#fc86304f');
    }
    prop(2, -179, 370, 51, 63);
    prop(2, 550, 364, 53, 66);
    prop(2, 436, 359, 39, 43);
    halo(155, 342, 69, '#ffc8727c', 0.32);
    halo(315, -164, 172, '#ffb85248');
    g = prev;
  }
  g.drawImage(cafeOverlayCache, -500, -260);
  if(sandbox){
    rect(161,316,67,15,'#251812da');
    textAt('出口 ↓',194,328,12);
  }
  if (PERF_ON) perfRec('cafeOverlay', performance.now() - tov);
}
function enterDemo(e: KeyboardEvent) {
  if (inputLocked || e.repeat || e.key.toLowerCase() !== 'e') return;
  if (inside && homeInside) {
    const snap = getWorldSnapshot();
    if (snap.canExitCafe) {
      leaveHomeRoom();
      return;
    }
    if (snap.homeStation) {
      for (const listener of interactListeners) listener(snap);
    }
    return;
  }
  if (zone === 'street' && !inside && sandbox) {
    const portal = isAtAlleyPortal(player.x, player.y);
    if (portal !== null) {
      enterResidentialZone(portal);
      return;
    }
  }
  if (zone === 'residential' && !inside) {
    const snap = getWorldSnapshot();
    if (snap.canExitResidential) {
      leaveResidentialZone();
      return;
    }
    if (snap.nearHomeDoor || snap.nearLandlordBoard || snap.nearKiosk || snap.nearNeighborId) {
      for (const listener of interactListeners) listener(snap);
    }
    return;
  }
  if (toggleInsideCafeDoor()) return;
  const snap = getWorldSnapshot();
  if (snap.nearestShopId !== null || snap.speakerShop) {
    for (const listener of interactListeners) listener(snap);
  }
}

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
  const a = centers[i % centers.length],
    b = centers[(i + 2) % centers.length];
  const path = walkingRoute(a,b,i);
  const index = [1, 2, 2, 5, 6, 3, 1, 8][i];
  return {
    stride: i * 4,
    moving: false,
    pause: i === 6 ? 2 : 0,
    x: path[index][0],
    y: path[index][1],
    dir: 1,
    img: sprite('walkers/' + name),
    facing: 'down' as Facing,
    index,
    path,
    wait: i === 5 ? 2 : 0,
    umbrella: createStaggeredUmbrella(false),
    name: ['小叶', '陈先生', '阿芳', '林伯', '周姐', '小许', '沈姨', '阿杰'][i],
  };
});
// Reuse the original seat assignments and sprite images, never outdoor motion.
// Sandbox reassigns the street walkers to named shopkeepers at startup.
const visitorArt = walkers.map(w => w.img);
const cafeGuests: StreetPerson[] = walkers.map(({ img }) => ({
  ...player, img, x: 0, y: 0, facing: 'right',
}));
cafeGuests[1].facing = 'down'; // sofa
const baker: StreetPerson = { ...player, img: walkers[7].img, x: 0, y: 0 };
const chatUmbrellas: [StaggeredUmbrellaState, StaggeredUmbrellaState] = [
  createStaggeredUmbrella(false),
  createStaggeredUmbrella(false),
];
const cars = [-1,1].flatMap(dir => [-1,0,1].map(slot=>{
  const x=(dir>0?-288:355)+slot*2*loopHalf/3;
  return {x,y:dir>0?408:326,dir, speed:168, cruise:168, braking:false,
    distance: Math.abs(x), width:(dir>0?SEDAN:VAN).length,
    paint:dir>0?Math.abs(slot):slot<0?3:2}
}));
// Feedback is deliberately local to this scene. It never changes save state.
const KNOCK_DURATION = 0.18;
let contactUntil = 0,
  contactCooldownUntil = 0,
  touching = false,
  horns = 0,
  knockVx = 0,
  knockVy = 0,
  knockLeft = 0;
function warnTraffic(){
  if(!menuViewMode&&!inputLocked&&pixelAudio.play('horn'))horns++;
}
function contactFeedback(){
  if(doorNotice && zone !== 'residential'){
    if(last>=doorNotice.until) doorNotice=null;
    else if(!inside && !menuViewMode){
      const remain=(doorNotice.until-last)/1400;
      g.save();
      g.globalAlpha=Math.min(1,remain*3);
      rect(doorNotice.x-64,30,128,24,'#231812e6');
      textAt(doorNotice.text,doorNotice.x,47,13,'#ffd591');
      g.restore();
    }
  }
  if(inside || menuViewMode || last>=contactUntil)return;
  const u=player.x+.36*player.y, v=.62*player.y;
  const t=(contactUntil-last)/950;
  g.save();
  g.globalAlpha=Math.min(1,t*4);
  g.strokeStyle='#ffb462';
  g.lineWidth=2;
  g.beginPath();g.ellipse(u,v,28-12*t,10-3*t,0,0,Math.PI*2);g.stroke();
  rect(u-37,v-79,74,17,'#3c1614ef');
  textAt('！小心来车',u,v-66,12,'#ffd591');
  g.restore();
}
// Kerbside tracks stay inside the white lines and clear of parked cars.
// Equal speeds and spacing prevent passing in a shared track; stops propagate.
const riders = Array.from({ length: 6 }, (_, i) => {
  const motor = i % 2 === 0;
  const k = Math.floor(i / 2);
  const start = (motor ? -555 : -75) + k * ((loopHalf * 2) / 3);
  return {
    motor,
    x: start > loopHalf ? start - loopHalf * 2 : start,
    y: motor ? 468 : 248,
    dir: motor ? 1 : -1,
    speed: motor ? 123 : 86,
    cruise: motor ? 123 : 86, width:motor?58:56, braking:false,
    distance: i * 8,
    img: walkers[(motor ? [7, 1, 4] : [5, 0, 6])[k]].img,
  };
});
function traffic(dt: number, trafficBoxes: ColBox[]) {
  const isOutdoorBlocked = (x: number, y: number) => {
    const point = { x, y };
    return (
      trafficBoxes.some((b) => contains(b, point)) ||
      geometry.walkerSolids.some((b) => contains(b, point))
    );
  };
  const visibleWalkers = activePedestrianCount(minute, walkers.length);
  for (const [i,p] of walkers.entries()) {
    if (i >= visibleWalkers) { p.moving = false; continue; }
    if(sandbox && i<centers.length){
      const id=STREET_SHOP_CENTERS[i].actor;
      const schedule=NPC_SCHEDULE_MAP[id][sky().phase];
      const west=['night_market','bar','training_center'].includes(schedule.business??schedule.living??'');
      const b=centers[(i+(west?3:2))%centers.length];
      if(p.index===0||p.index===1){
        p.path[2][0]=p.path[3][0]=p.path[4][0]=b;
      }
    }
    p.umbrella = stepStaggeredUmbrella(
      p.umbrella,
      rain,
      dt,
      rain ? pickOpenDelay : pickCloseDelay,
    );
    p.moving = false;
    if (p.umbrella.progress > 0 && p.umbrella.progress < 1) continue;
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
    const fromX = p.x,
      fromY = p.y;
    const step = dt * 66;
    const ratio = d > step ? step / d : 1;
    const target = { x: p.x + dx * ratio, y: p.y + dy * ratio };
    if (trafficBoxes.some((b) => contains(b, target))) continue;
    if (d <= step) {
      if (isOutdoorBlocked(x, y)) continue;
      p.x = x;
      p.y = y;
      p.index = next;
      if (y <= 10) p.wait = 3;
      if (next === 2 || next === 7 || next === 10) p.pause = 1.5 + noise(x) * 2;
    } else {
      const { x: nx, y: ny } = target;
      const vx = nx - p.x;
      const vy = ny - p.y;
      if (!isOutdoorBlocked(nx, ny)) {
        p.x = nx;
        p.y = ny;
      } else {
        // Steer cleanly around solid street props without ever clipping inside them
        // or stepping outside the zebra crossing while in the road band.
        const px = -vy;
        const py = vx;
        const candidates: [number, number][] = [
          [nx, p.y],
          [p.x, ny],
          [p.x + px, p.y + py],
          [p.x - px, p.y - py],
        ];
        for (const [cx, cy] of candidates) {
          if (
            cy > crossing.north &&
            cy < crossing.south &&
            (cx < crossing.west + 12 || cx > crossing.east - 12)
          ) {
            continue;
          }
          if (!isOutdoorBlocked(cx, cy)) {
            p.x = cx;
            p.y = cy;
            break;
          }
        }
      }
    }
    if (p.y > crossing.north && p.y < crossing.south) {
      p.x = keepInCrosswalk(p).x;
    }
    // Sample after obstacle steering so a blocked walker cannot walk in place.
    const delta = projectStep({ x: p.x - fromX, y: p.y - fromY });
    const distance = Math.hypot(delta.x, delta.y);
    if (distance > 0) {
      p.moving = true;
      p.stride += distance;
      p.facing = Math.abs(delta.x) >= Math.abs(delta.y)
        ? delta.x < 0 ? 'left' : 'right'
        : delta.y < 0 ? 'up' : 'down';
      p.dir = p.facing === 'left' ? -1 : 1;
    }
  }
  const people = [player, ...walkers.filter((p) => p.wait <= 0)];
  for (const bike of riders) advanceDriver(bike, bikeBox(bike), dt, people, riders);
  for (const car of cars) {
    const body = carBox(car, car.dir < 0, carScale());
    const res = advanceDriver(car, body, dt, people, cars);
    if (res.shouldHonk && Math.hypot(car.x - player.x, car.y - player.y) < 380) warnTraffic();
  }
}
// Mirror the moving silhouette at its contact line. Ripples displace
// narrow rows, and the short falloff keeps the road markings legible.
const waterImage = document.createElement('canvas');
waterImage.width = 190;
waterImage.height = 88;
const waterCtx = waterImage.getContext('2d')!;
function reflectActor(
  out: CanvasRenderingContext2D,
  x: number,
  y: number,
  half: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const m = out.getTransform();
  const px = m.e + x * m.a,
    py = m.f + y * m.d;
  if (
    px < -half * m.a ||
    px > out.canvas.width + half * m.a ||
    py < -50 * m.d ||
    py > out.canvas.height
  )
    return;
  waterCtx.clearRect(0, 0, 190, 88);
  waterCtx.save();
  waterCtx.translate(95, 86);
  paintSilhouette(waterCtx, () => draw(waterCtx));
  waterCtx.restore();
  const depth = 66;
  out.save();
  out.imageSmoothingEnabled = true;
  out.translate(x, y + 0.6);
  out.scale(1, -0.65);
  for (let row = 0; row < depth; row += 3) {
    const ripple = Math.sin(row * 1.7 + y * 0.25 + last * 0.006);
    const jitter = (0.42 + row * 0.022) * ripple;
    out.globalAlpha = (1 - row / depth) ** 1.1 * (0.52 + 0.12 * ripple);
    out.drawImage(
      waterImage,
      95 - half,
      84 - row,
      half * 2,
      3,
      -half + jitter,
      -row - 3,
      half * 2,
      3.05,
    );
  }
  out.restore();
}
function movingReflections() {
  const shownReflections = activePedestrianCount(minute, walkers.length);
  for (const [idx, p] of [player, ...walkers].entries()) {
    if (menuViewMode && idx === 0) continue;
    if (idx > 0 && idx - 1 >= shownReflections) continue;
    if ('wait' in p && Number(p.wait) > 0) continue;
    reflectActor(g, p.x + 0.36 * p.y, p.y * 0.62, 22, () =>
      person({ ...p, x: 0, y: 0 }, idx - 1),
    );
  }
  for (const { x, y, dir,paint,distance } of cars) {
    reflectActor(g, x + 0.36 * y, 0.62 * y, 85, (ctx) => {
      streetCar(ctx, dir < 0, dir, paint, distance);
      if (sky().lightAlpha > 0.45) drawVehicleLights(0, 0, dir < 0, dir);
    });
  }
  for (const bike of riders) {
    reflectActor(g, bike.x + 0.36 * bike.y, 0.62 * bike.y, 36, (ctx) => {
      ctx.scale(bike.dir, 1);
      drawRider(ctx, bike.motor, bike.img, bike.distance, material.parked);
    });
  }
}
function nearbyNames() {
  if (menuViewMode) return;
  const heroX = player.x + 0.36 * player.y;
  const shownNames = activePedestrianCount(minute, walkers.length);
  const candidates: Array<{ name: string; x: number; y: number }> = [];
  for (const [wi, p] of walkers.entries()) {
    if (wi >= shownNames || p.wait > 0 || Math.hypot(player.x - p.x, player.y - p.y) >= 68)
      continue;
    const h = Math.max(p.umbrella.progress, umbrellaProgress) > 0 ? 77 : 63;
    candidates.push({
      name: p.name,
      x: p.x + 0.36 * p.y,
      y: Math.min(0.62 * p.y - h, 0.62 * player.y - h),
    });
  }
  for (const label of layoutNearbyLabels(candidates, heroX)) {
    rect(label.x - label.width / 2, label.y, label.width, label.height, '#231812bb');
    textAt(label.name, label.x, label.y + 14, 12);
  }
}
function drawTraffic(lightMask?: CanvasRenderingContext2D) {
  type Layer = {
    y: number;
    paint: () => void;
    surface?: LampSurface;
    occlude?: { sx: number; sy: number };
  };
  const viewAxis = camera.x + 0.36 * camera.y;
  const viewHalfW = c.width / (2 * streetScale()) + 220;
  const layers: Layer[] = [];
  for (const propLayer of geometry.streetProps) {
    const oc = propLayer.occlude;
    if (oc && Math.abs(oc.sx - viewAxis) > viewHalfW) continue;
    layers.push(propLayer);
  }
  layers.push({ y: 375 / 0.62, paint: () => chat() });
  const addWalker = (p: StreetPerson, idx: number) =>
    layers.push({
      y: p.y,
      paint: () => person(p, idx),
      surface: 'walker',
      occlude: { sx: p.x + 0.36 * p.y, sy: 0.62 * p.y },
    });
  const shownWalkers = activePedestrianCount(minute, walkers.length);
  for (const [idx, p] of walkers.entries()) {
    if (idx < shownWalkers && p.wait <= 0) addWalker(p, idx);
  }
  if (!menuViewMode) addWalker(player, -1);
  for (const car of cars) {
    const { x, y, dir } = car;
    layers.push({
      y,
      paint: () => {
        g.save();
        g.translate(x + 0.36 * y, 0.62 * y);
        const carSky = sky();
        const soft = streetLightAt(x+.36*y, y*.62);
        shade(-4, -6, 85, 18, 1);
        if (carSky.sunStrength > 0.03) {
          g.save();
          g.transform(1, 0, carSky.shadowSide < 0 ? -1.9 : 1.9, 1, 0, 0);
          shade(0, 4, 75, 15, (rain ? .42 : .72) * carSky.sunStrength);
          g.restore();
        }
        if (carSky.lightAlpha > 0.03) shade(0, 1, 77, 10, .54 * carSky.lightAlpha * (1 - soft));
        streetCar(g, dir < 0, dir, car.paint, car.distance);
        if (car.braking && !paintingLightMask) drawBrakeLights(0, 0, dir < 0, dir);
        g.restore();
      },
    });
  }
  for (const bike of riders) {
    layers.push({
      y: bike.y,
      paint: () => {
        g.save();
        g.translate(bike.x + 0.36 * bike.y, 0.62 * bike.y);
        g.scale(bike.dir, 1);
        shade(-1, 0, 35, 6, 0.82);
        drawRider(g, bike.motor, bike.img, bike.distance, material.parked);
        if (bike.braking && bike.motor && !paintingLightMask) halo(-23, -11, 7, '#ff4022e7');
        g.restore();
      },
    });
  }
  layers.sort((a, b) => a.y - b.y);
  // Paint the warm contribution in the same depth order as the scene. A
  // passing car or nearer pedestrian must also obscure the lit sprite.
  let hasLight = false;
  for (const layer of layers) {
    layer.paint();
    if (!lightMask) continue;
    const target = layer.occlude;
    if (
      target &&
      layer.surface &&
      Math.abs(target.sx - camera.x - 0.36 * camera.y) <
        c.width / (2 * streetScale()) + 40
    ) {
      const pole = poles.find(
        (x) => lampFalloff(target.sx - x, target.sy - poleY, rain) > 0,
      );
      if (pole !== undefined) {
        paintSurface(lightMask, target, layer.surface, pole, rain, (ctx) =>
          paintSilhouette(ctx, layer.paint),
        );
        hasLight = true;
        continue;
      }
    }
    // Beyond the far lane, even the tallest vehicle clears the lit pavement.
    if (hasLight && layer.y < 420) {
      lightMask.save();
      lightMask.globalCompositeOperation = 'destination-out';
      paintSilhouette(lightMask, layer.paint);
      lightMask.restore();
    }
  }
}
function castEaves() {
  const s = sky();
  if (s.sunStrength <= 0.02) return;
  for (const [i,x] of centers.entries()) {
    const reach = s.shadowReach;
    const edge = g.createLinearGradient(x,0,x,reach);
    edge.addColorStop(0, '#170f21a0');
    edge.addColorStop(.9, '#160e2142');
    edge.addColorStop(1, '#160e2100');
    g.save();
    g.transform(1,0,s.shadowSide < 0 ? -1.95 : 1.95,1,x,0);
    g.fillStyle = edge;
    g.globalAlpha = (rain ? .45 : .78) * (0.35 + 0.65 * s.sunStrength);
    g.fillRect(-widths[i]/2,0,widths[i],reach);
    g.restore();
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
  // Ground-level trees, stalls, benches and potted plants are y-sorted in geometry.streetProps.
}
const blurLayer = document.createElement('canvas');
const blur = blurLayer.getContext('2d')!;
const vignetteCache = document.createElement('canvas');
let vignetteKey = '';
function focus() {
  const w = c.width,
    h = c.height;
  // Blur only the distant roofline and nearest foreground at 0.5x resolution
  // to cut D3D11 blur/readback cost by 4x while keeping the same soft DoF look.
  const band = Math.ceil(h * (inside ? 0.11 : 0.075));
  const bw = Math.max(1, Math.ceil(w * 0.5));
  const bh = Math.max(1, Math.ceil(band * 0.5));
  if (blurLayer.width !== bw || blurLayer.height !== bh) {
    blurLayer.width = bw;
    blurLayer.height = bh;
  }
  for (const y of [0, h - band]) {
    blur.clearRect(0, 0, bw, bh);
    blur.save();
    blur.filter = 'blur(1px)';
    blur.drawImage(c, 0, y, w, band, 0, 0, bw, bh);
    blur.restore();
    const mask = blur.createLinearGradient(0, y ? bh : 0, 0, y ? 0 : bh);
    mask.addColorStop(0, 'black');
    mask.addColorStop(1, 'transparent');
    blur.save();
    blur.globalCompositeOperation = 'destination-in';
    blur.fillStyle = mask;
    blur.fillRect(0, 0, bw, bh);
    blur.restore();
    g.drawImage(blurLayer, 0, 0, bw, bh, 0, y, w, band);
  }
  const focusSky = sky();
  const vKey = `${w}|${h}|${Math.round(focusSky.night * 24)}`;
  if (vignetteKey !== vKey) {
    vignetteCache.width = w;
    vignetteCache.height = h;
    const vctx = vignetteCache.getContext('2d')!;
    const edge = vctx.createRadialGradient(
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
    vctx.fillStyle = edge;
    vctx.fillRect(0, 0, w, h);
    const tint = vctx.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, mixColor('#ffdfa5', '#422e71', focusSky.night) + '10');
    tint.addColorStop(0.5, '#ffbf5302');
    tint.addColorStop(1, '#2312213f');
    vctx.fillStyle = tint;
    vctx.fillRect(0, 0, w, h);
    vignetteKey = vKey;
  }
  g.drawImage(vignetteCache, 0, 0);
}
// Cache world-space scenery separately from people, traffic and camera effects.
const block = document.createElement('canvas');
// Quantise only the static texture, keeping grain fixed to world positions.
function pixelGrain() {
  const chunk = g.getImageData(700, 350, 2600, 1010);
  const data = chunk.data;
  let seed = 5721;
  for (let y = 0; y < chunk.height; y += 2)
    for (let x = 0; x < chunk.width; x += 2) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 28) - 7;
      const start = 4 * (y * chunk.width + x);
      for (let channel = 0; channel < 3; channel++) {
        const p = start + channel,
          q = p + chunk.width * 4;
        const average = (data[p] + data[q] + data[p + 4] + data[q + 4]) * 0.25;
        const tone = average * 0.36 + grain * 0.85;
        data[p] = Math.round((data[p] * 0.64 + tone) / 9) * 9;
        data[p + 4] = Math.round((data[p + 4] * 0.64 + tone) / 9) * 9;
        data[q] = Math.round((data[q] * 0.64 + tone) / 9) * 9;
        data[q + 4] = Math.round((data[q + 4] * 0.64 + tone) / 9) * 9;
      }
    }
  g.putImageData(chunk, 700, 350);
}
function paintBlock() {
  if (!block.width || block.height !== 1900) {
    block.width = 4000;
    block.height = 1900;
    const screen = g;
    g = block.getContext('2d')!;
    g.translate(2000, 850);
    street();
    pixelGrain();
    bakeLights();
    roomView.height = 0;
    g = screen;
  }
  rect(-4000, -2000, 8000, 4000, '#858e63');
  const halfW = c.width / (2 * streetScale()) + 24;
  const halfH = c.height / (2 * streetScale()) + 24;
  const cx = camera.x + 0.36 * camera.y;
  const cy = (c.height/2-g.getTransform().f)/streetScale();
  const x0 = Math.max(-2000, Math.floor(cx - halfW));
  const y0 = Math.max(-850, Math.floor(cy - halfH));
  const x1 = Math.min(2000, Math.ceil(cx + halfW));
  const y1 = Math.min(1050, Math.ceil(cy + halfH));
  const cw = x1 - x0;
  const ch = y1 - y0;
  if (cw > 0 && ch > 0) {
    g.save();
    g.imageSmoothingEnabled = false;
    g.drawImage(block, x0 + 2000, y0 + 850, cw, ch, x0, y0, cw, ch);
    g.restore();
  }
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
  shade(-2, 0, 34, 5, 0.74);
  drawBike(g, motor, material.parked, 0, true);
  g.restore();
}
function stall(x: number, y: number) {
  shade(x - 4, y, 43, 8, 0.83);
  prop(1, x, y, 65, 59);
  if (y === 48 || x === 327) {
    const cloth = x > 0 ? '#1f625b' : '#343c57';
    rect(x - 30, y - 56, 60, 12, cloth);
    rect(x - 30, y - 55, 60, 1, '#ecd0a0');
    textAt(x > 0 ? '时令鲜果' : '东桥果行', x, y - 45, 10);
  }
}
function fixtures() {
  // Overhead power cables and elevated shop vertical signs live on the static
  // layer; ground-anchored poles, lamps, bins, hydrants and bikes live in geometry.streetProps.
  for (const [i, x] of centers.entries()) {
    if (i % 2 === 0) {
      const a = x - 127;
      for (let j = 0; j < 3; j++) {
        g.strokeStyle = '#292637cb';
        g.lineWidth = j === 1 ? 2 : 1.3;
        g.beginPath();
        g.moveTo(a, -196 + j * 9);
        g.quadraticCurveTo(a + 350, -84 + j * 15, a + 720, -196 + j * 9);
        g.stroke();
      }
    }
    rect(x + 113, -111, 49, 5, '#372a28');
    rect(x + 113, -48, 49, 4, '#372a28');
    rect(x + 117, -110, 3, 67, '#42322a');
    rect(x + 123, -110, 2, 67, '#8e6750');
    rect(x + 145, -108, 24, 67, '#54322c');
    rect(x + 147, -106, 20, 63, '#ffd996');
    [...signLabels[i]].forEach((t, j) =>
      textAt(t, x + 157, -82 + j * 23, 16, '#923627'),
    );
  }
}
let period = 1,
  rain = false;
function demoWeather(e: KeyboardEvent) {
  if (inputLocked || e.repeat || (hudDelegated && !PERF_ON)) return;
  if(sandbox){
    if(!e.shiftKey)return;
    if(/^Digit[1-4]$/.test(e.code)){
      e.preventDefault();
      period=Number(e.code.slice(-1))-1;
      minute=clockMinutesFromPeriod(period);
      emitStateChange(true);
    }
  }else if (/^[1-4]$/.test(e.key)) {
    period = Number(e.key) - 1;
    minute = clockMinutesFromPeriod(period);
    emitStateChange(true);
  }
  if (e.key.toLowerCase() === 'r') {
    rain = !rain;
    emitStateChange(true);
  }
}
function halo(x: number, y: number, r: number, color: string, ratio = 1) {
  g.save();
  g.translate(x, y);
  g.scale(1, ratio);
  const base = color.slice(0, 7);
  const alpha = color.length === 9 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
  const at = (factor: number) =>
    base +
    Math.round(Math.max(0, Math.min(1, alpha * factor)) * 255)
      .toString(16)
      .padStart(2, '0');
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, at(1));
  glow.addColorStop(0.28, at(0.5));
  glow.addColorStop(0.62, at(0.14));
  glow.addColorStop(1, base + '00');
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
function contactShadows() {
  for (const [i, x] of centers.entries()) {
    shade(x, 4, 175, 16, 0.58);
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
  // Fixed street anchors. Fade near obstructions instead of dragging the
  // terrace along with the camera when crossing the road.
  const fade = Math.max(0, Math.min(1, (camera.y - 160) / 155));
  if (fade >= 1) return;
  g.save();
  g.globalAlpha *= 1 - fade * fade * (3 - 2 * fade);
  g.translate(0, 196);
  const viewAxis = camera.x + 0.36 * camera.y;
  const viewHalfW = c.width / (2 * streetScale()) + 920;
  for (let i = -2; i <= 2; i++) {
    const x = i * 1210;
    if (Math.abs(x - viewAxis) > viewHalfW) continue;
    stamp(material.terrace, x - 823, 55, 631, 331);
    prop(0, x + 355, 365, 310, 286);
    prop(2, x - 222, 275, 184, 172);
    prop(0, x - 592, 325, 245, 275);
    prop(2, x + 258, 295, 148, 150);
    for (let j = 0; j < 10; j++)
      stamp(material.foliage, x - 670 + j * 130, 108 + noise(j) * 32, 200, 118);
  }
  g.restore();
}
const emission = document.createElement('canvas');
const emissionBlur = document.createElement('canvas');
function bakeLights() {
  // Sample each facade once. Threshold warm light and feather the mask
  // so the windows and hand-painted shop signs retain their own silhouettes.
  const atlasWidth = centers.length * 360;
  emission.width = atlasWidth;
  emission.height = 332;
  const ctx = emission.getContext('2d')!;
  ctx.drawImage(block, 1100, 518, atlasWidth, 332, 0, 0, atlasWidth, 332);
  const pixels = ctx.getImageData(0, 0, atlasWidth, 332);
  const rgba = pixels.data;
  for (let k = 0; k < rgba.length; k += 4) {
    const x = (k / 4) % atlasWidth,
      y = 332 - Math.floor(k / 4 / atlasWidth);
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

  // Cache only light sources. Their mirrored sampling never includes people or props.
  emissionBlur.width = atlasWidth;
  emissionBlur.height = 332;
  const bctx = emissionBlur.getContext('2d')!;
  bctx.filter = 'blur(2.4px)';
  bctx.drawImage(emission, 0, 0);
  for (const [i, x] of centers.entries()) {
    for (const [dx, y, h] of [
      [157, 226, 63],
      [-110, 259, 42],
    ]) {
      bctx.fillStyle = neon[i];
      bctx.fillRect(x + 900 + dx - 11, y, 22, h);
      bctx.fillStyle = '#fff6cf';
      for (let j = 0; j < 4; j++)
        bctx.fillRect(x + 900 + dx - 6, y + 6 + j * h * 0.23, 12, 4);
    }
  }
  wetSurface.width = 0;
  cafeShellKey = '';
  cachedShadows = null;
  groundLightWorldDry.width = 0;
  groundLightWorldRain.width = 0;
  nightFacadeKey = '';
  resetLampCache();
}
const surfaceLightLayer = document.createElement('canvas');
const surfaceLightCtx = surfaceLightLayer.getContext('2d')!;
const actorLayer = document.createElement('canvas');
const actorCtx = actorLayer.getContext('2d')!;
const tintLayer = document.createElement('canvas');
const tintCtx = tintLayer.getContext('2d')!;
function ensureScreenLayers() {
  for (const canvas of [surfaceLightLayer, actorLayer, tintLayer]) {
    if (canvas.width !== c.width || canvas.height !== c.height) {
      canvas.width = c.width;
      canvas.height = c.height;
    }
  }
}
function organicLobe(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
  seed: number,
  shear = 0.24,
) {
  // Irregular feathered light patch with perturbed organic boundary (no smooth
  // oval sticker look) and steep distance falloff anchored right at the source.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.transform(1, 0, shear, 1, 0, 0);
  ctx.beginPath();
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wob =
      1 +
      0.16 * Math.sin(2 * a + seed) +
      0.11 * Math.cos(3 * a - seed * 1.4) +
      0.07 * Math.sin(5 * a + seed * 2.3) +
      0.04 * Math.cos(7 * a + seed * 0.9);
    const px = Math.cos(a) * rx * wob;
    const py = Math.sin(a) * ry * wob;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.scale(rx, ry);
  const base = color.slice(0, 7);
  const at = (factor: number) =>
    base +
    Math.round(Math.max(0, Math.min(1, alpha * factor)) * 255)
      .toString(16)
      .padStart(2, '0');
  const grad = ctx.createRadialGradient(0, -0.35, 0.02, 0, 0, 1.12);
  grad.addColorStop(0, at(1));
  grad.addColorStop(0.24, at(0.62));
  grad.addColorStop(0.52, at(0.24));
  grad.addColorStop(0.8, at(0.06));
  grad.addColorStop(1, base + '00');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}
function multiplyHex(hexA: string, hexB: string) {
  const a = [
    parseInt(hexA.slice(1, 3), 16),
    parseInt(hexA.slice(3, 5), 16),
    parseInt(hexA.slice(5, 7), 16),
  ];
  const b = [
    parseInt(hexB.slice(1, 3), 16),
    parseInt(hexB.slice(3, 5), 16),
    parseInt(hexB.slice(5, 7), 16),
  ];
  const ch = (i: number) =>
    Math.round((a[i] * b[i]) / 255)
      .toString(16)
      .padStart(2, '0');
  return '#' + ch(0) + ch(1) + ch(2);
}
// World-locked wetness. Read stone relief once per street bake, so seams
// stay dark and raised edges catch the sky without shimmering as we walk.
const wetSurface = document.createElement('canvas');
function bakeWetSurface() {
  const w = (wetSurface.width = 3100),
    h = (wetSurface.height = 450);
  const ctx = wetSurface.getContext('2d')!;
  ctx.drawImage(block, 800, 850, w, h, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h),
    data = pixels.data;
  for (let y = 0; y < h; y++) {
    const road = y > 135 && y < 311;
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const relief = data[k + 1],
        edge = (data[k + 1 + 4 * w] ?? relief) - relief;
      const patch =
        Math.sin(x * 0.045 + y * 0.091) +
        0.65 * Math.sin(x * 0.082 - y * 0.19) +
        0.36 * Math.cos(x * 0.22 + y * 0.51);
      const gloss = Math.max(0, patch + 0.24 + edge * 0.022);
      const glint = Math.min(
        1,
        gloss * (road ? 0.28 : 0.4) + Math.max(0, -edge - 10) * 0.009,
      );
      data[k] = 5 + glint * 108;
      data[k + 1] = 12 + glint * 154;
      data[k + 2] = 29 + glint * 189;
      data[k + 3] = Math.max(
        25,
        Math.min(
          178,
          (road ? 69 : 95) - patch * 42 + glint * 56 + (90 - relief) * 0.28,
        ),
      );
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
function drawWetGroundSheen(alphaScale: number) {
  if (!wetSurface.width) bakeWetSurface();
  g.save();
  g.globalAlpha = alphaScale;
  g.drawImage(wetSurface, -1200, 0);
  g.restore();
}
function drawRainRipples() {
  g.save();
  g.globalCompositeOperation = 'screen';
  const center = camera.x + 0.36 * camera.y;
  for (let i = 0; i < 290; i++) {
    const x = -1150 + noise(i * 4 + 31) * 3010;
    if (Math.abs(center - x) > c.width / (2 * streetScale()) + 12) continue;
    const y = 6 + noise(i * 11 + 12) * 413;
    const t = (last * (0.00135 + noise(i) * 0.00054) + noise(i + 7)) % 1;
    const r = (1.3 + 8 * t) * (0.62 + noise(i + 15) * 0.66);
    const warm =
      period !== 1 && y < 67 && centers.some((cx) => Math.abs(x - cx) < 80);
    g.strokeStyle = warm ? '#ffe3ac' : '#bfe5ff';
    g.lineWidth = 0.72;
    g.globalAlpha = (1 - t) * 0.87;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.33, 0, 0, Math.PI * 2);
    if (t > 0.32) {
      g.moveTo(x + r * 0.62, y);
      g.ellipse(x, y, r * 0.62, r * 0.19, 0, 0, 2.65);
    }
    g.stroke();
    if (t < 0.26) {
      rect(x - 1, y - 1, 2, 1, '#eafaff');
      for (const side of [-1, 1])
        rect(x + side * t * 10, y - 15 * t, 1, 1.4, '#d2ecff');
    }
  }
  g.restore();
}
function rainCurtain(near: boolean) {
  g.save();
  g.resetTransform();
  g.globalCompositeOperation = 'screen';
  const count = near ? 315 : 690;
  const w = c.width + 80,
    h = c.height + 70;
  g.strokeStyle = '#cbe8ff';
  g.lineWidth = near ? 1.35 : 0.9;
  const buckets: number[][][] = [[], [], []];
  for (let i = 0; i < count; i++) {
    const seed = i + (near ? 3001 : 9001);
    const speed = (near ? 0.91 : 0.49) * (0.72 + 0.52 * noise(seed + 1));
    const y = ((noise(seed + 19) * h + last * speed) % h) - 40;
    const x =
      ((noise(seed) * w + w * 2 - y * 0.24 - camera.x * (near ? 0.8 : 0.38)) %
        w) -
      24;
    const length = (near ? 27 : 13) * (0.54 + noise(seed + 29));
    const bucket = Math.min(2, Math.floor(noise(seed + 67) * 3));
    buckets[bucket].push([x, y, x - length * 0.24, y + length]);
  }
  const alphas = near ? [0.24, 0.35, 0.47] : [0.11, 0.17, 0.23];
  for (let b = 0; b < 3; b++) {
    const lines = buckets[b];
    if (!lines.length) continue;
    g.globalAlpha = alphas[b];
    g.beginPath();
    for (const [x0, y0, x1, y1] of lines) {
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
    }
    g.stroke();
  }
  g.restore();
}
function drawAlleyNightFill() {
  for (const [i, x] of alleys.entries()) {
    const start = centers[i] + widths[i] / 2;
    const end = centers[i + 1] - widths[i + 1] / 2;
    const depth = [284, 277, 250, 287, 269][i];
    const w = end - start - 13;
    const lampY = [-142, -113, -127, -92, -134][i];
    g.save();
    g.beginPath();
    g.rect(start - 2, -depth, w + 16, depth + 24);
    g.clip();
    // 1. Subtle cool moonlight depth gradient at upper alley mouth
    const skyFill = g.createLinearGradient(0, -depth, 0, 12);
    skyFill.addColorStop(0, '#6a85b824');
    skyFill.addColorStop(0.55, '#465a8414');
    skyFill.addColorStop(1, '#1a182600');
    g.fillStyle = skyFill;
    g.fillRect(start, -depth, w + 12, depth + 16);
    // 2. Warm downward wash from the alley wall sconce onto recessed walls
    const wallWash = g.createRadialGradient(
      x - 11,
      lampY + 8,
      2,
      x - 8,
      lampY + 46,
      74,
    );
    wallWash.addColorStop(0, '#ffd38a5e');
    wallWash.addColorStop(0.38, '#ff9e3d30');
    wallWash.addColorStop(0.75, '#d9722412');
    wallWash.addColorStop(1, '#d9722400');
    g.fillStyle = wallWash;
    g.fillRect(start - 4, lampY - 24, w + 20, 145);
    // 3. Recessed mid-alley doorway/stairwell warm bounce light
    const deepGlow = g.createRadialGradient(
      start + w * 0.62,
      -58,
      2,
      start + w * 0.6,
      -46,
      42,
    );
    deepGlow.addColorStop(0, '#ffb96042');
    deepGlow.addColorStop(0.55, '#e5822e1c');
    deepGlow.addColorStop(1, '#e5822e00');
    g.fillStyle = deepGlow;
    g.fillRect(start, -105, w + 14, 96);
    // 4. Warm step-light rim catching the stone stairs at the alley entrance
    const stairGlow = g.createRadialGradient(x + 2, -2, 2, x + 2, 6, 38);
    stairGlow.addColorStop(0, '#ffb85c3c');
    stairGlow.addColorStop(0.55, '#e5842e18');
    stairGlow.addColorStop(1, '#e5842e00');
    g.fillStyle = stairGlow;
    g.fillRect(start - 2, -26, w + 16, 48);
    g.restore();
  }
}
function drawBuildingHierarchyRim() {
  for (const [i, x] of centers.entries()) {
    const h = heights[i],
      w = widths[i],
      left = x - w / 2,
      depth = depths[i];
    // The shaded return wall recedes along the same axes as the facade texture.
    g.save();
    g.transform(0.36, 0.62, 0, 1, left, 0);
    const side = g.createLinearGradient(-depth, 0, 0, 0);
    side.addColorStop(0, '#070c1edb');
    side.addColorStop(0.64, '#121d37aa');
    side.addColorStop(1, '#5175a447');
    g.fillStyle = side;
    g.fillRect(-depth, -h, depth, h);
    for (let y = -h; y < 0; y += FLOOR) {
      rect(-depth, y, depth, 6, '#0a0d1d98');
      rect(-depth, y, depth, 1.4, '#94cfff8a');
    }
    g.restore();
    g.save();
    g.globalCompositeOperation = 'screen';
    rect(left - 4, -h - 6, w + 8, 1.8, '#b1d8ffb0');
    line(left, -h, left - 0.36 * depth, -h - 0.62 * depth, '#a8daffac', 1.5);
    rect(left, -h, 1.5, h, '#a5cbff8c');
    rect(left + 3, -h, 3, h, '#5479a442');
    rect(left, -FLOOR, w, 1.3, '#97bff777');
    halo(x, -32, 92, '#ff9e3644', 0.6);
    g.restore();
  }
}

function nightSign(
  x: number,
  y: number,
  i: number,
  small = false,
  label = (small ? sideLabels : signLabels)[i],
) {
  const color = neon[i];
  g.save();
  g.translate(x, y);
  if (small) g.scale(0.91, 0.72);
  g.globalCompositeOperation = 'screen';
  halo(0, 0, 50, color + '7a', 1.55);
  for (const side of [-1, 1]) halo(11 * side, 0, 10, color + 'a3', 4.3);
  halo(0, 0, 24, color + 'a6', 1.95);
  g.globalCompositeOperation = 'source-over';
  rect(-12, -33, 24, 66, '#150f21');
  rect(-11, -32, 22, 64, color + '55');
  g.strokeStyle = color;
  g.lineWidth = 1.6;
  g.strokeRect(-10, -31, 20, 62);
  rect(-9, -30, 1, 60, '#fff6d1bc');
  rect(-8, 29, 16, 1, '#fff1d89c');
  for (const [j, ch] of [...label].entries()) {
    const v = -5 + j * 24;
    halo(0, v - 6, 16, color + 'f8');
    textAt(ch, 0, v, 16, '#fff8d9');
  }
  g.restore();
}

function apartment(
  u: number,
  v: number,
  w: number,
  h: number,
  id: number,
  cool: boolean,
) {
  const glass = g.createLinearGradient(u, v, u, v + h);
  glass.addColorStop(0, cool ? '#4f8396' : '#b36033');
  glass.addColorStop(0.54, cool ? '#abe0e7' : '#ffe6a0');
  glass.addColorStop(1, cool ? '#639bb0' : '#ffab4a');
  rect(u - 2, v - 2, w + 4, h + 5, '#211923');
  g.fillStyle = glass;
  g.fillRect(u, v, w, h);
  g.save();
  g.beginPath();
  g.rect(u, v, w, h);
  g.clip();
  // Inhabitants pass behind sheer curtains, then behind the window frame.
  const phase = last * 0.00052 + id * 2.14;
  if (id % 3 !== 0) {
    const a = u + w * (0.51 + 0.36 * Math.sin(phase));
    const b = v + h - 16 + Math.sin(phase * 4) * 0.7;
    g.fillStyle = '#502327b0';
    g.beginPath();
    g.arc(a, b, 4, 0, Math.PI * 2);
    g.fill();
    rect(a - 2, b + 3, 4, 4, '#502327b0');
    g.beginPath();
    g.ellipse(a, b + 15, 7, 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (const dir of [-1, 1]) {
    g.save();
    g.translate(dir < 0 ? u : u + w, v);
    g.scale(-dir, 1);
    const folds = 4 + ((id + (dir + 1) * 2) % 7);
    for (let y = 0; y < h; y += 2) {
      const hem =
        folds + 2 * Math.cos((4 * y) / h) + Math.sin(phase + y * 0.14);
      rect(0, y, Math.round(hem), 2, cool ? '#24314a91' : '#9734239e');
      rect(2, y, 1, 2, '#ffe7ae80');
      rect(Math.round(hem) - 2, y, 1, 2, '#5321287f');
    }
    g.restore();
  }
  g.restore();
  rect(u + w * 0.48, v, 1.8, h, '#38242b');
  rect(u, v + h * 0.35, w, 1.5, '#392834');
  rect(u - 3, v + h + 1, w + 6, 2, '#8a5840');
  rect(u - 2, v + h, w + 4, 1, '#ffe4a4');
  g.save();
  g.globalCompositeOperation = 'screen';
  halo(u + w / 2, v + h * 0.72, w * 1.2, cool ? '#76cfff44' : '#ff942666', 0.9);
  g.restore();
}
function anchoredGroundPool(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rx: number,
  ry: number,
  seed: number,
  strength = 1,
  shear = 0.24,
) {
  // 4-tier intensity stratification for rich painterly decay tightly anchored
  // under each light source.
  organicLobe(
    ctx,
    sx + 2,
    sy + 2,
    rx * 1.06,
    ry * 1.05,
    '#c87022',
    0.36 * strength,
    seed,
    shear,
  );
  organicLobe(
    ctx,
    sx,
    sy,
    rx * 0.84,
    ry * 0.82,
    '#ef9535',
    0.56 * strength,
    seed + 2.3,
    shear * 0.92,
  );
  organicLobe(
    ctx,
    sx - rx * 0.03,
    sy - ry * 0.14,
    rx * 0.58,
    ry * 0.56,
    '#ffbe5c',
    0.7 * strength,
    seed + 4.8,
    shear * 0.8,
  );
  organicLobe(
    ctx,
    sx,
    sy - ry * 0.26,
    rx * 0.32,
    ry * 0.3,
    '#ffeaa8',
    0.8 * strength,
    seed + 7.5,
    shear * 0.65,
  );
}
type ShadowQuad = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3: number;
  y3: number;
  alpha: number;
};
function collectOcclusionShadows(): ShadowQuad[] {
  const quads: ShadowQuad[] = [];
  const pushFromLight = (
    lx: number,
    ly: number,
    maxDist: number,
    minY: number,
    maxY: number,
  ) => {
    for (const item of geometry.streetProps) {
      const o = item.occlude;
      if (!o || o.sy < minY || o.sy > maxY) continue;
      const vx = o.sx - lx;
      const vy = o.sy - ly;
      const d = Math.hypot(vx, vy);
      if (d < 4 || d > maxDist) continue;
      const nx = vx / d;
      const ny = Math.max(0.45, vy / d);
      const norm = Math.hypot(nx, ny);
      const ux = nx / norm;
      const uy = ny / norm;
      const len = Math.min(40, o.h * 0.78 * (1 - d / (maxDist * 1.32)));
      if (len < 4) continue;
      const bw = Math.max(6, o.halfW * 0.98);
      const spread = bw * 1.32;
      // Tangent perpendicular to the light ray in screen space (flattened for ground)
      const bx0 = o.sx - bw;
      const by0 = o.sy;
      const bx1 = o.sx + bw;
      const by1 = o.sy;
      const dx = ux * len;
      const dy = uy * len * 0.62;
      quads.push({
        x0: bx0,
        y0: by0,
        x1: bx1,
        y1: by1,
        x2: o.sx + dx + spread,
        y2: o.sy + dy,
        x3: o.sx + dx - spread,
        y3: o.sy + dy,
        alpha: Math.min(0.98, 0.74 + 0.24 * (1 - d / maxDist)),
      });
    }
  };
  for (const x of centers) {
    // Shop doorway/window light casts forward shadows behind doorway props
    pushFromLight(x, -4, 118, 10, 56);
  }
  return quads;
}
const groundLightWorldDry = document.createElement('canvas');
const groundLightWorldRain = document.createElement('canvas');
const GL_ORIGIN_X = 1100;
const GL_ORIGIN_Y = 40;
const GL_WORLD_W = 2800;
const GL_WORLD_H = 380;
let cachedShadows: ShadowQuad[] | null = null;
function getOcclusionShadows(): ShadowQuad[] {
  if (!cachedShadows) cachedShadows = collectOcclusionShadows();
  return cachedShadows;
}
function getGroundLightWorldCanvas(isWet: boolean): HTMLCanvasElement {
  const target = isWet ? groundLightWorldRain : groundLightWorldDry;
  if (target.width === GL_WORLD_W) return target;
  target.width = GL_WORLD_W;
  target.height = GL_WORLD_H;
  const ctx = target.getContext('2d')!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, GL_ORIGIN_X, GL_ORIGIN_Y);
  const shadows = getOcclusionShadows();
  for (const [i, x] of centers.entries()) {
    // Broad threshold spill, with a brighter band from each half of the door.
    organicLobe(ctx, x + 12, 22, 110, 48, '#ffa851', 0.86, i, 0.48);
    for (const side of [-1, 1]) {
      organicLobe(
        ctx,
        x + 12 + side * 19,
        24,
        29,
        47,
        '#ffd27c',
        0.87,
        i + side,
        0.46,
      );
    }
    anchoredGroundPool(ctx, x + 6, 10, 80, 24, i * 2.1 + 0.5, 1, 0.42);
    anchoredGroundPool(ctx, x - 46, 13, 26, 13, i * 2.1 + 4.2, 0.55, 0.22);
    anchoredGroundPool(ctx, x + 48, 13, 26, 13, i * 2.1 + 7.7, 0.55, 0.22);
    if (i === 0 || i === 3)
      anchoredGroundPool(ctx, x - 30, 127, 26, 10, i + 11.2, 0.65, 0.22);
    if (i % 2)
      anchoredGroundPool(ctx, x - 76, 50, 26, 10, i + 14.6, 0.65, 0.22);
    organicLobe(ctx, x + 157, 8, 43, 22, neon[i], 0.57, i + 19.1, 0.2);
    organicLobe(ctx, x - 108, 8, 31, 21, neon[i], 0.52, i + 21.7, 0.2);
  }
  for (const [idx, [sx, sy]] of southStalls.entries()) {
    anchoredGroundPool(ctx, sx, sy + 2, 26, 10, idx + 25.3, 0.62, 0.22);
  }
  if (isWet) {
    for (const [i, x] of centers.entries()) {
      organicLobe(ctx, x + 6, 30, 68, 28, '#ff9d3b', 0.34, i + 30.1, 0.28);
    }
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 420; i++) {
    const gx = -960 + noise(i * 5 + 3) * 1920;
    const gy = 4 + noise(i * 7 + 19) * 145;
    ctx.fillRect(gx, gy, 3 + noise(i) * 8, 1.5);
  }
  ctx.filter = 'blur(1.4px)';
  for (const q of shadows) {
    ctx.fillStyle = `rgba(0,0,0,${q.alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(q.x0, q.y0);
    ctx.lineTo(q.x1, q.y1);
    ctx.lineTo(q.x2, q.y2);
    ctx.lineTo(q.x3, q.y3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  return target;
}
const nightFacadeCache = document.createElement('canvas');
let nightFacadeKey = '';
const NF_ORIGIN_X = 1200;
const NF_ORIGIN_Y = 580;
function getNightFacadeCache(): HTMLCanvasElement {
  const key = `${block.height}`;
  if (nightFacadeKey === key) return nightFacadeCache;
  nightFacadeCache.width = 2950;
  nightFacadeCache.height = 700;
  const ctx = nightFacadeCache.getContext('2d')!;
  const prev = g;
  g = ctx;
  g.setTransform(1, 0, 0, 1, NF_ORIGIN_X, NF_ORIGIN_Y);
  g.globalCompositeOperation = 'screen';
  drawAlleyNightFill();
  g.drawImage(emission, -900, -332);
  g.globalCompositeOperation = 'source-over';
  drawBuildingHierarchyRim();
  g.globalCompositeOperation = 'screen';
  for (let row = 0; row < 2; row++) {
    for (let j = -10; j <= 10; j++) {
      const bx = j * 185 + row * 78;
      const bh = 230 + Math.floor(noise(j + row) * 4) * 79;
      const bottom = -244 + row * 143;
      const cols = 4;
      const floors = Math.floor((bh - 30) / 36);
      for (let f = 0; f < floors; f++) {
        for (let col = 0; col < cols; col++) {
          const seed = j * 31 + row * 17 + f * 7 + col * 3;
          if (noise(seed) < 0.65) continue;
          const wx = bx + 18 + col * 40;
          const wy = bottom - 28 - f * 36;
          if (wy > -235) continue;
          const cool = noise(seed + 5) > 0.84;
          const tone = cool
            ? row
              ? '#8cc7dd88'
              : '#7ab3cc60'
            : row
              ? '#ffbe6899'
              : '#e5a4546b';
          rect(wx, wy, 14, 18, tone);
          rect(wx + 6.5, wy, 1.5, 18, '#1b1d2b88');
          rect(wx, wy + 8.5, 14, 1.5, '#1b1d2b88');
          if (row === 1)
            halo(wx + 7, wy + 9, 12, cool ? '#88cce422' : '#ffad452a');
        }
      }
    }
  }
  for (const [i, x] of centers.entries()) {
    nightSign(x + 157, -74, i);
    nightSign(x - 110, -52, i, true);
  }
  for (const [i, x] of centers.entries()) {
    halo(x, -80, 38, '#ffa3474a', 0.45);
    halo(x + 18, -166, 16, '#ffbe433c');
    if (i === 2) halo(x + 25, -271, 18, '#ffab5332');
  }
  g = prev;
  nightFacadeKey = key;
  return nightFacadeCache;
}
// Per-shop facade / ground-light slices are cross-faded over a short band at
// each shared boundary, so a closed shop's dark side blends into a lit
// neighbour instead of ending in a straight vertical cut.
const SLICE_FEATHER = 130;
const facadeMixCanvas = document.createElement('canvas');
const facadeSliceScratch = document.createElement('canvas');
const groundMixCanvas = document.createElement('canvas');
const groundSliceScratch = document.createElement('canvas');
let facadeMixKey = '';
let facadeMixHasLight = false;
let groundMixKey = '';
let groundMixHasLight = false;
function buildShopSliceLayer(
  out: HTMLCanvasElement,
  scratch: HTMLCanvasElement,
  srcW: number,
  srcH: number,
  src: HTMLCanvasElement,
  srcOriginX: number,
  bounds: readonly number[],
  levels: readonly number[],
  offsetOutX: number,
): HTMLCanvasElement | null {
  if (out.width !== srcW || out.height !== srcH) {
    out.width = srcW;
    out.height = srcH;
  }
  const octx = out.getContext('2d')!;
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.globalAlpha = 1;
  octx.globalCompositeOperation = 'source-over';
  octx.clearRect(0, 0, srcW, srcH);
  let widest = 0;
  for (let i = 0; i < levels.length; i++) widest = Math.max(widest, bounds[i + 1] - bounds[i]);
  const maxW = Math.min(srcW, widest + SLICE_FEATHER);
  if (scratch.width !== maxW || scratch.height !== srcH) {
    scratch.width = maxW;
    scratch.height = srcH;
  }
  const sctx = scratch.getContext('2d')!;
  const half = SLICE_FEATHER / 2;
  let any = false;
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i];
    if (level <= 0.004) continue;
    const first = i === 0;
    const last = i === levels.length - 1;
    const left = bounds[i] - (first ? 0 : half);
    const right = bounds[i + 1] + (last ? 0 : half);
    const w = right - left;
    const sx = left + srcOriginX;
    if (w <= 0 || w > scratch.width || sx < 0 || sx + w > srcW) continue;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalAlpha = 1;
    sctx.globalCompositeOperation = 'source-over';
    sctx.clearRect(0, 0, w, srcH);
    sctx.drawImage(src, sx, 0, w, srcH, 0, 0, w, srcH);
    sctx.globalCompositeOperation = 'destination-in';
    const e = Math.min(0.5, half / w);
    const grad = sctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, `rgba(0,0,0,${first ? 1 : 0})`);
    grad.addColorStop(e, 'rgba(0,0,0,1)');
    grad.addColorStop(1 - e, 'rgba(0,0,0,1)');
    grad.addColorStop(1, `rgba(0,0,0,${last ? 1 : 0})`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, w, srcH);
    sctx.globalCompositeOperation = 'source-over';
    octx.globalCompositeOperation = 'lighter';
    octx.globalAlpha = level;
    octx.drawImage(scratch, 0, 0, w, srcH, left + offsetOutX, 0, w, srcH);
    any = true;
  }
  octx.globalAlpha = 1;
  octx.globalCompositeOperation = 'source-over';
  return any ? out : null;
}
function paintCastShadows(shadows: ShadowQuad[], alphaScale: number) {
  g.save();
  for (const q of shadows) {
    const mx0 = (q.x0 + q.x1) * 0.5;
    const my0 = (q.y0 + q.y1) * 0.5;
    const mx1 = (q.x2 + q.x3) * 0.5;
    const my1 = (q.y2 + q.y3) * 0.5;
    const grad = g.createLinearGradient(mx0, my0, mx1, my1);
    grad.addColorStop(
      0,
      `rgba(4, 6, 15, ${(0.84 * q.alpha * alphaScale).toFixed(2)})`,
    );
    grad.addColorStop(
      0.55,
      `rgba(4, 6, 15, ${(0.44 * q.alpha * alphaScale).toFixed(2)})`,
    );
    grad.addColorStop(1, 'rgba(6, 8, 18, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(q.x0, q.y0);
    g.lineTo(q.x1, q.y1);
    g.lineTo(q.x2, q.y2);
    g.lineTo(q.x3, q.y3);
    g.closePath();
    g.fill();
  }
  g.restore();
}
// Sample only reflected light, in moving horizontal strips. A soft,
// asymmetric mask lets the stone relief show through the shallow edges.
const reflection = document.createElement('canvas');
reflection.width = 208;
reflection.height = 64;
const mirror = reflection.getContext('2d')!;
const pools = [
  // offset, distance from shopfront, half-width, half-height, reflected source height
  [0, 49, 81, 20, 86],
  [41, 99, 55, 12, 74],
  [-110, 65, 44, 13, 55],
  [157, 76, 46, 19, 74],
  [157, 196, 58, 12, 74],
  [-110, 270, 65, 8, 55],
];
function drawWetMirrorReflections() {
  const axis = camera.x + 0.36 * camera.y;
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const [i, x] of centers.entries()) {
    if (Math.abs(axis - x) > c.width / (2 * streetScale()) + 230) continue;
    for (const [j, [dx, y, width, height, source]] of pools.entries()) {
      const seed = i * 77 + (j < 3 ? j : j + 1) * 13;
      if (j > 2 && noise(seed + 27) < 0.28) continue;
      const rx = width * (0.76 + 0.43 * noise(seed + 7));
      const ry = height * (0.68 + 0.59 * noise(seed + 9));
      const cx = x + dx,
        cy = y + (noise(seed + 4) - 0.5) * (j > 2 ? 22 : 17);
      const light = j === 0 ? '#ffb555' : neon[i];
      const mirrorSky = sky();
      const shopLevel = shopLightLevel(i, mirrorSky);
      const strength = (j < 4 ? 0.72 + 0.28 * mirrorSky.lightAlpha : 0.65) * (0.55 + 0.45 * shopLevel);
      // A thin waterline catches the sky. Broken strokes shimmer with each drop.
      g.save();
      g.translate(cx, cy);
      g.scale(1,ry/rx);
      g.strokeStyle = '#d2e6ff88';
      g.lineWidth = 1.5;
      for (let k=0;k<5;k++){
        const a=k*1.25 + Math.sin(last*.002+seed)*.08;
        g.beginPath();
        g.arc(0,0,rx*.82,a,a+.3);
        g.stroke();
      }
      g.restore();
      mirror.clearRect(0, 0, 208, 64);
      mirror.globalCompositeOperation = 'source-over';
      mirror.fillStyle = '#193057';
      mirror.fillRect(0, 0, 208, 64);
      mirror.globalCompositeOperation = 'screen';
      for (let t = -28; t <= 28; t += 2) {
        const a = seed + t;
        const jitter =
          1.5 * Math.sin(last * 0.004 + t * 1.5) + noise(a + 5) * 5 - 2.5;
        mirror.globalAlpha = strength * (0.52 + 0.44 * noise(a + 7));
        mirror.drawImage(
          emissionBlur,
          cx + 900 - 101 + jitter,
          332 - source - t * 2.1,
          202,
          2.1,
          3,
          32 + t,
          202,
          2.1,
        );
        mirror.globalAlpha = .38 * strength;
        mirror.drawImage(block, cx+2000-101+jitter, 850-source-t*1.3, 202, 2, 3,32+t,202,2);
        const spread = (j === 0 ? 39 : 16) * (0.25 + noise(a + 11));
        mirror.globalAlpha *= 0.28;
        mirror.fillStyle = light;
        mirror.fillRect(104 + jitter - spread, 32 + t, spread * 2, 2);
        if (noise(a + 22) > 0.63) {
          mirror.globalAlpha = 0.16 + noise(a + 25) * 0.3;
          mirror.fillStyle = '#b9e6ff';
          mirror.fillRect(
            104 + rx * (noise(a + 24) * 1.5 - 0.88),
            32 + t,
            rx * 0.24,
            1,
          );
        }
      }
      mirror.globalAlpha = 1;
      mirror.globalCompositeOperation = 'destination-in';
      // Fade both ends of each scanline together, even when the water moves.
      const mask = mirror.createRadialGradient(0, 0, 0.18, 0, 0, 1);
      mask.addColorStop(0, '#fff');
      mask.addColorStop(0.57, '#ffffffaa');
      mask.addColorStop(1, '#ffffff00');
      mirror.save();
      mirror.translate(104 + (noise(seed + 42) - 0.5) * rx * 0.51, 32);
      mirror.transform(rx, 0, ry * 0.65, ry, 0, 0);
      mirror.fillStyle = mask;
      mirror.fillRect(-9, -9, 18, 18);
      mirror.restore();
      g.globalAlpha = strength * 0.5;
      halo(cx, cy, rx, light + '88', 0.63);
      g.globalAlpha = 0.83;
      g.drawImage(reflection, cx - 104, cy - 32);
    }
  }
  g.restore();
}
function stallUpperLight(x: number, y: number) {
  rect(x - 24, y - 42, 50, 2, '#ffd079b0');
  for (const dx of [-21, 0, 21]) {
    rect(x + dx - 1, y - 41, 3, 3, '#fff8cf');
    halo(x + dx, y - 39, 5, '#ffba37bf');
  }
  halo(x, y - 26, 18, '#ffa94170', 0.56);
}
function headlightBeam(
  x: number,
  y: number,
  dir: number,
  length = 54,
  alpha = 1,
) {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  const grad = g.createLinearGradient(0, 0, length, 0);
  const a0 = Math.round(0x88 * alpha)
    .toString(16)
    .padStart(2, '0');
  const a1 = Math.round(0x34 * alpha)
    .toString(16)
    .padStart(2, '0');
  grad.addColorStop(0, '#fff3b8' + a0);
  grad.addColorStop(0.45, '#ffe08a' + a1);
  grad.addColorStop(1, '#ffd06a00');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, -3);
  g.lineTo(length, -11);
  g.lineTo(length, 12);
  g.lineTo(0, 3.5);
  g.closePath();
  g.fill();
  g.restore();
}
// Unified dual-headlight, dual-beam and dual-red-taillight renderer matching
// drawCar()'s exact 3D projection for both moving and parked vehicles.
const CAR_DEPTH = 38;
const CAR_DX = 0.36 * CAR_DEPTH;
const CAR_DY = 0.62 * CAR_DEPTH;
function drawVehicleLights(
  cx: number,
  cy: number,
  van: boolean,
  dir: number,
  parked = false,
  behindBody = false,
) {
  const len = (van ? VAN : SEDAN).length;
  const w = len - CAR_DX;
  const lampPos = (lx: number, ly: number, t: number): [number, number] => [
    cx + carScale()*(CAR_DX / 2 + dir * (lx - w / 2) - t * CAR_DX),
    cy + carScale()*(ly - t * CAR_DY),
  ];
  const headY = van ? -16.5 : -15.5;
  const tailY = van ? -15 : -17.5;
  const beamLen = parked ? 36 : 56;
  const beamAlpha = parked ? 0.66 : 0.92;
  // When facing left (dir < 0), the front grille faces the viewer (both
  // headlights in front) while the far taillight is occluded behind the body.
  // When facing right (dir > 0), the rear tailgate faces the viewer (both
  // taillights in front) while the far headlight sits at the far front corner.
  if (behindBody) {
    if (dir < 0) {
      // Far taillight behind the rear corner casts a red glow onto the road behind
      const [tx, ty] = lampPos(-2, tailY, 0.84);
      halo(tx + 4, ty, parked ? 7 : 9, '#ff301cd0', 0.78);
      halo(tx + 9, ty + 11, 12, '#ff261458', 0.45);
    } else {
      // Far headlight on far-front corner shines its second beam cleanly ahead
      const [hx, hy] = lampPos(w + 1, headY, 0.8);
      headlightBeam(hx, hy + 1.5, dir, beamLen, beamAlpha);
      halo(hx, hy, parked ? 7.5 : 9, '#fff3b8cc', 0.72);
      rect(hx - 2, hy - 1.5, 4, 3, '#fffce0');
    }
    return;
  }
  const frontTs = dir < 0 ? [0.16, 0.84] : [0.16];
  for (const t of frontTs) {
    const [hx, hy] = lampPos(w, headY, t);
    headlightBeam(hx, hy + 1.5, dir, beamLen, beamAlpha);
    halo(hx, hy, parked ? 7.5 : 9, '#fff3b8cc', 0.72);
    rect(hx - 2, hy - 1.5, 4, 3, '#fffce0');
  }
  const rearTs = dir > 0 ? [0.16, 0.84] : [0.16];
  for (const t of rearTs) {
    const [tx, ty] = lampPos(0, tailY, t);
    halo(tx, ty, parked ? 6.5 : 8, '#ff301cd0', 0.78);
    rect(tx - 2, ty - 1.5, 4, 3, '#ff6848');
    halo(tx - dir * 7, ty + 11, 10, '#ff261448', 0.45);
  }
}
function drawBrakeLights(
  cx: number,
  cy: number,
  van: boolean,
  dir: number,
  behindBody = false,
) {
  const len = (van ? VAN : SEDAN).length;
  const w = len - CAR_DX;
  const lampPos = (lx: number, ly: number, t: number): [number, number] => [
    cx + carScale() * (CAR_DX / 2 + dir * (lx - w / 2) - t * CAR_DX),
    cy + carScale() * (ly - t * CAR_DY),
  ];
  const tailY = van ? -15 : -17.5;
  if (behindBody) {
    if (dir < 0) {
      const [tx, ty] = lampPos(-2, tailY, 0.84);
      halo(tx + 4, ty, 14, '#ff1805ef', 0.82);
      halo(tx + 9, ty + 11, 18, '#f72f1a96', 0.48);
    }
    return;
  }
  const rearTs = dir > 0 ? [0.16, 0.84] : [0.16];
  for (const t of rearTs) {
    const [tx, ty] = lampPos(0, tailY, t);
    halo(tx, ty, 17, '#ff1805ef', 0.8);
    rect(tx - 3, ty - 2, 6, 4, '#ff3c27');
    rect(tx - 2, ty - 1, 4, 1, '#fff6b7');
    halo(tx - dir * 9, ty + 12, 20, '#f72f1a96', 0.4);
  }
}
function renderLitOutdoors() {
  ensureScreenLayers();
  const s = sky();
  const ambient = s.ambientAlpha;
  const lightAlpha = s.lightAlpha;
  const effectiveTint = multiplyHex(s.tint, rain ? '#c4d2ea' : '#ffffff');
  // Each shop lights up / dims on its own stagger, driven by sun elevation.
  const shopLevels = centers.map((_, i) => shopLightLevel(i, s));
  let t = PERF_ON ? performance.now() : 0;
  const shadows = getOcclusionShadows();

  // 1. Static street & buildings, continuous ambient multiply + direct sunlight.
  paintBlock();
  castEaves();
  if (PERF_ON) { perfRec('paintBlock', performance.now() - t); t = performance.now(); }
  g.save();
  g.globalCompositeOperation = 'multiply';
  if (ambient > 0.004) {
    g.globalAlpha = ambient;
    rect(-3000, -2000, 6000, 4000, effectiveTint);
    g.globalAlpha = 1;
  }
  if (!rain && s.sunStrength > 0.02) {
    g.globalAlpha = Math.min(1, 0.3 + 0.7 * s.sunStrength);
    sunlight();
    g.globalAlpha = 1;
  }
  g.restore();
  if (PERF_ON) { perfRec('ambientMultiply', performance.now() - t); t = performance.now(); }

  // 2. Cached glowing building facades, roof hierarchy, alley fill & live curtains.
  const facadeCache = getNightFacadeCache();
  const facadeBounds = [-NF_ORIGIN_X, -540, -180, 180, 540, 900, 1750];
  const levelKey = shopLevels.map((l) => Math.round(l * 64)).join(',');
  const facadeKeyNow = `${block.height}|${levelKey}`;
  if (facadeKeyNow !== facadeMixKey) {
    facadeMixKey = facadeKeyNow;
    facadeMixHasLight = !!buildShopSliceLayer(
      facadeMixCanvas, facadeSliceScratch, 2950, 700,
      facadeCache, NF_ORIGIN_X, facadeBounds, shopLevels, NF_ORIGIN_X,
    );
  }
  g.save();
  g.globalCompositeOperation = 'screen';
  if (facadeMixHasLight) {
    g.globalAlpha = 1;
    g.drawImage(facadeMixCanvas, -NF_ORIGIN_X, -NF_ORIGIN_Y);
  }
  g.globalAlpha = lightAlpha;
  const upperSlots: [
    shopIdx: number,
    dx: number,
    dy: number,
    w: number,
    h: number,
    cool?: boolean,
  ][] = [
    [0, -68, -172, 34, 36],
    [0, 26, -172, 34, 36, true],
    [0, -22, -278, 36, 34],
    [1, -72, -170, 36, 36],
    [1, 30, -170, 36, 36],
    [2, -68, -172, 36, 38],
    [2, 20, -172, 38, 38],
    [2, -32, -278, 34, 34, true],
    [2, 36, -278, 34, 34],
    [3, -64, -170, 34, 36, true],
    [3, 24, -170, 36, 36],
    [4, -68, -172, 34, 36],
    [4, 22, -172, 36, 36],
    [4, 8, -278, 34, 34],
  ];
  g.globalCompositeOperation = 'source-over';
  if (lightAlpha > 0.004) {
    for (const [id, [si, dx, dy, w, h, cool]] of upperSlots.entries()) {
      const u = centers[si] + dx;
      if (
        Math.abs(u - camera.x - 0.36 * camera.y) >
        c.width / (2 * streetScale()) + 100
      )
        continue;
      apartment(u, dy + (dy > -200 ? 12 : 0), w, h, id, !!cool);
    }
  }
  g.restore();
  if (PERF_ON) { perfRec('nightFacades', performance.now() - t); t = performance.now(); }

  // 3. Cached world-space ground light pools, sliced per shop so each pool
  //    fades in with its own storefront.
  const glWorld = getGroundLightWorldCanvas(rain);
  const poolBounds = [-GL_ORIGIN_X, -540, -180, 180, 540, 900, 1700];
  if (lightAlpha > 0.004) {
    const groundKeyNow = `${rain ? 'w' : 'd'}|${levelKey}`;
    if (groundKeyNow !== groundMixKey) {
      groundMixKey = groundKeyNow;
      groundMixHasLight = !!buildShopSliceLayer(
        groundMixCanvas, groundSliceScratch, GL_WORLD_W, GL_WORLD_H,
        glWorld, GL_ORIGIN_X, poolBounds, shopLevels, GL_ORIGIN_X,
      );
    }
    g.save();
    if (groundMixHasLight) {
      for (const [composite, factor] of [
        ['soft-light', 0.45],
        ['color-dodge', 0.68],
        ['screen', 0.51],
      ] as const) {
        g.globalCompositeOperation = composite;
        g.globalAlpha = factor;
        g.drawImage(groundMixCanvas, -GL_ORIGIN_X, -GL_ORIGIN_Y);
      }
    }
    g.restore();
  }
  if (PERF_ON) { perfRec('groundLight', performance.now() - t); t = performance.now(); }
  if (rain) {
    drawWetGroundSheen(0.95);
    drawWetMirrorReflections();
    if (PERF_ON) { perfRec('wetReflections', performance.now() - t); t = performance.now(); }
  }
  if (lightAlpha > 0.004) {
    g.save();
    g.globalAlpha = lightAlpha;
    g.globalCompositeOperation = 'screen';
    g.imageSmoothingEnabled = false;
    const people = menuViewMode
      ? walkers.filter((p, i) => p.wait <= 0 && i < activePedestrianCount(minute, walkers.length))
      : [player, ...walkers.filter((p, i) => p.wait <= 0 && i < activePedestrianCount(minute, walkers.length))];
    for (const pole of poles) {
      if (
        Math.abs(pole - camera.x - 0.36 * camera.y) >
        c.width / (2 * streetScale()) + 180
      )
        continue;
      paintLamp(g, block, pole, rain, geometry.lampCasters, people, actorSize());
    }
    g.restore();
  }
  if (PERF_ON) { perfRec('lamps', performance.now() - t); t = performance.now(); }
  if (rain) {
    movingReflections();
    if (PERF_ON) { perfRec('movingReflections', performance.now() - t); t = performance.now(); }
    drawRainRipples();
    rainCurtain(false);
    if (PERF_ON) { perfRec('rainFx', performance.now() - t); t = performance.now(); }
  }
  if (lightAlpha > 0.004) paintCastShadows(shadows, lightAlpha * .7);

  // 3b. Far-side vehicle lamps (behind car bodies so opaque bodywork occludes them cleanly)
  if (lightAlpha > 0.004) {
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = lightAlpha;
    for (const car of cars) {
      drawVehicleLights(
        car.x + 0.36 * car.y,
        0.62 * car.y,
        car.dir < 0,
        car.dir,
        false,
        true,
      );
    }
    for (const [screenX, , van] of parkedCars) {
      drawVehicleLights(screenX, 0.62 * PARKED_Y, van, 1, true, true);
    }
    g.restore();
  }
  if (PERF_ON) { t = performance.now(); }

  // 4. Render all y-sorted props, parked/moving vehicles, riders, walkers,
  // player and foreground foliage onto actorLayer, darken with the same
  // continuous ambient multiply, then composite over the street.
  actorCtx.save();
  actorCtx.setTransform(1, 0, 0, 1, 0, 0);
  actorCtx.clearRect(0, 0, actorLayer.width, actorLayer.height);
  applyCamera(actorCtx);
  const screenCtx = g;
  g = actorCtx;
  surfaceLightCtx.save();
  surfaceLightCtx.setTransform(1, 0, 0, 1, 0, 0);
  surfaceLightCtx.clearRect(0, 0, c.width, c.height);
  applyCamera(surfaceLightCtx);
  drawTraffic(surfaceLightCtx);
  surfaceLightCtx.restore();
  foreground();
  g = screenCtx;
  actorCtx.restore();
  if (PERF_ON) { perfRec('trafficAndActors', performance.now() - t); t = performance.now(); }

  if (ambient > 0.004) {
    tintCtx.save();
    tintCtx.setTransform(1, 0, 0, 1, 0, 0);
    tintCtx.clearRect(0, 0, tintLayer.width, tintLayer.height);
    tintCtx.globalCompositeOperation = 'source-over';
    tintCtx.drawImage(actorLayer, 0, 0);
    tintCtx.globalCompositeOperation = 'source-in';
    tintCtx.fillStyle = effectiveTint;
    tintCtx.fillRect(0, 0, tintLayer.width, tintLayer.height);
    tintCtx.restore();

    actorCtx.save();
    actorCtx.setTransform(1, 0, 0, 1, 0, 0);
    actorCtx.globalCompositeOperation = 'multiply';
    actorCtx.globalAlpha = ambient;
    actorCtx.drawImage(tintLayer, 0, 0);
    actorCtx.restore();
  }

  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(actorLayer, 0, 0);
  if (lightAlpha > 0.004) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = lightAlpha;
    g.drawImage(surfaceLightLayer, 0, 0);
  }
  g.restore();
  applyCamera(g);
  if (PERF_ON) { perfRec('actorTintComposite', performance.now() - t); t = performance.now(); }

  // Proximity NPC nameplates
  nearbyNames();

  // 5. Upper-air emissive lights & consistent dual vehicle headlights/taillights
  if (lightAlpha > 0.004) {
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = lightAlpha;
    festoons(true);
    for (const [i, x] of alleys.entries()) {
      const h = [-142, -113, -127, -92, -134][i];
      halo(x - 13, h, 12, '#ff9f3790');
      halo(x - 13, h, 4, '#ffda91d8');
    }
    for (const [x, y] of lanterns) {
      halo(x, y + 10, 10, '#ff6017b0');
      halo(x, y + 10, 4, '#ffb737d8');
    }
    for (const [i, x] of centers.entries()) {
      const bulbX = poles[i] - arm;
      halo(bulbX, LAMP_TOP + 9, 12, '#ff9e35d0');
      rect(bulbX - 4, LAMP_TOP + 6, 8, 7, '#fff8b4');
      if (i === 0 || i === 3) stallUpperLight(x - 30, 125);
      if (i % 2) stallUpperLight(x - 76, 48);
    }
    for (const [x, y] of southStalls) stallUpperLight(x, y);
    // Moving vehicles: dual headlights + dual beams + dual red taillights
    for (const car of cars) {
      drawVehicleLights(
        car.x + 0.36 * car.y,
        0.62 * car.y,
        car.dir < 0,
        car.dir,
        false,
      );
    }
    // Parked vehicles: consistent dual headlights + dual beams + dual red taillights
    for (const [screenX, , van] of parkedCars) {
      drawVehicleLights(screenX, 0.62 * PARKED_Y, van, 1, true);
    }
    // Moving e-bikes & bicycles: headlight + subtle beam + red taillight
    for (const bike of riders) {
      const u = bike.x + 0.36 * bike.y,
        v = 0.62 * bike.y;
      headlightBeam(u + 21 * bike.dir, v - 21, bike.dir, 28, 0.55);
      halo(u + 21 * bike.dir, v - 22, 6, '#ffe799c8');
      rect(u + 19 * bike.dir - 1, v - 23, 3, 2, '#fff4c4');
      halo(u - 23 * bike.dir, v - 18, 5, '#fd3420b8');
      rect(u - 24 * bike.dir - 1, v - 19, 3, 2, '#ff6848');
    }
    g.restore();
  }
  if (rain) rainCurtain(true);
  if (PERF_ON) perfRec('upperLights', performance.now() - t);
}
const litScratch = document.createElement('canvas');
litScratch.width = 64;
litScratch.height = 64;
const litCtx = litScratch.getContext('2d')!;
function localLightStrength(wx: number, wy: number) {
  const sx = wx + 0.36 * wy;
  const sy = 0.62 * wy;
  let strength = 0;
  const addPool = (lx: number, ly: number, r: number, peak: number) => {
    const d = Math.hypot((sx - lx) * 0.85, (sy - ly) * 1.35);
    if (d < r) {
      const f = 1 - d / r;
      strength = Math.max(strength, peak * f * f);
    }
  };
  for (const [i, x] of centers.entries()) {
    // Storefront doorway spill
    addPool(x, 12, 62, 0.58);
    // Lit sidewalk stalls
    if (i === 0 || i === 3) addPool(x - 30, 125, 34, 0.42);
    if (i % 2) addPool(x - 76, 48, 34, 0.42);
  }
  for (const [sx0, sy0] of southStalls) addPool(sx0, sy0, 34, 0.42);
  // Car headlight cones
  for (const car of cars) {
    const hx =
      car.x +
      car.y * 0.36 +
      car.dir * carScale() * ((car.dir > 0 ? SEDAN : VAN).length / 2 - 4);
    const hy = car.y * 0.62 - 18;
    const ahead = (sx - hx) * car.dir;
    if (ahead > -4 && ahead < 58 && Math.abs(sy - hy) < 22) {
      const f = Math.max(0, 1 - ahead / 58) * (1 - Math.abs(sy - hy) / 22);
      strength = Math.max(strength, 0.62 * f);
    }
  }
  return strength;
}
function lighting() {
  g.save();
  g.globalCompositeOperation = 'multiply';
  fillScreen(sky().interiorTint);
  if (rain) fillScreen('rgba(176, 198, 226, 0.22)');
  g.globalCompositeOperation = 'screen';
  for (const x of [-165, 138]) halo(x, 35, 145, '#ffab4530');
  g.restore();
}
function chat() {
  for (const [i, x] of [-462, -432].entries()) {
    const y = 375;
    g.save();
    g.translate(x, y);
    const img = walkers[6 + i].img;
    const { frame } = streetPose(img, i ? 'left' : 'right', 0, false);
    const nod = Math.round(Math.sin(last * 0.004 + i * 3));
    rect(-10, 0, 20, 3, '#352a2955');
    g.imageSmoothingEnabled = false;
    if (img.naturalWidth) {
      const paintGrip = drawUmbrella(3 + i, nod * 0.5, false, chatUmbrellas[i].progress, i ? 'left' : 'right', 0);
      g.drawImage(frame, -12, -PERSON, 24, PERSON);
      paintGrip?.();
    }
    g.scale(i ? -1 : 1, 1);
    if(!chatUmbrellas[i].progress) rect(6, -15 + nod * 2, 5, 3, '#d49f70');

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
  if (roomIndex===2 && material.cafe.naturalWidth)
    g.drawImage(material.cafe, 13, 213, 462, 225, 8, -33, 53, 26);
  if(roomIndex===0)prop(2,32,-3,41,47);
  else if(roomIndex===1) books(27,-3,5);
  else if(roomIndex===4)stamp(material.drinks,5,-34,45,30);
  else if(roomIndex===5 && material.props.naturalWidth) g.drawImage(material.props,630,225,265,109,5,-27,62,26);
  else if(roomIndex!==3) for (let i = 0; i < 3; i++) cup(23 + i * 10, -3);
  if(roomIndex===4) checkout(g,w);
  else if(roomIndex===1 || roomIndex===3) registerTop(g,roomIndex===1);
  else for (let i = 0; i < 4; i++) {
    const x = 75 + i * 7;
    rect(x, -17, 5, 12, '#733c25');
    rect(x + 1, -15, 3, 6, '#f7d28d');
    rect(x + 1, -20, 3, 4, '#523225');
  }
  for (let i = 0; i < w; i += 20) rect(i, 3, 1, 19, '#58332788');
  rect(55, 4, 76, 16, '#512e26');
  textAt(['鲜花寄送','图书咨询','请在此取餐','面包出炉','收银台','鲜果称重'][roomIndex], 93, 17, 12);
  rect(w - 29, -22, 19, 15, '#4a3328');
  rect(w - 27, -20, 15, 11, '#344a48');
  textAt('¥', w - 19, -10, 10);
  g.restore();
}
export function startStreetDemo(canvas: HTMLCanvasElement, useSandbox=false) {
  sandbox=useSandbox;
  geometry=streetGeometry();
  if(sandbox)STREET_SHOP_CENTERS.forEach(({actor:id,keeper},i)=>{
    walkers[i].img=sprite('npcs/'+id);
    walkers[i].name=keeper;
  });
  const history:string[]=[];
  function arrive(x:number){
    paperWipe(c);
    zone='street';
    homeInside=false;
    placeAtDoor(false);
    player.x=camera.x=x;
    player.y=camera.y=128;
    keys.clear();
    emitStateChange(true);
  }
  previewStopped=false;
  c = canvas;
  g = c.getContext('2d')!;
  onresize = resize;
  onkeydown = (e) => {
    if (inputLocked) return;
    keys.add(e.key.toLowerCase());
  };
  onkeyup = (e) => keys.delete(e.key.toLowerCase());
  onblur = () => keys.clear();
  canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  addEventListener('keydown', enterDemo);
  addEventListener('keydown', demoWeather);
  const setTime=(t:number)=>{
    minute=((t%1440)+1440)%1440;
    period=periodFromClockMinutes(minute);
    emitStateChange(true);
  };
  registerStreetController({
    sandbox,
    setTime,
    setClockPaused(paused:boolean){ clockPaused=paused; },
    side: sandbox?{
      history,
      setTime,
      travel(id){arrive(STREET_SHOP_CENTERS.find(s=>s.id===id)!.centerX)},
      interact(){enterDemo(new KeyboardEvent('keydown',{key:'e'}))},
      restart(){history.length=0;arrive(0)},
      talking:()=>false
    }:undefined,
    getSnapshot: getWorldSnapshot,
    setInputLocked(locked) {
      inputLocked = locked;
      if (locked) keys.clear();
    },
    markShop(id) {
      if (id === 'residential') {
        trackedShopX = streetLanes[2];
        trackedResidentialX = RESIDENTIAL_LANDLORD_DOOR.x;
        return;
      }
      trackedResidentialX = undefined;
      trackedShopX = STREET_SHOP_CENTERS.find((shop) => shop.id === id)?.centerX;
    },
    enterResidential() {
      enterResidentialZone(lastAlleyIndex);
    },
    leaveResidential() {
      leaveResidentialZone();
    },
    enterHome() {
      enterHomeRoom();
    },
    leaveHome() {
      leaveHomeRoom();
    },
    setHomeVisualState(visual) {
      homeVisualState = visual;
      emitStateChange(true);
    },
    showDoorNotice(text) {
      doorNotice = { text, x: player.x, until: last + 2200 };
    },
    setHudDelegated(delegated) {
      hudDelegated = delegated;
    },
    setMenuMode(enabled) {
      if (enabled === menuViewMode) return;
      menuViewMode = enabled;
      if (enabled) {
        menuSavedMinute = minute;
        menuSavedRain = rain;
        inputLocked = true;
        keys.clear();
        resetContactFeedback();
        zone = 'street';
        homeInside = false;
        if (inside) placeAtDoor(false);
        minute = clockMinutesFromPeriod(2); // golden dusk with warm shop lights, lamps & festoons
        period = 2;
        rain = false;
      } else {
        inputLocked = false;
        minute = menuSavedMinute;
        period = periodFromClockMinutes(minute);
        rain = menuSavedRain;
        camera.x = player.x;
        camera.y = player.y;
        lastFootstepBucket = Math.floor(player.stride / 22);
      }
      emitStateChange(true);
    },
    setPeriod(nextPeriod) {
      const clamped = Math.max(0, Math.min(3, Math.round(nextPeriod)));
      const target = clockMinutesFromPeriod(clamped);
      if (clamped !== period || Math.floor(minute) !== target) {
        period = clamped;
        minute = target;
        emitStateChange(true);
      }
    },
    setRain(nextRain) {
      if (nextRain !== rain) {
        rain = nextRain;
        emitStateChange(true);
      }
    },
    toggleInsideCafe() {
      toggleInsideCafeDoor();
      return inside;
    },
    onInteract(listener) {
      interactListeners.add(listener);
      return () => {
        interactListeners.delete(listener);
      };
    },
    onStateChange(listener) {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },
  });
  if (PERF_ON) {
    (window as unknown as Record<string, unknown>).__streetPerf = {
      reset: perfReset,
      enterResidential: () => enterResidentialZone(lastAlleyIndex),
      leaveResidential: () => leaveResidentialZone(),
      enterHome: () => enterHomeRoom(),
      leaveHome: () => leaveHomeRoom(),
      setPlayerPos(x: number, y: number) {
        player.x = camera.x = x;
        player.y = camera.y = y;
        emitStateChange(true);
      },
      setMinute(m: number) {
        minute = ((m % 1440) + 1440) % 1440;
        period = periodFromClockMinutes(minute);
        emitStateChange(true);
      },
      setMode(p: number, r: boolean, isIn?: boolean) {
        period = Math.max(0, Math.min(3, Math.round(p)));
        if(sandbox)minute=clockMinutesFromPeriod(period);
        rain = r;
        if (typeof isIn === 'boolean' && isIn !== inside) {
          placeAtDoor(isIn);
        }
        emitStateChange(true);
      },
      getReport() {
        const frame = perfStats(perfSamples.frameMs);
        const drawStat = perfStats(perfSamples.drawMs);
        const stages: Record<string, number> = {};
        for (const [k, v] of Object.entries(perfSamples.stages)) {
          stages[k] = perfStats(v).avg;
        }
        const perfSky = sky();
        return {
          snapshot:getWorldSnapshot(),
          clock:{ minute, clockPaused, hhmm: perfSky.hhmm, phase: perfSky.phase,
            elevationDeg: Number(perfSky.elevationDeg.toFixed(1)),
            daylight: Number(perfSky.daylight.toFixed(3)),
            sunStrength: Number(perfSky.sunStrength.toFixed(3)),
            golden: Number(perfSky.golden.toFixed(3)),
            lightAlpha: Number(perfSky.lightAlpha.toFixed(3)),
            ambientAlpha: Number(perfSky.ambientAlpha.toFixed(3)),
            tint: perfSky.tint,
            shadowDx: Number(perfSky.shadowDx.toFixed(1)),
            shops: centers.map((_, i) => ({ id: STREET_SHOP_CENTERS[i].id, light: Number(shopLightLevel(i, perfSky).toFixed(3)), open: isShopOpenAt(STREET_SHOP_CENTERS[i].id, minute) })),
            walkersActive: activePedestrianCount(minute, walkers.length),
            walkersPool: walkers.length },
          traffic: {
            cars: cars.map((car) => ({
              x: car.x,
              y: car.y,
              dir: car.dir,
              speed: car.speed,
              braking: car.braking,
            })),
            walkers: walkers.map(({ x, y }) => ({ x, y })),
            boxes: trafficSolids(),
            horns,
            contact: last < contactUntil,
            knocked: knockLeft > 0,
          },
          frames: perfSamples.frameMs.length,
          fps: frame.avg > 0 ? Number((1000 / frame.avg).toFixed(1)) : 0,
          avgFrameMs: frame.avg,
          p95FrameMs: frame.p95,
          avgDrawMs: drawStat.avg,
          p95DrawMs: drawStat.p95,
          stages,
          umbrellaNeighbors: getResidentialNeighbors().map(n => [n.id, n.x, n.y, neighborUmbrellas.get(n.id)?.progress ?? 0]),
          umbrellaHero: Number(umbrellaProgress.toFixed(3)),
          umbrellaWalkers: walkers.map((w) => Number(w.umbrella.progress.toFixed(3))),
          umbrellaChat: chatUmbrellas.map((u) => Number(u.progress.toFixed(3))),
        };
      },
    };
  }
  document.fonts
    .load('12px "Fusion Pixel 12px Proportional zh_hans"')
    .then(() => (block.height = 0));
  Promise.allSettled([
    ...Object.values(material).map((img) => img.decode()),
    ...[player, ...walkers].flatMap((p) => preloadPoses(p.img)),
  ]).then(
    () => {
      if(previewStopped)return;
      block.height = 0;
      resize();
      requestAnimationFrame(tick);
    },
  );
  // The side street takes over the same canvas. Do not keep a second camera or input handlers alive.
  return ()=>{
    previewStopped=true;
    keys.clear();
    onresize=onkeydown=onkeyup=onblur=null;
    removeEventListener('keydown',enterDemo);
    removeEventListener('keydown',demoWeather);
  };
}

export function bindStreet(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  phase: string,
  wet: boolean,
  indoor: boolean,
  umbrella = 0,
  useSandbox = false,
) {
  sandbox = useSandbox;
  umbrellaProgress = umbrella;
  c = ctx.canvas;
  g = ctx;
  last = timeSec * 1000;
  period =
    phase === 'night' ? 3 : phase === 'dusk' ? 2 : phase === 'dawn' ? 0 : 1;
  minute = clockMinutesFromPeriod(period);
  rain = wet;
  inside = indoor;
}
export function withBrush(ctx: CanvasRenderingContext2D, paint: () => void) {
  const before = g;
  g = ctx;
  try {
    paint();
  } finally {
    g = before;
  }
}
export const brush = {
  material,
  rect,
  box,
  ground,
  plane,
  shade,
  stamp,
  tile,
  prop,
  shop,
  wallDetails,
  cycle,
  stall,
  planter,
  carton,
  streetBoard,
  apartment,
  halo,
  nightSign,
  person,
  focus,
  rainCurtain,
  ring,
  line,
  textAt,
  cup,
  books,
  counter,
  noise,
  drawVehicleLights,
  reflectActor,
  walkers,
  organicLobe,
  paintSilhouette,
};

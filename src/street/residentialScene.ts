import {
  RESIDENTIAL_BUILDINGS,
  RESIDENTIAL_KIOSK,
  type NeighborNpcId,
} from '../engine/residentialMotion';
import { heldUmbrella } from '../engine/umbrella';
import { mixColor, type SkyState } from '../engine/cityClock';
import type { Facing } from '../engine/streetMotion';
import { drawBike, sandboxScale } from '../streetVehicles';
import { streetPose } from './heroFrames';
import { actorLabelTop, layoutNearbyLabels } from './nameLabels';

export interface ResidentialNeighborRender {
  prop?: import('../data/neighbors').NeighborScheduleSlot['prop'];
  sheltered: boolean;
  id: NeighborNpcId;
  name: string;
  activity: string;
  x: number;
  y: number;
  facing: Facing;
  img: HTMLImageElement;
  umbrellaProgress: number;
  spriteKey?: 'elder' | 'mei' | 'ma';
}

export interface ResidentialDrawParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  nowMs: number;
  sky: SkyState;
  rain: boolean;
  renting: boolean;
  kioskOpen: boolean;
  trackedTargetX?: number;
  player: {
    x: number;
    y: number;
    facing: Facing;
    stride: number;
    moving: boolean;
    img: HTMLImageElement;
  };
  neighbors: readonly ResidentialNeighborRender[];
  heroUmbrella: number;
  heroScale: number;
  drawNeighborUmbrella: (n: ResidentialNeighborRender, column: number) => (() => void) | undefined;
  materials: {
    paving: HTMLImageElement;
    tile: HTMLImageElement;
    brick: HTMLImageElement;
    foliage: HTMLImageElement;
    drinks: HTMLImageElement;
    snacks: HTMLImageElement;
    parked: HTMLImageElement;
    props: HTMLImageElement;
  };
  reflectActor: (out: CanvasRenderingContext2D, x: number, y: number, half: number,
    draw: (ctx: CanvasRenderingContext2D) => void) => void;
  drawHeroReflection: () => void;
  drawPlayer: () => void;
  paintRainCurtain: (near: boolean) => void;
  drawDoorNotice?: () => void;
}

const PERSON = 36;
const NEIGHBOR_SCALE = 1.15;
const FLOOR_H = 66;
// Use the same vertical scale as Dongqiao Street (64 / 43). The rear
// edge of the top step meets the facade at y=0, below the clear opening.
const DOOR_Y = -sandboxScale.doorway;
const GLASS_Y = DOOR_Y + 7;
const LAMP_Y = DOOR_Y - 3;
const PLAQUE_Y = LAMP_Y - 15;
const STEP_RISE = 3;
const STEP_COUNT = 3;

function projX(x: number, y: number): number {
  return x + 0.36 * y;
}
function projY(y: number): number {
  return 0.62 * y;
}
function noise(i: number): number {
  const v = Math.sin(i * 74.371 + 3.24) * 9452;
  return v - Math.floor(v);
}

// One full-resolution, opaque frame per viewport. Wait for two identical views
// before copying: a moving camera should draw directly, without a second blit.
const backdrops = new WeakMap<CanvasRenderingContext2D, {
  lastView: string;
  savedView?: string;
  buffer?: CanvasRenderingContext2D;
}>();

function drawCourtyardBackdrop(p: ResidentialDrawParams, paint: () => void) {
  const { ctx, width, height, sky } = p;
  const assets = Object.values(p.materials);
  const cache = backdrops.get(ctx) ?? { lastView: '' };
  backdrops.set(ctx, cache);
  const m = ctx.getTransform();
  const key = [width, height, m.a, m.b, m.c, m.d, m.e, m.f,
    sky.night, sky.lightAlpha, p.rain, p.renting, p.kioskOpen,
    ...assets.map(img => img.currentSrc)].join('|');
  const steady = cache.lastView === key;
  cache.lastView = key;
  if (cache.buffer && cache.savedView === key && !cache.buffer.isContextLost?.()) {
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(cache.buffer.canvas, 0, 0);
    ctx.restore();
    return;
  }
  paint();
  if (!steady || !assets.every(img => img.complete && img.naturalWidth)) return;
  const buffer = cache.buffer ?? document.createElement('canvas').getContext('2d');
  if (!buffer || buffer.isContextLost?.()) return;
  if (!cache.buffer) buffer.canvas.addEventListener('contextlost', () => { cache.savedView = undefined; });
  if (buffer.canvas.width !== width) buffer.canvas.width = width;
  if (buffer.canvas.height !== height) buffer.canvas.height = height;
  buffer.drawImage(ctx.canvas, 0, 0);
  cache.buffer = buffer;
  cache.savedView = key;
}

export function drawResidentialScene(params: ResidentialDrawParams): void {
  const {
    ctx: g,
    width,
    height,
    nowMs,
    sky,
    rain,
    renting,
    kioskOpen,
    player,
    neighbors,
    materials,
    drawPlayer,
    paintRainCurtain,
  } = params;

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const ground = (x: number, y: number, w: number, d: number, color: string, z = 0) => {
    g.save();
    g.transform(1, 0, 0.36, 0.62, x + 0.36 * y, 0.62 * y - z);
    rect(0, 0, w, d, color);
    g.restore();
  };
  const box = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    front: string,
    top: string,
    side = '#6b5344',
    z = 0,
  ) => {
    g.save();
    g.translate(x + 0.36 * y, 0.62 * y - z);
    g.save();
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    rect(-d, -h, d, h, side);
    g.restore();
    rect(0, -h, w, h, front);
    rect(0, -1, w, 1, '#26171d55');
    rect(0, -h, 1, h, '#3d262b44');
    g.restore();
    ground(x, y - d, w, d, top, z + h);
  };
  const halo = (x: number, y: number, r: number, color: string, ratio = 1) => {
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
    glow.addColorStop(0.35, at(0.45));
    glow.addColorStop(1, base + '00');
    g.fillStyle = glow;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  };
  const textAt = (t: string, x: number, y: number, size = 12, color = '#fff5d8') => {
    g.fillStyle = color;
    g.font =
      size <= 14
        ? size + 'px "Fusion Pixel 12px Proportional zh_hans",sans-serif'
        : 'bold ' + size + 'px "Microsoft Yahei",sans-serif';
    g.textAlign = 'center';
    g.fillText(t, x, y);
  };
  const shade = (x: number, y: number, w: number, h: number, alpha: number) => {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, `rgba(12,9,22,${alpha})`);
    grad.addColorStop(1, 'rgba(12,9,22,0)');
    g.fillStyle = grad;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, w = 2) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const drawProp = (index: number, x: number, y: number, w: number, h: number) => {
    const atlas = materials.props;
    if (!atlas.naturalWidth) return;
    const [sx, sy, sw, sh] = [
      [0, 7, 517, 512],
      [530, 45, 472, 479],
      [1028, 0, 508, 533],
      [16, 641, 475, 320],
      [513, 598, 510, 350],
      [1096, 566, 367, 416],
    ][index];
    g.drawImage(atlas, sx, sy, sw, sh, x - w / 2, y - h, w, h);
  };

  const lamps=[[-298,160],[91,168],[368,271]];
  drawCourtyardBackdrop(params, () => {
    // Sky / far background matching Dongqiao courtyard mood
    const skyTop = mixColor('#899cae', '#1a2342', sky.night);
    const skyBottom = mixColor('#c9bda8', '#2a3354', sky.night);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, skyTop);
    bg.addColorStop(1, skyBottom);
    g.fillStyle = bg;
    g.fillRect(0, 0, width, height);
    g.restore();

    // Courtyard ground slab
    ground(-1200, -450, 2600, 1150, '#5a554c');
    if (materials.paving.naturalWidth) {
      g.save();
      g.transform(1, 0, 0.36, 0.62, 0, 0);
      const pat = g.createPattern(materials.paving, 'repeat');
      if (pat) {
        pat.setTransform(new DOMMatrix().scale(0.24));
        g.fillStyle = pat;
        g.fillRect(-1270, -260, 2510, 1230);
      }
      g.restore();
    }
    // Patched brick apron, storm channel and a narrower footpath into the alley.
    g.save();
    g.transform(1,0,.36,.62,0,0);
    rect(-690,-50,1380,550,'#44382336');
    for (let row=0;row<33;row++) {
      const y=row*14-20;
      const start=row%2 ? -707 : -690;
      for(let x=start;x<690;x+=37){
        const wear=noise(row*313+x);
        if(y>90 && Math.abs(x)>100 && wear<.77) continue;
        rect(x,y,36,13,wear>.63?'#976a4d42':'#bdae9357');
        rect(x,y+12,36,1,'#352a2659');
        rect(x,y,34,1,'#efdebb47');
      }
    }
    for(const y of [38,48]) rect(-680,y,1360,3,'#302c2a99');
    for(let x=-666;x<670;x+=149){
      rect(x,38,35,13,'#403c37');
      for(let j=0;j<8;j++) rect(x+2+j*4,39,2,11,'#88816d');
    }
    for(const x of [-103,103]) rect(x,93,4,356,'#463b3380');
    for (const cx of [-260,50]){
      for(const x of [cx-35,cx+35]) line(x,172,x+36,212,'#251a286e',3);
      line(cx+1,212,cx+70,212,'#271b296e',3);
      for(let n=0;n<4;n++) line(cx+12+n*16,208,cx-3+n*16,192,'#21172550',11);
    }
    g.restore();
    // Subtle paving cracks & fallen leaves
    for (let i = 0; i < 160; i++) {
      const lx = -650 + noise(i * 3) * 1300;
      const ly = 24 + noise(i * 7 + 5) * 380;
      ground(lx, ly, 2 + noise(i) * 5, 2, i % 3 === 0 ? '#bd874a66' : '#3a343833');
    }
    // Courtyard low enclosing brick walls (west & east)
    box(-720, 430, 34, 440, 68, '#6e5245', '#9d8c78', '#423338');
    box(686, 430, 34, 440, 68, '#6e5245', '#9d8c78', '#423338');
    // Divided stone coping, old courses and drain slots on the courtyard returns.
    for (const x of [-720, 686]) {
      const view = g.getTransform();
      if (view.e + (x + 200) * view.a < 0 || view.e + (x - 10) * view.a > width) continue;
      for (let y = -10; y < 430; y += 40) {
        ground(x, y, 34, 38, '#8e7d6e', 68);
        ground(x + 2, y, 30, 35, '#af9e84', 68);
        ground(x, y, 2, 38, '#e4cba4', 68);
      }
      g.save();
      g.translate(x, 0);
      g.transform(.36, .62, 0, 1, 0, 0);
      rect(-10, -67, 440, 7, '#2d2733');
      for (let j = 0; j < 6; j++) {
        const top = -60 + j * 10;
        rect(-10, top, 440, 1, '#896856');
        for (let y = j % 2 * 17; y < 430; y += 34) rect(y, top, 2, 10, '#2f2831');
      }
      for (const y of [42, 182, 322]) {
        rect(y, -49, 48, 24, '#2d2730');
        for (let i = 0; i < 4; i++) rect(y + 5 + i * 11, -48, 5, 23, '#8e7662');
        rect(y - 3, -25, 54, 3, '#bc997b');
      }
      g.restore();
    }
    // North boundary wall behind apartments
    ground(-920, -240, 1900, 240, '#2a2d3a55');

    // Distant residential skyline silhouettes behind Chen's three buildings
    for (let j = -5; j <= 5; j++) {
      const bx = j * 210 + 40;
      const bh = 250 + Math.floor(noise(j + 13) * 3) * 65;
      box(bx - 60, -210, 180, 80, bh, '#5a5f6c', '#747278', '#3c404b');
      for(let row=0;row<5;row++) for(let col=0;col<5;col++) {
        const x=bx-125+col*34,y=-155-row*49;
        rect(x,y,21,26,'#393f4b');
        rect(x+2,y+2,16,20,sky.night>.4 && noise(j*7+row*3+col)>.57?'#efbd7a':'#717a86');
        rect(x+9,y,2,24,'#424753');
      }
      rect(bx - 60 + 0.36 * -210, -210 * 0.62 - bh, 180, bh, '#232c4244');
    }

    // Recessed service alleys. Everything stays north of the walkable apron.
    for (const [i, b] of RESIDENTIAL_BUILDINGS.entries()) {
      const x = b.centerX + b.width / 2;
      const next = RESIDENTIAL_BUILDINGS[i + 1] ?? RESIDENTIAL_KIOSK;
      const span = next.centerX - next.width / 2 - x;
      ground(x, -156, span, 156, '#292337a8');
      box(x, -94, span, 5, 76, '#50474a', '#97806b');
      for (let j = 0; j < 5; j++) {
        const u = x - 34 + j * 13;
        rect(u, -116, 11, 31, '#252938');
        rect(u + 1, -115, 9, 28, j === i + 2 ? '#c38d60' : '#535762');
        rect(u, -101, 11, 2, '#35343b');
      }
      for (let n = 0; n < 4; n++) {
        box(x, -80 + n * 9, span, 9, 4, '#362e33', '#746a63', '#39343b', 12 - n * 4);
      }
      ground(x, -44, 10, 44, '#21182688');
      ground(x + 12, -42, 2, 42, '#eadcb32e');
      // The service lamp hangs from the cross wire, behind the front wall.
      const lamp = x + 18 + i * 3;
      line(x - 18, -84, lamp, -73, '#272332', 2);
      line(lamp, -73, x + span, -80, '#272332', 2);
      rect(lamp - 1, -74, 2, 10, '#282634');
      rect(lamp - 4, -64, 8, 7, sky.lightAlpha > .1 ? '#ffda86' : '#b2aaa0');
      rect(lamp - 7, -66, 14, 3, '#30494b');
      rect(lamp - 3, -68, 6, 2, '#52706e');
      if (sky.lightAlpha > .1) {
        halo(lamp, -60, 28, '#ffad5588');
        halo(lamp, -23, 21, '#ffb75566', .35);
      }
    }

    // Draw Chen's three self-built apartment buildings (1/2/3号楼)
    const buildingPalettes = [
      { wall: '#c7b8a0', trim: '#705848', side: '#56494c', accent: '#3e5e54' },
      { wall: '#d2c2a8', trim: '#6f4e42', side: '#4f4348', accent: '#8e4c36' },
      { wall: '#c2b6a4', trim: '#594e45', side: '#46414c', accent: '#3c556e' },
    ] as const;

    for (const [bi, b] of RESIDENTIAL_BUILDINGS.entries()) {
      const pal = buildingPalettes[bi];
      const left = b.centerX - b.width / 2;
      const h = b.floors * FLOOR_H + 14;
      const depth = 92;
      box(left, 0, b.width, depth, h, pal.wall, '#7d776f', pal.side);
      const face = bi % 2 === 0 ? materials.tile : materials.brick;
      if (face.naturalWidth) {
        g.save();
        g.beginPath();
        g.rect(left, -h, b.width, h);
        g.clip();
        g.globalAlpha = 0.28;
        g.drawImage(face, 0, 0, face.width, face.height, left, -h, b.width, h);
        g.restore();
      }
      // Wrap the same masonry around the west return in the building projection.
      g.save();
      g.translate(left, 0);
      g.transform(.36, .62, 0, 1, 0, 0);
      rect(-depth, -h, depth, h, pal.wall);
      if (face.naturalWidth) g.drawImage(face, -depth, -h, depth, h);
      rect(-depth, -h, depth, h, '#20182c87');
      for (let level = 1; level < b.floors; level++) {
        const top = -level * FLOOR_H - 44;
        rect(-67, top, 27, 27, '#201e29');
        rect(-65, top + 2, 22, 22, '#596372');
        rect(-54, top, 3, 26, '#282431');
        rect(-depth, top+44, depth, 4, '#443738');
      }
      rect(-15,-h,6,h,'#403939');
      rect(-13,-h,2,h,'#ab9d8c');
      g.restore();
      for (let j=0;j<4;j++) {
        rect(left,-h+9*j,b.width,9,['#30182688','#30182658','#30182629','#30182612'][j]);
      }
      rect(left,-14,b.width,14,'#69584d');
      rect(left,-15,b.width,2,'#eed9b1');
      // Parapet & rooftop water tank + railing
      box(left - 3, 2, b.width + 6, 8, 8, pal.trim, '#c8b698', '#3d363e', h);
      if (bi === 1) {
        box(left+105,-22,84,38,8,'#263741','#5c8796','#35424c',h);
        for(let j=0;j<16;j++) line(left+94+j*5,-h-54,left+98+j*5,-h-21,'#97bcc3',3);
        box(left+109,-49,88,14,15,'#ccd6d5','#f1e3ce','#586974',h+24);
        textAt('太阳能',left+134,-h-57,9,'#824036');
      } else {
        for(const dx of (bi ? [44] : [74,146])) {
          const x=left+dx, y=-h-21;
          rect(x-18,y-32,36,32,'#75858a');
          rect(x-14,y-32,9,32,'#c6d0ca');
          for(let j=0;j<4;j++) rect(x-18,y-30+j*9,36,2,'#43505a');
          g.beginPath(); g.ellipse(x,y-32,18,6,0,0,Math.PI*2);
          g.fillStyle='#cad3ca'; g.fill();
          rect(x-7,y-35,14,5,'#5a676a');
          line(x+15,y,x+22,y+10,'#343642',3);
        }
      }
      for (let r = 0; r < b.width - 16; r += 22) {
        rect(left + 8 + r, -h - 14, 2, 14, '#363238');
      }
      rect(left + 6, -h - 14, b.width - 12, 2, '#4a454d');
      if (bi === 2) {
        // Rooftop laundry line + potted plant for player's top-floor apartment
        line(left + 95, -h - 22, left + 185, -h - 22, '#2a2428', 1.4);
        for (let k = 0; k < 4; k++) {
          rect(left + 105 + k * 18, -h - 21, 11, 12, ['#d87a5e', '#f0e2c8', '#5b8aa2', '#e0b868'][k]);
        }
        drawProp(2, left + 195, -h - 2, 34, 32);
      }

      // Horizontal floor ledges + AC units + balconies + windows
      for (let fl = 1; fl < b.floors; fl++) {
        const fy = -fl * FLOOR_H;
        rect(left, fy, b.width, 4, '#594b4588');
        // Windows across each storey (4 bays; bay 2 on building3 top floor is player's room!)
        for (let col = 0; col < 3; col++) {
          const wx = left + 26 + col * 62;
          const wy = fy - 46;
          const isPlayerWindow = bi === 2 && fl === b.floors - 1 && col === 1;
          const winSeed = bi * 41 + fl * 17 + col * 7;
          const litProb = isPlayerWindow ? (renting ? 1 : 0) : noise(winSeed) > 0.32 ? 1 : 0;
          const litLevel = isPlayerWindow
            ? renting
              ? Math.max(sky.lightAlpha, sky.night * 0.95)
              : 0
            : litProb * Math.max(0, (sky.lightAlpha - 0.08) / 0.92);
          const cool = !isPlayerWindow && noise(winSeed + 3) > 0.72;

          rect(wx - 2, wy - 2, 42, 34, '#362b2d');
          if (litLevel > 0.05) {
            const glowColor = isPlayerWindow
              ? '#ffbe55'
              : cool
                ? '#8cd2eb'
                : '#ffb862';
            rect(wx, wy, 38, 30, mixColor('#283447', glowColor, litLevel));
            if (litLevel > 0.3) {
              rect(wx + 2, wy + 2, 10, 26, '#fff2c455');
              if (isPlayerWindow) {
                rect(wx + 14, wy + 18, 10, 12, '#7d442344');
              }
            }
          } else {
            rect(wx, wy, 38, 30, mixColor('#4a5f78', '#1b2438', sky.night));
            rect(wx + 2, wy + 2, 12, 24, '#ffffff14');
          }
          const fabric=['#477b70','#b6654a','#607aa0'][bi];
          const fold = 5 + Math.floor(noise(winSeed)*6);
          for (const dx of [0,38-fold]) {
            rect(wx+dx,wy,fold,30,fabric);
            rect(wx+dx+2,wy,2,30,'#ffe7bc66');
            rect(wx+dx+fold-2,wy,2,30,'#271c3155');
          }
          // Mullions & sill
          rect(wx + 18, wy, 2, 30, '#362b2d');
          rect(wx, wy + 14, 38, 2, '#362b2d');
          rect(wx - 3, wy + 30, 44, 3, '#a08c78');

          if (!bi) {
            for(let k=0;k<7;k++) rect(wx+k*6,wy-2,1.5,34,'#343235');
            for(const dy of [5,24]) rect(wx-2,wy+dy,42,2,'#474241');
          }
        }
        const bx=left+(bi===2?82:18);
        rect(bx-2,fy,121,9,'#35223956');
        box(bx,9,115,10,5,pal.trim,'#f4dfbe','#524449',-fy+4);
        if (bi===1) {
          line(bx,fy-35,bx+114,fy-33,'#443533',1);
          for(let k=0;k<4;k++){
            const x=bx+9+k*26;
            const color=['#eee0c4','#41607a','#d59145','#aa4744'][(k+fl)%4];
            rect(x,fy-34,15,23,color);
            rect(x-4,fy-33,23,7,color);
            rect(x+2,fy-28,2,16,'#38253144');
            rect(x+5,fy-34,5,3,'#483743');
          }
        } else if(bi===2) {
          for(let k=0;k<3;k++) drawProp(2,bx+16+k*38,fy,32,24+k*3);
        }
        for(let k=0;k<=10;k++) rect(bx+4+k*11,fy-17,2,17,'#312e33');
        rect(bx+2,fy-18,116,3,pal.accent);
        rect(bx+2,fy-18,116,1,'#edd5af');
        const acX=left+[195,fl%2?2:195,5][bi];
        rect(acX, fy - 24, 22, 15, '#c8c6bc');
        rect(acX + 2, fy - 22, 11, 11, '#444b52');
        rect(acX + 15, fy - 21, 5, 9, '#888a84');
        for(let j=0;j<4;j++) rect(acX+2,fy-21+j*3,11,1,'#a2a6a3');
        rect(acX,fy-9,23,3,'#21182788');
        line(acX+18,fy-24,acX+21,fy-38,'#665448',2);
      }

      for(const dx of [10,b.width-63]){
        rect(left+dx,-53,53,31,'#726050');
        rect(left+dx+2,-51,49,27,'#354144');
        // Different households behind the grilles: gathered curtains or bamboo blinds.
        const wx = left + dx;
        if (bi === 1 && dx === 10) {
          for (let j = 0; j < 6; j++) rect(wx + 2, -51 + j * 3, 49, 2, '#b48c5b');
          rect(wx + 44, -50, 1, 23, '#eed6a3');
        } else {
          const fabric = ['#a66b59', '#4b7974', '#57708a'][bi];
          for (const edge of [wx + 2, wx + 39]) {
            rect(edge, -51, 12, 27, fabric);
            rect(edge + 3, -51, 2, 26, '#fff4cb49');
            rect(edge, -36, 12, 2, '#c5a273');
          }
          rect(wx + 24, -51, 2, 27, '#1e2b34');
        }
        rect(wx - 2, -23, 57, 4, '#48362e88');
        rect(wx - 2, -24, 57, 2, '#e2c99d');
        for(let bar=0;bar<7;bar++) rect(left+dx+4+bar*7,-51,2,27,'#a49a85');
      }
      // Ground floor doorway & plaque
      const doorX = b.centerX - 24;
      rect(doorX - 4, DOOR_Y - 4, 56, sandboxScale.doorway + 4, '#3c2b26');
      rect(doorX, DOOR_Y, 48, sandboxScale.doorway, bi === 2 && renting ? '#6f4c36' : '#4a3d38');
      rect(doorX + 23, DOOR_Y, 2, sandboxScale.doorway, '#2a1f1e');
      if (bi!==1) for(const dx of [-14,52]){
        rect(doorX+dx,DOOR_Y,10,sandboxScale.doorway,'#a82c1d');
        [...(dx<0?'平安如意':'福满家门')].forEach((ch,i)=>textAt(ch,doorX+dx+5,DOOR_Y+13+i*15,9,'#ffd588'));
      }
      // Inset steel panels and paired pulls, inside the existing door opening.
      for (const dx of [2, 26]) {
        const u = doorX + dx;
        rect(u, -39, 20, 35, '#271f22');
        rect(u + 1, -38, 18, 33, ['#655245', '#475351', '#55484a'][bi]);
        rect(u + 2, -7, 17, 2, '#aa8d69');
        for (let j = 0; j < 3; j++) rect(u + 4, -17 + 3 * j, 12, 1, '#211e23');
        const pull = u + (dx === 2 ? 15 : 3);
        rect(pull, -34, 3, 11, '#2a2220');
        rect(pull, -33, 2, 9, '#d0ab67');
      }
      rect(doorX + 12, GLASS_Y - 2, 24, 16, '#241f22');
      if (bi === 1) {
        // Resident mailboxes and conduit to the left of the rental notice.
        rect(doorX - 19, -61, 2, 26, '#786556');
        rect(doorX - 30, -40, 24, 24, '#372e2a');
        for (let n = 0; n < 4; n++) {
          const u = doorX - 29 + n % 2 * 11;
          const v = -39 + Math.floor(n / 2) * 11;
          rect(u, v, 10, 10, '#587069');
          rect(u + 1, v + 2, 8, 2, '#242831');
          rect(u + 3, v + 6, 4, 2, '#f0d59c');
        }
        rect(doorX - 17, -37, 8, 5, '#fff1cd');
        rect(doorX - 12, -36, 2, 2, '#b9422a');
      }
      // Warm stairwell window above door
      if (sky.lightAlpha > 0.08) {
        rect(doorX + 14, GLASS_Y, 20, 12, `rgba(255, 206, 120, ${(0.25 + 0.65 * sky.lightAlpha).toFixed(2)})`);
      } else {
        rect(doorX + 14, GLASS_Y, 20, 12, '#3a4b5d');
      }
      // Building plaque
      rect(b.centerX - 58, PLAQUE_Y, 116, 15, '#2a1c17');
      rect(b.centerX - 56, PLAQUE_Y + 1, 112, 13, pal.accent);
      const plaqueText =
        bi === 1 ? '2号楼 · 陈姐招租' : bi === 2 ? (renting ? '3号楼 · 我的家' : '3号楼 · 顶楼空房') : '1号楼 · 老住户';
      textAt(plaqueText, b.centerX, PLAQUE_Y + 11, 11, '#fff3d0');

      // Stairwell sconce light & doorway steps
      ground(left,0,b.width,30,'#30202a66');
      g.save();
      g.translate(0, STEP_COUNT * STEP_RISE);
      for (let i = 0; i < STEP_COUNT; i++) {
        box(doorX - 16 + i * 4, 28 - i * 9, 80 - i * 8, 10, STEP_RISE,
          '#68564a', '#bca991', '#443e38', i * STEP_RISE);
      }
      g.restore();
      const planter=left+6;
      box(planter,12,56,12,11,'#955338','#532f25','#563830');
      for(let n=0;n<3;n++) drawProp(2,planter+12+n*16,-2,24,20+n*4);
      g.save();
      g.translate(left+b.width-37,7);
      shade(0,1,31,5,.55);
      drawBike(g,true,materials.parked,0,true);
      g.restore();
      rect(b.centerX - 4, LAMP_Y, 8, 3, '#ffd07c');
      // Subtle red rent notice paper on building2 when unrented
      if (bi === 1) {
        rect(doorX + 54, -42, 18, 22, '#f0d8a8');
        textAt('租', doorX + 63, -27, 11, '#9d2d20');
      }
      shade(b.centerX, 6, b.width * 0.72, 12, 0.45);
    }

    // Ma's convenience kiosk (马叔小卖部)
    {
      const k = RESIDENTIAL_KIOSK;
      const left = k.centerX - k.width / 2;
      const h = k.floors * FLOOR_H + 6;
      box(left, 0, k.width, 82, h, '#bfb29c', '#7a7066', '#4a4146');
      // The shop has a tiled return and a striped canvas hood below the sign.
      g.save();
      g.transform(.36,.62,0,1,left,0);
      if(materials.brick.naturalWidth) g.drawImage(materials.brick,-82,-h,82,h);
      rect(-82,-h,82,h,'#1b162a91');
      g.restore();
      box(left-3,3,k.width+6,10,5,'#794732','#d5a16a','#543c36',h);
      rect(left,-h,k.width,11,'#39253359');
      // Upper living floor window
      const uLit = Math.max(0, (sky.lightAlpha - 0.1) / 0.9);
      rect(k.centerX - 24, -108, 48, 30, '#362b2d');
      rect(
        k.centerX - 22,
        -106,
        44,
        26,
        uLit > 0.05 ? mixColor('#2e3c4f', '#ffb964', uLit) : mixColor('#4a5f78', '#1b2438', sky.night),
      );
      rect(k.centerX - 1, -106, 2, 26, '#362b2d');

      // Kiosk awning + fascia sign
      rect(left - 6, -74, k.width + 12, 24, '#2b201a');
      rect(left - 4, -72, k.width + 8, 20, '#386359');
      rect(left - 2, -70, k.width + 4, 1.5, '#f0d394');
      textAt('马 叔 小 卖 部', k.centerX, -57, 15, '#ffdf98');
      textAt('烟酒',left+15,-58,9);
      textAt('日杂',left+k.width-15,-58,9);
      for(let i=0;i<6;i++) rect(left+17+i*25,-106,3,28,'#4b3b35');
      drawProp(2,left+28,-78,36,30);
      drawProp(2,left+147,-78,39,33);
      // Awning stripes
      for (let sx = left - 6; sx < left + k.width + 4; sx += 16) {
        rect(sx, -50, 16, 10, (Math.floor((sx - left) / 16) % 2 === 0 ? '#a83c30' : '#eadec4'));
      }
      // Folded canvas hem, with the pickup sign on its own bracket.
      for (let j = 0; j < 12; j++) {
        const u = left - 6 + j * 16;
        rect(u + 1, -41, 14, 4, j % 2 ? '#c5aa88' : '#832c26');
        rect(u, -50, 16, 2, '#ffe9bd5c');
      }
      const tag = left + k.width + 7;
      rect(tag - 12, -86, 34, 3, '#342f32');
      rect(tag + 6, -84, 2, 9, '#453231');
      rect(tag, -77, 21, 54, '#352b29');
      rect(tag + 2, -75, 17, 50, kioskOpen ? '#ffda8a' : '#9a886d');
      [...'快递代收'].forEach((ch, j) => textAt(ch, tag + 10, -64 + j * 12, 10, '#873922'));
      if (kioskOpen && sky.lightAlpha > .1) halo(tag + 10, -48, 36, '#ffad494d');
      // Open counter window or shuttered roll-up door
      if (kioskOpen) {
        rect(left + 16, -40, k.width - 32, 34, '#2b201b');
        rect(
          left + 19,
          -37,
          k.width - 38,
          28,
          sky.lightAlpha > 0.1 ? '#ffca75cc' : '#4a3d31',
        );
        const goods=['#cf4532','#f6ca6c','#53835e','#f7e2bc','#4e84ab'];
        for(let tier=0;tier<3;tier++){
          const y=-30+tier*11;
          rect(left+18,y,141,2,'#b48a55');
          for(let col=0;col<17;col++){
            const x=left+20+col*8;
            const glass=col>10 || tier===2;
            const color=goods[(col*7+tier)%5];
            rect(x,y-7,6,7,glass?'#3b3324':color);
            if(glass) rect(x+2,y-9,3,3,'#6f3921');
            rect(x,y-5,6,3,glass?color:'#f8e9ac');
            rect(x+1,y-6,1,5,'#ffffff66');
          }
        }
        box(left+17,5,91,9,13,'#905533','#e2b67e','#4e3527');
        textAt('烟 酒 · 饮 料',left+64,0,9);
        box(left+114,10,53,26,23,'#c4d6d1','#e1edeb','#354347');
        ground(left+117,-13,46,18,'#468a9b',23);
        ground(left+139,-13,2,18,'#f2f5dd',23);
        rect(left+119,-12,40,14,'#377d99');
        textAt('冰 棒',left+139,-2,10);
      } else {
        rect(left + 16, -40, k.width - 32, 39, '#5e6569');
        for (let y = -36; y < -2; y += 5) rect(left + 18, y, k.width - 36, 1, '#3d4246');
        rect(k.centerX - 30, -24, 60, 15, '#2b1e19');
        textAt('已打烊', k.centerX, -13, 10, '#f2cc88');
      }
      // Small crate stacks & bicycle air pump outside kiosk
      if (materials.drinks.naturalWidth) g.drawImage(materials.drinks, left - 2, -16, 22, 18);
      if (materials.snacks.naturalWidth) g.drawImage(materials.snacks, left + k.width - 20, -16, 22, 18);
      // Leaning bicycle air pump (打气筒)
      line(left + 12, 2, left + 16, -24, '#b83226', 3);
      rect(left + 9, 1, 10, 3, '#2d292a');
      rect(left + 11, -26, 10, 2.5, '#2d292a');
      line(left+15,-15,left+3,-14,'#272024');
      line(left+3,-14,left+2,3,'#272024');
      for(const dx of [0,15]) box(left+80+dx,24,4,5,11,'#a23321','#ed6544');
      box(left+78,25,23,14,3,'#933124','#ec6042','#70291d',10);
      // Express pickup tag
      rect(left + 18, -50, 82, 12, '#222120d8');
      textAt('快递代收 · 2元', left + 59, -41, 8, '#ffdf9e');
      shade(k.centerX, 6, k.width * 0.72, 12, 0.45);
    }

    // Ground marks sit below feet. Keep the shortcut between the two alleys clear.
    g.save();
    g.transform(1, 0, .36, .62, 0, 0);
    for (const [x, y] of [[-353, 217], [304, 125], [172, 350]]) {
      g.fillStyle = '#3b3832';
      g.beginPath();
      g.arc(x, y, 16, 0, 2 * Math.PI);
      g.fill();
      g.strokeStyle = '#b09e80';
      g.lineWidth = 1.5;
      g.stroke();
      for (let k = -2; k <= 2; k++) {
        const length = 13 - k * k;
        line(x - length, y + k * 5, x + length, y + k * 5, '#746e60', 3);
      }
    }
    // A faded hopscotch court, chalk stub and a pebble on square five.
    g.translate(202, 276);
    g.rotate(-.19);
    g.globalAlpha = rain ? .34 : .72;
    for (const [i, [x, y]] of [[0,0],[-12,-22],[12,-22],[0,-44],[-12,-66],[12,-66],[0,-88]].entries()) {
      g.strokeStyle = i % 3 ? '#eee8c6' : '#eaa898';
      g.lineWidth = 1.6;
      g.strokeRect(x - 12, y - 11, 24, 22);
      textAt(String(i + 1), x, y + 5, 14, '#fff4d6');
    }
    rect(-21, -64, 6, 5, '#463d38');
    rect(-21, -65, 5, 3, '#b5a797');
    rect(19, 6, 8, 3, '#f7d6c4');
    g.restore();

    // Small clusters stay against façades or on the wall coping, outside the paths.
    const pot = (x: number, y: number, z: number, size: number, green = false) => {
      const u = projX(x, y), v = projY(y) - z;
      shade(u, v, size * .65, 4, .52);
      box(x - 7, y, 14, 10, 12, green ? '#548079' : '#ae5939', '#533831', '#583b32', z);
      box(x - 9, y, 18, 12, 3, green ? '#7fa295' : '#da8052', '#533b2d', '#704235', z + 10);
      rect(u + 4, v - 9, 2, 7, '#ffd59880');
      if (!green) {
        drawProp(2, u - 2, v - 14, size, size * .78);
        return;
      }
      g.save();
      g.translate(u, v - 12);
      g.scale(size / 40, size / 40);
      for (const [dx, dy, color] of [
        [-18,-17,'#346340'], [16,-19,'#315737'], [-7,-29,'#55783e'],
        [6,-26,'#7b983f'], [-16,-9,'#8da951'], [17,-10,'#537e3c'], [1,-18,'#739544'],
      ] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(dx / 2 - 7, dy / 2 + 4, dx, dy);
        g.quadraticCurveTo(dx / 2 + 7, dy / 2 - 5, 0, 0);
        g.fill();
      }
      g.restore();
    };
    const parcels = (x: number, y: number) => {
      shade(projX(x, y), projY(y), 22, 5, .6);
      for (const [dx, z, w, h] of [[0,0,28,14],[3,14,19,10]]) {
        box(x + dx, y, w, 15, h, '#b58150', '#dbac76', '#745136', z);
        ground(x + dx + 7, y - 15, 4, 15, '#eed8a9', z + h);
        rect(projX(x + dx, y) + 7, projY(y) - z - h, 4, h, '#dbb785');
        rect(projX(x + dx, y) + w - 7, projY(y) - z - h + 2, 6, 4, '#f4e3bc');
      }
    };
    for (const x of [-565, -285, -4, 296, 585]) {
      pot(x, 13, 0, 41, true);
      pot(x + 22, 18, 0, 24);
    }
    parcels(-244, 12);
    parcels(550, 13);
    // Repaired bench in the recess west of the kiosk, with a folded newspaper.
    for (const x of [323, 360]) {
      box(x, 16, 4, 14, 14, '#654432', '#b38c60', '#45322a');
      box(x, 3, 3, 3, 31, '#634938', '#c08b62');
    }
    for (const z of [17, 25]) box(319, 5, 49, 3, 6, '#965b39', '#d99c63', '#59392c', z);
    box(319, 17, 49, 15, 3, '#71432c', '#ce8d54', '#573323', 12);
    ground(347, 5, 14, 10, '#ece0bc', 16);
    for (const y of [7, 10, 12]) ground(349, y, 9, 1, '#71695b', 16);

    // Painted south return arch ground cues (walk back to Dongqiao Street)
    ground(-68, 376, 136, 38, '#5b4c4255');
    rect(projX(0, 395) - 54, projY(395) - 18, 108, 22, '#2b1d17dd');
    rect(projX(0, 395) - 52, projY(395) - 16, 104, 18, '#6a4636');
    textAt('↓ 返回东桥街  E', projX(0, 395), projY(395) - 3, 11, '#ffecc6');

    // Low foreground walls frame the south passage instead of a hard paving cutoff.
    for(const x of [-690,85]){
      box(x,455,605,25,32,'#735046','#ac8669','#583d38');
      for(let j=0;j<25;j++){
        const bx=x+24*j;
        ground(bx,430,1.5,25,'#775447',32);
        if(j%3===1 && j!==7 && j!==16) drawProp(2,projX(bx,446),projY(446)-28,60,42);
      }
    }
    for (const x of [-519, -302, 256, 476]) {
      pot(x, 448, 32, 43, true);
      pot(x + 20, 450, 32, 25);
    }
    // A pair of leafy trees behind the low wall frame the open gate.
    for (const x of [-412, 542]) {
      shade(projX(x, 430), projY(430), 61, 13, .5);
      drawProp(0, projX(x, 443), projY(443) - 28, 99, 106);
    }
  });
  // Pools follow the lamp bases and door lights, never the camera. Broken
  // horizontal bands leave the paving visible between reflected highlights.
  const pool = (u: number, v: number, radius: number, seed: number, source: 'lamp' | 'door' | 'shop') => {
    const lamp = source === 'lamp';
    const shop = source === 'shop';
    const drift = Math.round(noise(seed * 29) * 26 - 13);
    g.save();
    g.translate(Math.round(u) + drift, Math.round(v));
    g.scale(radius / 52, lamp ? 1.15 + noise(seed) * .35 : .64 + noise(seed) * .32);
    // Irregular shoreline, but the specular streak stays under the source.
    const lip = 3 + Math.round(noise(seed * 5) * 7);
    rect(-61, lip - 1, 7 + lip, 1, '#b1d3e675');
    rect(31, -lip - 4, lip * 2, 2, '#779cb55e');
    g.beginPath();
    g.moveTo(-51, 2);
    g.bezierCurveTo(-59, -lip, -17, -7, drift - 13, -13);
    g.bezierCurveTo(2, -18, 21, -lip, 42, -7);
    g.bezierCurveTo(69, 0, 30, 3, 24 + drift, lip);
    g.bezierCurveTo(0, 17, -13, 4, -34, 8);
    g.closePath();
    g.fillStyle = '#20354c69';
    g.fill();
    g.clip();
    rect(-54, -14, 108, 16, '#87b8d342');
    rect(-54, 2, 108, 7, '#547e9d42');
    const phase = nowMs * .004 + seed;
    for (let i = 0; i < 12; i++) {
      const y = i * 2 - 12;
      const wave = Math.round(Math.sin(phase + i * 2.3) * 3);
      rect(Math.floor(noise(seed + i) * 90) - 49 + wave, y, 4 + i % 7, 1, '#bfdaef68');
      if (sky.lightAlpha <= .04 || (!lamp && Math.abs(y) > 7)) continue;
      const x = wave - drift;
      const w = (lamp ? 4 : shop ? 18 : 8) + (i * 7 + seed) % 9;
      g.globalAlpha = sky.lightAlpha * (.55 + noise(i + seed) * .45);
      rect(x - w, y, w * 2, 2, shop ? '#47cbb075' : '#ff9a4059');
      if (lamp) {
        rect(x - w / 2, y, w, 1, '#ffe193ed');
      } else {
        rect(x - w, y, w - 2, 1, shop ? '#99eee6ad' : '#ffcb83ac');
        rect(x + 2, y, w - 2, 1, '#ffdd99a4');
      }
      g.globalAlpha = 1;
    }
    g.restore();
  };

  // Wet ground sheen when raining
  if (rain) {
    ground(-680, 12, 1360, 405, '#28456838');
    g.save();
    g.globalCompositeOperation = 'screen';
    for (let i = 0; i < 48; i++) {
      const rx = -620 + noise(i * 11) * 1240;
      const ry = 40 + noise(i * 17 + 3) * 330;
      const t = (nowMs * 0.0014 + noise(i + 7)) % 1;
      g.strokeStyle = '#cfeaff';
      g.lineWidth = 0.8;
      g.globalAlpha = (1 - t) * 0.55;
      g.beginPath();
      g.ellipse(projX(rx, ry), projY(ry), 2 + 7 * t, (2 + 7 * t) * 0.34, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  // Ambient multiply tint over static backdrop & buildings
  if (sky.ambientAlpha > 0.004) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = sky.ambientAlpha;
    g.fillStyle = mixColor(sky.tint, '#ffffff', rain ? 0.1 : 0);
    g.fillRect(-2000, -1000, 4000, 2000);
    g.restore();
  }

  // Ground warm light pools & emissive lit windows drawn AFTER ambient multiply
  if (sky.lightAlpha > 0.04) {
    g.save();
    for (const [bi, b] of RESIDENTIAL_BUILDINGS.entries()) {
      const left = b.centerX - b.width / 2;
      for (let fl = 1; fl < b.floors; fl++) {
        const fy = -fl * FLOOR_H;
        for (let col = 0; col < 3; col++) {
          const wx = left + 26 + col * 62;
          const wy = fy - 46;
          const isPlayerWindow = bi === 2 && fl === b.floors - 1 && col === 1;
          const winSeed = bi * 41 + fl * 17 + col * 7;
          const litProb = isPlayerWindow ? (renting ? 1 : 0) : noise(winSeed) > 0.32 ? 1 : 0;
          const litLevel = isPlayerWindow
            ? renting
              ? Math.max(sky.lightAlpha, sky.night * 0.95)
              : 0
            : litProb * Math.max(0, (sky.lightAlpha - 0.08) / 0.92);
          if (litLevel <= 0.12) continue;
          const cool = !isPlayerWindow && noise(winSeed + 3) > 0.72;
          const pane = isPlayerWindow ? '#ffd37a' : cool ? '#a8e4ff' : '#ffcf7d';
          g.globalAlpha = Math.min(0.95, litLevel * 0.95);
          // Screen light through the glass without painting over curtains or rails.
          g.globalCompositeOperation='screen';
          g.globalAlpha *= .38;
          rect(wx+8, wy, 22, 24, pane);
          rect(wx + 18, wy, 2, 30, '#362b2d');
          rect(wx, wy + 14, 38, 2, '#362b2d');
          if (isPlayerWindow) {
            rect(wx + 14, wy + 18, 10, 12, '#8e512c66');
          }
          g.globalCompositeOperation = 'screen';
          halo(wx + 19, wy + 15, isPlayerWindow ? 44 : 28, isPlayerWindow ? '#ffbe55cc' : cool ? '#7ecfff66' : '#ffae4888');
          g.globalCompositeOperation = 'source-over';
        }
      }
      // Stairwell glow & plaque accent
      g.globalAlpha = Math.min(0.95, sky.lightAlpha);
      rect(b.centerX - 10, GLASS_Y, 20, 12, '#ffd88a');
      rect(b.centerX - 4, LAMP_Y, 8, 3, '#ffe89c');
    }
    if (kioskOpen) {
      const k = RESIDENTIAL_KIOSK;
      g.globalAlpha = Math.min(0.92, sky.lightAlpha * 0.92);
      g.globalCompositeOperation = 'screen';
      halo(k.centerX, -22, 68, '#ffbe5599', 0.65);
      // Kiosk upstairs window
      g.globalCompositeOperation = 'source-over';
      rect(k.centerX - 22, -106, 44, 26, '#ffc870cc');
      rect(k.centerX - 1, -106, 2, 26, '#362b2d');
    }
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = sky.lightAlpha;
    for (const b of RESIDENTIAL_BUILDINGS) {
      halo(b.centerX, 16, 86, '#ffb45478', 0.45);
      halo(b.centerX, LAMP_Y + 1.5, 21, '#ffd080cc');
    }
    if (kioskOpen) {
      const sign=RESIDENTIAL_KIOSK.centerX;
      textAt('马 叔 小 卖 部', sign,-57,15,'#ffedbb');
      halo(sign,-60,85,'#ffbd6266',.24);
      halo(RESIDENTIAL_KIOSK.centerX, 22, 102, '#ffbc5e88', 0.5);
    }
    for (const [x,y] of lamps){
      halo(projX(x,y),projY(y),rain?123:105,'#ffbf64d8',rain?.53:.42);
    }
    g.restore();
  }

  // Keep weather and character motion outside the cached backdrop.
  if (rain) {
    for (const [i, [x, y]] of lamps.entries()) {
      pool(projX(x, y), projY(y) + 45, 58 - i * 5, 3 + i, 'lamp');
    }
    for (const [i, b] of RESIDENTIAL_BUILDINGS.entries()) {
      pool(b.centerX, 49 + i * 3, 31 + i * 6, 8 + i, 'door');
    }
    if (kioskOpen) pool(RESIDENTIAL_KIOSK.centerX, 45, 57, 15, 'shop');
  }
  if (sky.lightAlpha > .04) {
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = sky.lightAlpha;
    for (const [x, y] of lamps) {
      const u = projX(x, y), v = projY(y);
      halo(u, v + 8, 64, '#ffb95362', .34);
      if (rain) halo(u, v + 44, 37, '#ffa54b90', .68);
      // Sparse pixel glints in the light cone, with fixed world-space seeds.
      for (let i = 0; i < 12; i++) {
        const phase = (noise(x + i) + nowMs * (rain ? .0008 : .00014)) % 1;
        const dx = (noise(i * 17 + x) - .5) * 78;
        g.globalAlpha = sky.lightAlpha * .62 * Math.sin(phase * Math.PI);
        rect(Math.round(u + dx + phase * 5), Math.round(v - 88 + phase * 92), 1, rain ? 2 : 1, '#ffe3a8');
      }
      g.globalAlpha = sky.lightAlpha;
    }
    g.restore();
  }

  const paintNeighbor = (ctx: CanvasRenderingContext2D, n: ResidentialNeighborRender) => {
    if (!n.img.naturalWidth) return;
    const moving = n.spriteKey === 'elder' && n.activity.includes('太极');
    const { frame, column } = streetPose(n.img, n.facing, moving ? nowMs * 0.015 : 0, moving);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(moving ? Math.sin(nowMs * .0025) * 1.5 : 0, 0);
    ctx.scale(NEIGHBOR_SCALE, NEIGHBOR_SCALE);
    const paintGrip = params.drawNeighborUmbrella(n, column);
    ctx.drawImage(frame, -15 / NEIGHBOR_SCALE, -PERSON, 30 / NEIGHBOR_SCALE, PERSON);
    paintGrip?.();
    ctx.restore();
  };
  if (rain) {
    const wetFooting = (actor: { x: number; y: number; facing: Facing }, progress: number,
      paint: (ctx: CanvasRenderingContext2D) => void) => {
      const u = projX(actor.x, actor.y), v = projY(actor.y);
      if (progress > 0) {
        const pose = heldUmbrella(progress, actor.facing);
        shade(u + pose.tipX, v + 3, pose.radius * 1.65, 10, .48 * pose.fan);
      }
      params.reflectActor(g, u, v, 31, paint);
    };
    wetFooting(player, params.heroUmbrella, params.drawHeroReflection);
    for (const n of neighbors) {
      if (!n.sheltered) wetFooting(n, n.umbrellaProgress, ctx => paintNeighbor(ctx, n));
    }
  }

  // Y-sorted dynamic courtyard props, neighbors & player
  type Layer = { y: number; paint: () => void };
  const layers: Layer[] = [];

  for(const [x,y] of lamps) layers.push({y,paint:()=>{
    const u=projX(x,y), v=projY(y);
    shade(u,v,11,4,.5);
    rect(u-3,v-92,6,92,'#34373a');
    rect(u-2,v-88,1,85,'#ad9871');
    rect(u-6,v-11,12,11,'#393637');
    rect(u-9,v-102,18,14,'#322e2c');
    rect(u-6,v-100,12,10,sky.lightAlpha>.25?'#fff2ab':'#ddd2ad');
    rect(u-11,v-104,22,3,'#574938');
    if(sky.lightAlpha>.1) halo(u,v-95,34,'#ffb244bb');
  }});
  // Drying racks (晾衣杆)
  for (const [ri, cx] of [-260, 50].entries()) {
    const wy = 172;
    layers.push({
      y: wy,
      paint: () => {
        const u = projX(cx, wy);
        const v = projY(wy);
        shade(u, v, 48, 8, 0.42);
        // A wash pail under one line and a ventilated laundry basket under the other.
        const px = ri ? 17 : -20;
        box(cx + px - 9, wy + 6, 18, 12, 12, ri ? '#497e89' : '#b87e41', '#38393d', '#554338');
        rect(u + px - 8, v - 9, 18, 2, ri ? '#98c9ca' : '#edbd79');
        if (ri) {
          line(u + px - 7, v - 8, u + px, v - 16, '#d3cdc1', 1);
          line(u + px, v - 16, u + px + 9, v - 8, '#d3cdc1', 1);
        } else {
          rect(u + px - 6, v - 13, 11, 5, '#c9daca');
          for (let n = -5; n < 9; n += 4) rect(u + px + n, v - 5, 2, 6, '#704526');
        }
        // Galvanised uprights sit in two chipped concrete feet.
        for (const dx of [-36, 34]) {
          box(cx + dx - 4, wy + 4, 10, 8, 4, '#746d63', '#b8ab94', '#524e48');
          rect(u + dx, v - 49, 3, 48, '#43444a');
          rect(u + dx + 1, v - 49, 1, 45, '#b8c2bb');
          rect(u + dx - 1, v - 45, 5, 3, '#ad6941');
        }
        rect(u - 40, v - 49, 80, 4, '#444750');
        rect(u - 40, v - 49, 80, 1.5, '#cfcbc0');
        const colors = ri ? ['#6ca997','#f4dec1','#ce6376','#425d87'] :
          ['#df7255','#466f92','#f5e8cd','#e4af50'];
        for (let k = 0; k < 4; k++) {
          const sway = Math.sin(nowMs * 0.0022 + k * 1.1 + ri) * (rain ? 3 : 1.5);
          const kind = (k + ri) % 4;
          g.save();
          g.translate(u - 25 + k * 17, v - 46);
          g.transform(1, 0, sway / 26, 1, 0, 0);
          const cloth = colors[k];
          if (kind === 0 || kind === 3) {
            // Hanger, sleeves, ribbed collar, cuffs and pocket.
            line(0, -2, 0, 4, '#433d39', 1);
            line(-7, 7, 0, 3, '#463832', 1);
            line(0, 3, 7, 7, '#463832', 1);
            rect(-7, 6, 14, 17, '#553735');
            rect(-9, 7, 18, 7, cloth);
            rect(-6, 5, 12, 17, cloth);
            rect(-3, 5, 6, 2, '#553735');
            rect(-2, 7, 4, 1, '#fff2d9');
            rect(-9, 12, 3, 1, '#fff0c2');
            rect(6, 12, 3, 1, '#fff0c2');
            rect(-6, 10, 2, 12, '#38233544');
            rect(2, 10, 3, 3, '#fff0cc90');
            if (kind === 3) for (const y of [14, 17, 20]) rect(-6, y, 12, 1, '#fff2cf');
          } else if (kind === 1) {
            rect(-7, 1, 14, 9, cloth);
            rect(-7, 2, 14, 2, '#25284373');
            for (const x of [-7, 1]) {
              rect(x, 8, 6, 21, cloth);
              rect(x, 5, 1.5, 24, '#29203666');
              rect(x + 1, 26, 5, 2, '#adcadd');
              rect(x + 2, 5, 3, 2, '#fff1d940');
            }
          } else {
            rect(-7, 1, 14, 24, cloth);
            rect(-7, 2, 2, 23, '#623f483d');
            rect(2, 2, 2, 22, '#ffffff55');
            for (const y of [4, 20, 22]) rect(-7, y, 14, 1, '#678892');
            for (let x = -7; x < 7; x += 3) rect(x, 25, 1, 2, cloth);
          }
          if (kind === 1 || kind === 2)
            for (const x of [-5, 4]) rect(x, -4, 2, 7, '#da984f');
          g.restore();
        }
      },
    });
  }

  // E-bike charging shed (电动车棚)
  layers.push({
    y: 298,
    paint: () => {
      const x0 = -536;
      const wy = 296;
      const w = 136;
      const d = 52;
      const u = projX(x0, wy);
      const v = projY(wy);
      shade(u + w / 2, v, 86, 16, 0.45);
      // Charging rail and sockets on the back of the shelter, behind the bikes.
      rect(u - 5, v - 57, w, 23, '#263439');
      rect(u - 5, v - 54, w, 2, '#637979');
      for (let i = 0; i < 4; i++) {
        const x = u + 6 + i * 32;
        rect(x, v - 50, 16, 14, '#bec2ad');
        rect(x + 2, v - 48, 7, 5, '#23313a');
        rect(x + 11, v - 47, 3, 3, i === 1 ? '#545d61' : '#f3b54e');
        if (i === 1) continue;
        line(x + 5, v - 44, x + 3, v - 30, '#242431', 2);
        line(x + 3, v - 30, x + 12, v - 24, '#242431', 2);
      }
      // 4 parked bikes/e-bikes
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(u + 18 + i * 32, v - 8 - (i % 2) * 7);
        drawBike(g, i !== 1, materials.parked, 0, true);
        // Tiny charging LED glowing at dusk/night
        if (i !== 1) {
          rect(-4, -18, 3, 3, sky.lightAlpha > 0.2 ? (i === 0 ? '#55ff88' : '#ff5a44') : '#2c7d46');
          if (sky.lightAlpha > 0.2) {
            halo(-2, -16, 8, i === 0 ? '#55ff8888' : '#ff5a4488');
          }
        }
        g.restore();
      }
      // Steel frame posts
      for (const px of [u + 4, u + w - 8]) {
        rect(px, v - 56, 4, 56, '#394650');
      }
      // Slanted translucent blue shed roof
      g.save();
      g.transform(1, 0, 0.36, 0.62, x0 + 0.36 * (wy - d), 0.62 * (wy - d) - 56);
      rect(0, 0, w, d, '#3d6988cc');
      for (let s = 8; s < w; s += 14) rect(s, 0, 2, d, '#9ac9e566');
      rect(0, d - 3, w, 3, '#2c4152');
      g.restore();
      rect(u, v - 57, w, 5, '#273949');
      rect(u, v - 57, w, 1, '#95b5bd');
      for (const x of [u + 4, u + w - 8]) {
        rect(x, v - 18, 4, 14, '#d4a645');
        rect(x, v - 14, 4, 4, '#322c32');
      }
      textAt('电动车棚', u + w / 2 + 6, v - 61, 10, '#e8f4ff');
    },
  });

  // Elders' chess corner (老人下棋点)
  layers.push({
    y: 304,
    paint: () => {
      const cx = -90;
      const wy = 290;
      const u = projX(cx, wy);
      const v = projY(wy);
      // Courtyard shade tree
      shade(projX(cx - 38, wy - 20), projY(wy - 20), 68, 20, 0.5);
      drawProp(0, projX(cx - 38, wy - 20), projY(wy - 20), 116, 126);
      // Paired stone drums, with a recessed base under each polished seat.
      const oval = (x: number, y: number, a: number, b: number, color: string) => {
        g.beginPath();
        g.ellipse(u + x, v + y, a, b, 0, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
      };
      const stool = (x: number, y: number) => {
        oval(x - 2, y, 11, 4, '#30272c72');
        oval(x, y - 2, 8, 4, '#68645d');
        rect(u + x - 6, v + y - 13, 12, 11, '#878278');
        rect(u + x + 2, v + y - 11, 3, 8, '#afa998');
        oval(x, y - 11, 9, 5, '#59534e');
        oval(x, y - 13, 9, 5, '#cfc6b4');
        oval(x, y - 14, 7, 3, '#e7ddc6');
      };
      shade(u, v + 4, 48, 14, 0.55);
      stool(-30, -8);
      stool(30, -8);
      oval(0, 0, 13, 5, '#78736b');
      rect(u - 8, v - 22, 16, 22, '#736e67');
      rect(u + 1, v - 18, 6, 17, '#a59e8d');
      oval(0, -19, 28, 14, '#58544c');
      oval(0, -21, 28, 14, '#a19583');
      oval(0, -24, 28, 14, '#ded5be');
      // Inlaid board on the same ground plane as the paving, with an open river.
      g.save();
      g.translate(u, v - 24);
      g.transform(1, 0, .36, .62, 0, 0);
      rect(-15, -16, 30, 33, '#77462b');
      rect(-14, -15, 28, 30, '#eabf7b');
      const ink = '#775035';
      for (let y = -13.5; y <= 13.5; y += 3) line(-12, y, 12, y, ink, .65);
      for (let x = -12; x <= 12; x += 3) {
        line(x, -13.5, x, -1.5, ink, .6);
        line(x, 1.5, x, 13.5, ink, .6);
      }
      for (const side of [-1, 1]) {
        line(-3, side * 13.5, 3, side * 7.5, ink, .7);
        line(3, side * 13.5, -3, side * 7.5, ink, .7);
      }
      g.restore();
      for (const [x,y,red] of [[0,-13.5,0],[-9,-7.5,0],[9,-10.5,0],[6,1.5,0],
        [-6,1.5,1],[0,13.5,1],[9,7.5,1],[-12,7.5,1],[-3,-7.5,1]]) {
        const dx = x + .36 * y, dy = .62 * y - 24;
        oval(dx, dy, 2.2, 1.6, '#63361f');
        oval(dx, dy - 1, 2.1, 1.5, '#fff1bf');
        oval(dx, dy - 1, 1.3, 1, red ? '#c42f21' : '#202431');
      }
      // Enamel tea mug and a transistor radio with dial and aerial.
      rect(u - 26, v - 28, 4, 5, '#38485c');
      rect(u - 24, v - 31, 6, 9, '#fff7dc');
      oval(-21, -31, 3.6, 2, '#365886');
      oval(-21, -31, 2.4, 1, '#966039');
      line(u + 23, v - 33, u + 28, v - 45, '#4c4945', 1);
      box(cx + 15, wy, 11, 5, 9, '#743d29', '#ad6740', '#533125', 24);
      rect(u + 16, v - 32, 9, 2, '#ffd892');
      for (let x = 16; x < 22; x += 2) rect(u + x, v - 29, 1, 4, '#291f24');
      oval(24, -27, 1.3, 1.3, '#d4b692');
      stool(-19, 15);
      stool(21, 15);
      textAt('下棋点', u, v - 42, 10, '#fff2cf');
    },
  });

  // Trash sorting station (垃圾分类站)
  layers.push({
    y: 298,
    paint: () => {
      const x0 = 372;
      const wy = 296;
      const w = 122;
      const u = projX(x0, wy);
      const v = projY(wy);
      shade(u + w / 2, v, 72, 12, 0.45);
      // Back shelter posts
      rect(u + 4, v - 44, 3, 44, '#3e4a52');
      rect(u + w - 7, v - 44, 3, 44, '#3e4a52');
      // 4 color-coded sorting bins
      const bins = [
        { body: '#2e6da8', lid: '#4a90d4', ch: '回' },
        { body: '#3c8552', lid: '#5bb474', ch: '厨' },
        { body: '#b03d34', lid: '#dc6052', ch: '害' },
        { body: '#5a6066', lid: '#838b92', ch: '他' },
      ];
      // Metal bins tuck under a corrugated awning. Front wheels and pedals
      // share a ground line, with the lids projecting toward the back wall.
      for (const [i, b] of bins.entries()) {
        const x = x0 + 12 + i * 26, bx = projX(x, wy);
        for (const dx of [1, 15]) rect(bx + dx, v - 5, 4, 6, '#26272b');
        box(x, wy, 20, 16, 25, b.body, b.lid, '#303842', 3);
        rect(bx + 2, v - 26, 2, 20, '#ffffff38');
        rect(bx + 17, v - 26, 2, 22, '#18213542');
        box(x - 1, wy + 1, 22, 18, 3, b.lid, b.lid, '#343b45', 27);
        ground(x + 4, wy - 12, 12, 7, '#21283070', 30);
        ground(x + 6, wy - 10, 8, 2, '#ffffff88', 30);
        rect(bx + 5, v - 28, 10, 3, '#303235');
        rect(bx + 6, v - 4, 8, 3, '#b6b6a7');
        rect(bx + 4, v - 22, 12, 13, '#15253565');
        textAt(b.ch, bx + 10, v - 12, 10, '#fff7e6');
      }
      box(x0 - 3, wy + 2, w + 6, 32, 11, '#305367', '#578096', '#203441', 41);
      for (let dx = 0; dx < w; dx += 9)
        ground(x0 + dx, wy - 30, 2, 32, rain ? '#c9ddeb' : '#89a9b6', 52);
      rect(u - 2, v - 51, w + 6, 1, '#b3d0ce');
      textAt('垃圾分类', u + w / 2, v - 42, 9, '#fff3cf');
      for (const dx of [12, 84]) {
        rect(u + dx, v - 40, 25, 2, sky.lightAlpha > .2 ? '#fff2bc' : '#bec6bd');
        if (sky.lightAlpha > .2) halo(u + dx + 12, v - 39, 28, '#ffe6a665', .58);
      }
      // Broom leaning against the end post.
      line(u + 4, v - 4, u - 3, v - 38, '#e3b775', 2);
      rect(u - 1, v - 10, 9, 9, '#bc874a');
      rect(u - 1, v - 9, 9, 2, '#994233');
    },
  });

  // Tracked building marker pin (Day-1 lodging -> 2号楼陈姐门厅)
  if (params.trackedTargetX !== undefined) {
    const tx = projX(params.trackedTargetX, 42);
    const ty = projY(42) - 82 + Math.sin(nowMs * 0.005) * 4;
    layers.push({
      y: 48,
      paint: () => {
        g.beginPath();
        g.moveTo(tx - 7, ty - 12);
        g.lineTo(tx + 7, ty - 12);
        g.lineTo(tx, ty);
        g.closePath();
        g.fillStyle = '#ffd068';
        g.fill();
        g.strokeStyle = '#3a2210';
        g.lineWidth = 1.5;
        g.stroke();
      },
    });
  }

  // Scheduled neighborhood NPCs (秦伯 / 周姨 / 马叔)
  for (const n of neighbors) {
    layers.push({
      y: n.y,
      paint: () => {
        const u = projX(n.x, n.y);
        const v = projY(n.y);
        // Prop next to Mei (folding vegetable prep table) or Qin (radio on stool)
        if (n.prop === 'prepTable') {
          rect(u + 14, v - 18, 28, 18, '#7a5a3f');
          rect(u + 12, v - 20, 32, 4, '#c7a474');
          rect(u + 18, v - 24, 10, 5, '#59a65e');
          rect(u + 30, v - 23, 8, 4, '#d65e46');
        } else if (n.prop === 'radio' && !rain) {
          rect(u + 16, v - 11, 10, 7, '#6b3a24');
          rect(u + 17, v - 9, 6, 3, '#e8d7aa');
        }
        g.save();
        g.translate(u, v);
        g.fillStyle = '#120e1888';
        g.beginPath();
        g.ellipse(0, 0, 11, 4, 0, 0, Math.PI * 2);
        g.fill();
        paintNeighbor(g, n);
        g.restore();
      },
    });
  }

  // Player
  layers.push({ y: player.y, paint: drawPlayer });
  layers.sort((a, b) => a.y - b.y);
  for (const l of layers) l.paint();

  // Neighbor proximity nameplates (using shared non-overlapping layout)
  const labelCandidates: Array<{ name: string; x: number; y: number }> = [];
  for (const n of neighbors) {
    if (Math.hypot(player.x - n.x, player.y - n.y) <= 135) {
      labelCandidates.push({
        name: `${n.name} · ${n.activity}`,
        x: projX(n.x, n.y),
        y: Math.min(
          actorLabelTop(projY(n.y), n.umbrellaProgress, NEIGHBOR_SCALE),
          actorLabelTop(projY(player.y), params.heroUmbrella, params.heroScale),
        ),
      });
    }
  }
  for (const lbl of layoutNearbyLabels(labelCandidates, projX(player.x, player.y))) {
    rect(lbl.x - lbl.width / 2, lbl.y, lbl.width, lbl.height, '#231812d0');
    textAt(lbl.name, lbl.x, lbl.y + 13, 11, '#fff0c8');
  }

  if (rain) paintRainCurtain(true);
  if (params.drawDoorNotice) params.drawDoorNotice();
}

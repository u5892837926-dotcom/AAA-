import type { Facing } from './streetMotion';
import type { InteriorRenderInput } from './interiorRenderer';
import { brush as b, bindStreet } from '../street';
import { figure } from './districtRenderer';
import { districtSigns, projectHD, roomGrid, zoomHD } from './districtLayout';
import type { RoomSceneRenderer } from './rooms/roomPrimitives';
import { renderHospitalRoom } from './rooms/hospitalScene';
import { renderBarRoom } from './rooms/barScene';
import { renderDeliveryHubRoom } from './rooms/deliveryHubScene';
import {
  renderCbdOfficeRoom,
  renderCityPlazaRoom,
  renderCommercialStreetRoom,
  renderDockSuburbRoom,
  renderIndustrialParkRoom,
  renderPoliceStationRoom,
  renderTrainingCenterRoom,
  renderUniversityTownRoom,
} from './rooms/businessRooms';
import {
  renderClubRoom,
  renderLowResidenceRoom,
  renderParkRoom,
  renderStadiumRoom,
  renderUpscaleResidenceRoom,
  renderWasteYardRoom,
} from './rooms/livingRooms';

export const ROOM_RENDERERS: Record<string, RoomSceneRenderer> = {
  hospital: renderHospitalRoom,
  bar: renderBarRoom,
  delivery_hub: renderDeliveryHubRoom,
  cbd_office: renderCbdOfficeRoom,
  police_station: renderPoliceStationRoom,
  university_town: renderUniversityTownRoom,
  industrial_park: renderIndustrialParkRoom,
  dock_suburb: renderDockSuburbRoom,
  commercial_street: renderCommercialStreetRoom,
  training_center: renderTrainingCenterRoom,
  city_plaza: renderCityPlazaRoom,
  club: renderClubRoom,
  waste_yard: renderWasteYardRoom,
  upscale_residence: renderUpscaleResidenceRoom,
  low_residence: renderLowResidenceRoom,
  park: renderParkRoom,
  stadium: renderStadiumRoom,
};

export function isSandboxRoom(id: string): boolean {
  return id in ROOM_RENDERERS;
}

const {
  rect,
  box,
  ground,
  plane,
  tile,
  prop,
  shade,
  textAt,
  line,
  stamp,
  halo,
  material: m,
} = b;
const X = roomGrid.x,
  Y = roomGrid.y;
const themes = {
  ...districtSigns,
  urban_village: ['幸福里 · 街坊大院', '便民小卖部', '街坊麻将', '#375d58'],
  old_town: ['福安茶楼', '老字号茶庄', '棋友雅座', '#873c27'],
  night_market: ['东桥 · 不夜食街', '老陈大排档', '夜宵外卖', '#992f24'],
};
export function roomCamera(
  width: number,
  height: number,
  x: number,
  y: number,
) {
  const [u, v] = projectHD(x, y, roomGrid);
  const followX = Math.max(0.25, 1 - width / 1950);
  const followY = Math.max(0.34, 1 - height / 1130);
  return {
    tx: width / 2 - 405 * zoomHD - (u - 405 * zoomHD) * followX,
    ty: height / 2 - 79 * zoomHD - (v - 142 * zoomHD) * followY,
  };
}
function lantern(u: number, v: number) {
  line(u, v - 46, u, v, '#443028', 1.5);
  rect(u - 7, v - 11, 14, 22, '#931c14');
  rect(u - 10, v - 7, 20, 14, '#d43e20');
  for (let i = -6; i <= 6; i += 4) rect(u + i, v - 9, 2, 18, '#ff8628');
  rect(u - 6, v - 12, 12, 2, '#f5b13a');
  rect(u - 6, v + 10, 12, 2, '#ffbe43');
  rect(u - 1, v + 12, 2, 12, '#dc4324');
  halo(u, v, 37, '#ff84287e');
}
export function renderDistrictRoom(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
) {
  const custom = ROOM_RENDERERS[f.interior.id];
  if (custom) {
    custom(f, tx, ty, wet);
    return;
  }
  const { ctx: g, interior: room, timeSec: t } = f;
  bindStreet(g, t, f.dayPhase, wet, true);
  const tea = room.id === 'old_town',
    market = room.id === 'night_market';
  const [title, left, right, color] = themes[room.id as keyof typeof themes];
  const night = f.dayPhase === 'night';
  g.save();
  g.translate(tx, ty);
  g.scale(zoomHD, zoomHD);
  g.imageSmoothingEnabled = false;
  rect(-1600, -1100, 4000, 2600, '#160f1a');
  g.save();
  g.filter = 'blur(8px)';
  stamp(m.alleys, -500, -500, 1800, 980);
  g.restore();
  rect(-1300, -900, 3400, 1800, night ? '#090813e7' : '#120e19d7');
  shade(394, 231, 660, 126, 0.92);
  box(8, 425, 632, 360, 19, '#341f1b', '#563a2c', '#251e24', -19);
  plane(tea ? m.wood : m.paving, 10, 65, 628, 360, tea ? 1.6 : 0.24);
  ground(10, 65, 628, 360, market ? '#63261350' : '#3c212039');
  for (let i = 0; i < 12; i++) ground(10 + 52 * i, 402, 51, 22, '#5433299c');
  ground(258, 385, 129, 38, '#432521');
  ground(260, 386, 125, 34, '#d59c5d');
  ground(267, 391, 111, 24, '#683b2b');
  textAt('出　口', 469, 254, 12, '#ffdeae');
  const wallY = 41;
  box(8, 66, 632, 22, 148, '#61342a', '#d49b64', '#452b23');
  if (tea && m.cafe.naturalWidth)
    g.drawImage(m.cafe, 0, 0, 1774, 445, 32, -106, 629, 147);
  else {
    tile(market ? m.brick : m.tile, 33, -106, 628, 146, 0.34);
    rect(32, -106, 630, 147, '#21162559');
    if (m.alleys.naturalWidth)
      g.drawImage(
        m.alleys,
        0,
        0,
        m.alleys.width * 0.25,
        m.alleys.height,
        265,
        -95,
        157,
        135,
      );
    for (const x of [32, 253, 421, 646]) {
      rect(x, -106, 14, 148, '#39251f');
      rect(x + 2, -106, 3, 148, '#c38448');
    }
  }
  for (const x of [8, 624]) {
    box(x, 425, 16, 360, 108, '#673c29', '#a77c56', '#502d24');
    g.save();
    g.transform(0.36, 0.62, 0, 1, x, 0);
    if (m.cafe.naturalWidth)
      g.drawImage(m.cafe, 68, 467, 1570, 404, 66, -108, 359, 108);
    rect(66, -108, 359, 108, '#160f21a1');
    for (let i = 0; i < 5; i++) rect(66 + i * 72, -108, 6, 108, '#66402e');
    g.restore();
    plane(m.wood, x, 65, 16, 360, 0.9, 108);
  }
  shade(340, wallY, 482, 47, 0.88);
  for (const [u, w, label] of [
    [145, 148, left],
    [345, 185, title],
    [539, 142, right],
  ] as const) {
    rect(u - w / 2 - 4, -94, w + 8, 42, '#301c1a');
    rect(u - w / 2, -91, w, 35, color);
    for (const v of [-90, -59]) rect(u - w / 2 + 2, v, w - 4, 1, '#ffc37b');
    textAt(label, u, -68, u === 345 ? 19 : 16, '#ffe8b3');
    halo(u, -71, 103, '#ff982537', 0.48);
  }
  if (market) {
    for (let k = 0; k < 33; k++) {
      const x = 45 + k * 18;
      rect(x, -121, 18, 20, k % 2 ? '#e2b483' : '#ba3f29');
      rect(x, -102, 18, 7, k % 2 ? '#fdcc9a' : '#e26944');
    }
    for (let i = 0; i < 6; i++) lantern(83 + 104 * i, -24);
  } else {
    for (const u of [94, 270, 447, 612]) {
      line(u, -123, u, -22, '#3a291e', 1.5);
      rect(u - 11, -24, 22, 6, '#d69750');
      rect(u - 8, -18, 16, 3, '#fff7b8');
      halo(u, -16, 55, '#ffad3dd6');
    }
    if (!tea && !districtSigns[room.id]) {
      line(48, -46, 633, -34, '#221c23');
      for (let i = 0; i < 8; i++) {
        const x = 75 + i * 71,
          y = -46 + i * 1.45;
        const fabric = ['#aa4035', '#d6a662', '#588088', '#e8e1c0'][i % 4];
        rect(x, y, 27, 8, fabric);
        rect(x + 5, y, 17, 21, fabric);
        rect(x + 6, y - 3, 2, 5, '#543628');
      }
    }
  }
  for (const u of [71, 464, 612]) prop(2, u, 57, 59, 64);
  const stock = (u:number, v:number, index:number) => {
    switch (room.id) {
      case 'hospital':
        rect(u,v-20,17,20,'#e4efed');
        rect(u,v-20,17,4,color);
        rect(u+7,v-13,3,9,'#b22d27');
        rect(u+4,v-10,9,3,'#b22d27');
        break;
      case 'delivery_hub': case 'industrial_park': case 'dock_suburb': case 'waste_yard':
        rect(u,v-16,20,16,'#af7748');
        rect(u+7,v-16,4,16,'#e4bd83');
        rect(u+12,v-14,7,5,'#f3efe2');
        break;
      case 'bar': case 'club':
        rect(u+4,v-19,11,19,index%2?'#864322':'#295742');
        rect(u+7,v-25,5,8,'#476346');
        rect(u+4,v-12,11,7,'#f6df91');
        break;
      case 'commercial_street':
        rect(u,v-20,18,19,index%2?color:'#d69c51');
        rect(u+4,v-23,10,4,'#462638');
        break;
      case 'park': case 'stadium': case 'upscale_residence':
        prop(2,u+10,v,24,23);
        break;
      default: b.books(u,v,2+index%3);
    }
  };
  // Low shelving and market stock in the strip behind the walkable floor.
  for (const x of [87, 436]) {
    box(x, 95, 114, 26, 24, '#542918', '#b47c43', '#41252b');
    if (m.cafe.naturalWidth)
      g.drawImage(m.cafe, 158, 547, 271, 121, x + 34, 36, 114, 23);
    for (let k = 0; k < 5; k++) {
      if (districtSigns[room.id]) stock(x+31+k*21,32,k);
      else if (tea) b.books(x + 31 + k * 21, 29, 2 + (k % 3));
      else stamp(k % 2 ? m.snacks : m.drinks, x + 26 + k * 22, 8, 22, 24);
    }
  }
  for (const x of [56, 620]) {
    for (let i = 0; i < 5; i++) {
      const u = x + 28 + i * 26,
        v = 73 + i * 44;
      if (i % 2 === 0) prop(2, u, v, 39, 50);
      else {
        b.carton(u, v, i);
        b.books(u - 6, v - 16, 2);
      }
    }
  }
  for (const [x, y, w, h] of [
    [51, 201, 176, 133],
    [385, 181, 192, 133],
    [255, 234, 104, 103],
  ]) {
    g.save();
    g.transform(1, 0, 0.36, 0.62, 0, 0);
    if (!market) stamp(m.rug, x, y, w, h);
    else {
      rect(x, y, w, h, '#2e181a61');
      rect(x, y, w, 2, '#db9954');
    }
    g.restore();
  }
  for (let j = 0; j < 620; j++)
    ground(
      15 + b.noise(j) * 600,
      82 + b.noise(j + 31) * 312,
      2 + b.noise(j + 6) * 7,
      1,
      j % 3 ? '#24152738' : '#fcd79844',
    );
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const u of [180, 360, 568]) halo(u, 92, 156, '#ffa84957', 0.54);
  if (!wet && !night)
    b.organicLobe(g, 432, 166, 172, 112, '#ffcb72', 0.44, 2, -0.6);
  g.restore();

  if (tea) {
    // A floor tea service on the mat leaves the route to the tea hotspot open.
    for (const x of [88, 183]) {
      ground(x, 249, 34, 38, '#412126');
      ground(x + 2, 250, 30, 34, '#ae5030');
      ground(x + 5, 253, 24, 28, '#ce8951');
    }
    box(126, 288, 51, 40, 4, '#4b251b', '#b88140', '#392224');
    ground(129, 251, 45, 34, '#623626', 4);
    for (let j = 0; j < 7; j++) ground(131, 252 + j * 5, 41, 1, '#a97443', 4);
    for (const a of [231, 245, 259]) b.cup(a, 170);
    b.ring(242, 154, 8, '#58271c', 4);
    b.ring(242, 152, 6, '#b45224', 4);
    b.ring(242, 146, 4, '#e6964b', 3);
    line(235, 153, 228, 147, '#b95d34', 3);
    b.ring(251, 153, 3, '#97402a', 1);
  }
  const layers: { y: number; paint: () => void }[] = [];
  for (const item of room.furniture) {
    const { kind } = item,
      x = item.x1 * X,
      y = item.y2 * Y,
      w = (item.x2 - item.x1) * X,
      d = (item.y2 - item.y1) * Y;
    const u = x + 0.36 * y,
      v = 0.62 * y;
    layers.push({
      y,
      paint: () => {
        shade(u + w * 0.45, v - 3, w * 0.86, d * 0.38, 0.86);
        const accent = color;
        if (kind === 'bench' || kind === 'sofa' || kind === 'booth') {
          const upholstery = kind === 'bench' ? '#945839' : accent;
          box(x,y-d+6,w,6,35,upholstery,'#dbba84','#503732');
          box(x,y,w,d,15,upholstery,'#d6ac78','#422e2a');
          for(let i=3;i<w-10;i+=25){
            box(x+i,y-1,Math.min(23,w-i-1),d-5,4,accent,'#dab88e','#573535',15);
          }
        } else if (kind === 'pond' || kind === 'fountain') {
          box(x,y,w,d,7,'#715b48','#b89d78');
          ground(x+4,y-d+4,w-8,d-8,'#317a84',8);
          for(let i=0;i<24;i++) ground(x+6+i*29%(w-23),y-6-i*11%(d-12),9,1,'#a5dbcb',9);
          if(kind==='fountain'){
            box(x+w/2-9,y-d/2,18,15,36,'#b4a99d','#ede0be');
            box(x+w/2-25,y-d/2+9,50,30,6,'#998774','#bce3df','#716759',34);
          }
        } else if(kind==='track'||kind==='stage'||kind==='scale'){
          box(x,y,w,d,6,'#4d3940',kind==='track'?'#ae5141':'#95694a');
          for(let i=1;i<6;i++)ground(x,y-d+i*d/6,w,1,'#f3d8ab',7);
          if(kind!=='track'){
            box(x+9,y-8,5,6,40,'#32323b','#71645b');
            rect(u-4,v-49,27,13,'#252931');
            textAt(kind==='scale'?'kg':'LIVE',u+9,v-39,8,'#ffb552');
          }
        } else if(kind==='lockers'||kind==='prison_bars'){
          box(x,y,w,d,56,'#32323a','#959998');
          for(let i=1;i<w-3;i+=kind==='lockers'?20:7){
            rect(u+i,v-54,kind==='lockers'?18:3,53,'#899da4');
            if(kind==='lockers') rect(u+i+3,v-38,6,3,'#293843');
          }
        } else if(kind==='machine'||kind==='atm'||kind==='jukebox'){
          box(x,y,w,d,47,accent,'#a9afb0','#383942');
          rect(u+5,v-43,w-10,24,'#172936');
          rect(u+9,v-40,w-18,17,'#72abb1');
          textAt(kind==='atm'?'ATM':kind==='jukebox'?'♫':right,u+w/2,v-27,10);
          for(let i=7;i<w-6;i+=9) rect(u+i,v-14,5,5,i%2?'#efba47':'#982424');
        } else if (kind === 'arcade') {
          for (let j = 0; j < 3; j++) {
            const a = x + 10 + 39 * j,
              p = a + 0.36 * y;
            box(a, y, 34, d - 9, 53, '#513033', '#bc643e', '#392631');
            rect(p + 2, v - 49, 30, 21, '#271b35');
            rect(p + 5, v - 46, 24, 16, ['#46868c', '#774787', '#96504a'][j]);
            textAt(['拳', '街', '王'][j], p + 17, v - 34, 12);
            rect(p, v - 26, 34, 5, '#efa040');
            rect(p + 6, v - 30, 3, 6, '#d93a24');
            rect(p + 2, v - 18, 30, 14, '#312537');
            halo(p + 15, v - 37, 21, '#8cc9ff47');
          }
        } else if (kind === 'mahjong' || kind === 'chess' || kind === 'table') {
          box(x, y, w, d, 18, '#733924', '#c18747', '#46252a');
          plane(m.wood, x, y - d, w, d, 0.65, 18);
          for (const dx of [5, w - 26]) b.cup(u + dx, v - 23);
          if (kind === 'mahjong') {
            ground(x + 19, y - d + 7, w - 39, d - 13, '#24654e', 19);
            for (let k = 0; k < 10; k++)
              for (const offset of [0, 26]) {
                const a = u + 15 + 7 * k + offset * 0.55;
                rect(a, v - 48 + offset * 0.63, 5, 5, '#ffe6b0');
                rect(
                  a,
                  v - 47 + offset * 0.63,
                  2,
                  2,
                  k % 3 ? '#274937' : '#982e2b',
                );
              }
          } else if (kind === 'chess') {
            ground(x + 31, y - d + 5, 68, d - 9, '#daa65e', 19);
            for (let j = 0; j < 9; j++)
              ground(x + 34 + 7 * j, y - d + 6, 1, d - 12, '#85452b', 19);
            for (let j = 0; j < 10; j++)
              ground(x + 34, y - d + 6 + j * 5.9, 57, 1, '#85452b', 19);
            for (let k = 0; k < 16; k++)
              b.ring(
                u + 22 + b.noise(k) * 53,
                v - 27 - b.noise(k + 9) * 23,
                2,
                k % 2 ? '#89271c' : '#34292a',
                3,
              );
          } else
            for (let j = 0; j < 3; j++) {
              const a = u + 12 + j * 32;
              b.ring(a, v - 38, 10, '#e5c288', 3);
              b.ring(a, v - 38, 6, '#ab4a20', 5);
              line(a - 8, v - 50, a + 8, v - 39, '#fee2ac', 1);
              b.cup(a - 9, v - 24);
              for (let k = 0; k < 9; k++) {
                const rise = (t * 14 + k * 3 + j * 5) % 27;
                g.save();
                g.globalAlpha = (1 - rise / 27) * 0.48;
                rect(
                  a + Math.sin(rise * 0.31 + j + t * 3) * 3,
                  v - 43 - rise,
                  3,
                  3,
                  '#ffe7c4',
                );
                g.restore();
              }
            }
          prop(4, u + w - 13, v + 2, 28, 30);
          prop(4, u + 6, v - 2, 28, 30);
        } else if (kind === 'crate') {
          stamp(m.drinks, u - 2, v - 62, 58, 62);
          stamp(m.snacks, u + 19, v - 40, 42, 40);
        } else {
          const h = kind === 'shelves' ? 55 : kind === 'desk' ? 19 : 24;
          box(x, y, w, d, h, '#663222', '#a76a44', '#402225');
          tile(m.wood, u, v - h, w, h, 0.76);
          plane(m.wood, x, y - d, w, d, 0.9, h);
          if (kind === 'shelves' && districtSigns[room.id]) {
            for(const offset of [0,25]) {
              rect(u+2,v-26-offset,w-4,22,'#36251f');
              for(let k=4;k<w-18;k+=23) stock(u+k,v-4-offset,k);
            }
          } else if (kind === 'shelves') {
            if (m.cafe.naturalWidth)
              g.drawImage(m.cafe, 1010, 456, 604, 297, u, v - h, w, h);
            for (let j = 0; j < 4; j++)
              stamp(
                j % 2 ? m.drinks : m.snacks,
                u + 35 * j,
                v - h - 36,
                38,
                36,
              );
          } else if (kind === 'desk') {
            for (let j = 0; j < 4; j++) b.books(u + 18 * j, v - h - 7, 2 + j);
            prop(2, u + w - 18, v - h - 5, 32, 36);
          } else {
            b.counter(u, v - h, w);
            rect(u + 12, v - h + 3, w - 24, 17, color);
            textAt(item.x1 < 50 ? left : right, u + w / 2, v - h + 16, 12);
            if (market) {
              for (const a of [u, u + w - 6]) rect(a, v - 95, 4, 73, '#694330');
              stamp(m.snacks, u + 52, v - 71, 49, 40);
              stamp(m.drinks, u + 108, v - 68, 41, 37);
              for (let j = 0; j < 12; j++)
                rect(
                  u + (j * w) / 12,
                  v - 98,
                  w / 12 + 0.3,
                  14,
                  j % 2 ? '#e7cca1' : '#bb4730',
                );
              halo(u + w / 2, v - 76, 76, '#ffbd465b');
            }
          }
        }
      },
    });
  }
  const draw = (
    path: string,
    i: number,
    x: number,
    y: number,
    facing: Facing,
    moving: boolean,
  ) => {
    const p = figure(path, i, x * X, y * Y, facing, moving, t);
    if (i===0 && f.hero.stride!==undefined) p.stride=f.hero.stride/zoomHD;
    layers.push({ y: p.y, paint: () => b.person(p, i - 1) });
  };
  draw(
    'hero/' +
      (f.hero.wealthTier >= 3
        ? 'tycoon'
        : f.hero.wealthTier >= 2
          ? 'entrepreneur'
          : f.hero.originId),
    0,
    f.hero.x,
    f.hero.y,
    f.hero.facing,
    f.hero.isMoving,
  );
  for (const [i, n] of f.npcs.entries())
    draw('npcs/' + n.npc.id, i + 1, n.x, n.y, n.facing, false);
  for (const l of layers.sort((a, d) => a.y - d.y)) l.paint();
  g.save();
  g.globalCompositeOperation = 'multiply';
  rect(
    -1000,
    -500,
    2800,
    1500,
    night ? '#be8f94' : wet ? '#d7d4d6' : '#fff5e6',
  );
  g.globalCompositeOperation = 'screen';
  for (const x of [168, 508]) halo(x, 63, 148, '#ffb04b36', 0.66);
  g.restore();
  if (night || market) {
    g.save();
    g.globalCompositeOperation = 'screen';
    for (const u of [125, 335, 520]) {
      halo(u, 55, 113, '#ff973740', 0.66);
      halo(u, -20, 45, '#ffc35363');
    }
    if (market)
      for (let i = 0; i < 6; i++) halo(83 + 104 * i, -24, 29, '#ffae48cd');
    g.restore();
  }
  if (f.walkDest) {
    const [x, y] = projectHD(...f.walkDest, roomGrid);
    b.ring(x / zoomHD, y / zoomHD, 7, '#ffdfab');
  }
  g.restore();
  b.focus();
}

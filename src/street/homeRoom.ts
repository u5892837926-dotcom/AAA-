import { mixColor, type SkyState } from '../engine/cityClock';
import { expand, type Box } from '../engine/streetMotion';
import type { FurnitureTier } from '../types/game';
import type { HomeStationId } from './streetBridge';

export interface HomeVisualLevels {
  bedLevel: FurnitureTier;
  deskLevel: FurnitureTier;
  applianceLevel: FurnitureTier;
}

// Solid furniture footprints using the exact cafeBounds coordinate system (-378..378, 12..548)
export const HOME_SOLIDS: Box[] = [
  expand({ x0: -355, x1: -185, y0: 45, y1: 205 }, 10, 8), // bed
  expand({ x0: -135, x1: -25, y0: 20, y1: 95 }, 8, 8), // wardrobe + save diary
  expand({ x0: 145, x1: 345, y0: 32, y1: 148 }, 10, 8), // desk
  expand({ x0: -355, x1: -195, y0: 265, y1: 395 }, 10, 8), // kitchen
  expand({ x0: 185, x1: 360, y0: 255, y1: 425 }, 10, 8), // bathroom
];

export function resolveHomeStation(x: number, y: number): HomeStationId | null {
  if (x <= -140 && y <= 235) return 'bed';
  if (x >= -155 && x <= 25 && y <= 135) return 'wardrobe';
  if (x >= 100 && y <= 195) return 'desk';
  if (x <= -140 && y >= 235 && y <= 440) return 'kitchen';
  if (x >= 140 && y >= 220 && y <= 455) return 'bathroom';
  return null;
}

export function drawHomeRoom(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  nowMs: number;
  sky: SkyState;
  rain: boolean;
  levels: HomeVisualLevels;
  playerY: number;
  nearStation: HomeStationId | null;
  wood: HTMLImageElement;
  rug: HTMLImageElement;
  drawPlayer: () => void;
}): void {
  const { ctx: g, sky, rain, levels, playerY, nearStation, wood, rug, drawPlayer } = params;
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
    side = '#5b3f30',
    z = 0,
  ) => {
    g.save();
    g.translate(x + 0.36 * y, 0.62 * y - z);
    g.save();
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    rect(-d, -h, d, h, side);
    g.restore();
    rect(0, -h, w, h, front);
    rect(0, -1, w, 1, '#26141955');
    g.restore();
    ground(x, y - d, w, d, top, z + h);
  };
  const halo = (x: number, y: number, r: number, color: string) => {
    g.save();
    const base = color.slice(0, 7);
    const alpha = color.length === 9 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
    const at = (f: number) =>
      base +
      Math.round(Math.max(0, Math.min(1, alpha * f)) * 255)
        .toString(16)
        .padStart(2, '0');
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, at(1));
    grad.addColorStop(0.45, at(0.4));
    grad.addColorStop(1, base + '00');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  };
  const textAt = (t: string, x: number, y: number, size = 11, color = '#fff5d8') => {
    g.fillStyle = color;
    g.font = size + 'px "Fusion Pixel 12px Proportional zh_hans",sans-serif';
    g.textAlign = 'center';
    g.fillText(t, x, y);
  };
  const tag = (label: string, x: number, y: number, active: boolean) => {
    const w = label.length * 11 + 22;
    rect(x - w / 2, y - 13, w, 16, active ? '#3a2214f0' : '#1b1414cc');
    if (active) {
      g.strokeStyle = '#ffcf73';
      g.lineWidth = 1;
      g.strokeRect(x - w / 2, y - 13, w, 16);
    }
    textAt(label, x, y - 1, 10, active ? '#ffd878' : '#efe3c6');
  };

  // Dark outer backdrop matching cafeShell
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = mixColor('#141118', '#090b16', sky.night);
  g.fillRect(0, 0, params.width, params.height);
  g.restore();

  // Floor slab (exact cafeBounds dimensions)
  box(-412, 558, 824, 558, 20, '#3a251f', '#6b4a36', '#1e1620', -20);
  g.save();
  g.transform(1, 0, 0.36, 0.62, 0, 0);
  if (wood.naturalWidth) {
    const pat = g.createPattern(wood, 'repeat');
    if (pat) {
      pat.setTransform(new DOMMatrix().scale(1.8));
      g.fillStyle = pat;
      g.fillRect(-402, 0, 804, 554);
    }
  } else {
    rect(-402, 0, 804, 554, '#8d6446');
  }
  rect(-402, 0, 804, 554, '#361c1522');
  // Subtle bathroom cement/tile floor zone
  rect(180, 250, 215, 200, levels.applianceLevel >= 3 ? '#dce6e8cc' : levels.applianceLevel === 2 ? '#c4ccd0cc' : '#858886bb');
  if (levels.applianceLevel >= 2) {
    for (let tx = 180; tx < 395; tx += 22) rect(tx, 250, 1, 200, '#5f748044');
    for (let ty = 250; ty < 450; ty += 22) rect(180, ty, 215, 1, '#5f748044');
  }
  // Rug grows richer with bed tier
  if (levels.bedLevel >= 2) {
    if (rug.naturalWidth) g.drawImage(rug, -345, 210, 205, 92);
    rect(-345, 210, 205, 92, levels.bedLevel === 3 ? '#8c3d3240' : '#4a6b5e35');
  }
  if (levels.bedLevel === 3 && rug.naturalWidth) {
    g.drawImage(rug, -85, 195, 180, 165);
    rect(-85, 195, 180, 165, '#c48d4e2a');
  }
  g.restore();

  // Back plaster wall + side walls
  box(-412, 0, 824, 20, 196, '#d9cbb4', '#a89278', '#685143');
  rect(-402, -196, 804, 34, '#e5d9c4');
  rect(-402, -8, 804, 8, '#6e4e38'); // baseboard
  // Side walls
  for (const sx of [-412, 396]) {
    box(sx, 558, 16, 558, 118, '#7a5943', '#d4be9e', '#584138');
  }
  // Framed rooftop window on north wall (center-right above desk/aisle)
  const winX = 28;
  const winY = -152;
  const winW = 104;
  const winH = 82;
  rect(winX - 4, winY - 4, winW + 8, winH + 8, '#4a3225');
  const skyPane = mixColor('#8eb6d8', '#152242', sky.night);
  rect(winX, winY, winW, winH, skyPane);
  if (sky.night > 0.35) {
    rect(winX + 18, winY + 18, 2, 2, '#fff5cc');
    rect(winX + 74, winY + 14, 2, 2, '#fff5cc');
    rect(winX + 62, winY + 40, 2, 2, '#fff5cc');
    rect(winX + 10, winY + 56, 84, 26, '#2b3348');
    rect(winX + 24, winY + 62, 6, 8, '#ffbe66');
    rect(winX + 54, winY + 66, 6, 8, '#ffbe66');
  } else {
    rect(winX + 10, winY + 58, 84, 24, '#8b999c');
  }
  if (rain) {
    g.strokeStyle = '#d4ebff88';
    g.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      const rx = winX + ((i * 7 + params.nowMs * 0.02) % winW);
      const ry = winY + ((i * 19 + params.nowMs * 0.14) % winH);
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx - 2, Math.min(winY + winH, ry + 10));
      g.stroke();
    }
  }
  rect(winX + winW / 2 - 1, winY, 2, winH, '#4a3225');
  rect(winX, winY + winH / 2 - 1, winW, 2, '#4a3225');
  rect(winX - 6, winY + winH, winW + 12, 4, '#b89f82');

  const oval=(x:number,y:number,w:number,h:number,color:string)=>{
    g.fillStyle=color;
    g.beginPath();
    g.ellipse(x,y,w,h,0,0,Math.PI*2);
    g.fill();
  };

  function path(color:string, width:number, ...points:number[]){
    g.beginPath();
    g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    if(width){g.strokeStyle=color;g.lineWidth=width;g.stroke()}
    else {g.fillStyle=color;g.closePath();g.fill()}
  }
  function pot(x:number,y:number){
    rect(x-8,y-14,16,14,'#a64d32')
    rect(x-10,y-15,20,4,'#e49261')
    for(const dx of [-9,0,9]){
      path('#234b3c',2,x,y-14,x+dx,y-25)
      oval(x+dx,y-25-(dx?0:5),5,8,dx>0?'#52744b':'#719054')
    }
  }
  function mug(x:number,y:number,glass=false){
    if(!glass){
      oval(x+7,y-6,5,6,'#efe1bb')
      oval(x+7,y-6,3,4,'#735449')
    }
    rect(x-6,y-14,12,14,glass?'#c3e6eca8':'#ecbb65')
    oval(x,y-14,6,3,'#ffefda')
    oval(x,y-14,4,2,glass?'#99becc':'#623628')
    rect(x-4,y-11,2,9,'#fffdeb')
    if(glass)rect(x-6,y-7,12,2,'#b9efff')
  }
  if(levels.deskLevel>=2)pot(111,-68)
  // Paper travel print, pinholes and a round enamel clock.
  g.save();
  g.translate(46,0);
  rect(-296,-106,65,83,'#62422e33');
  rect(-299,-109,64,82,'#f5e4bd');
  rect(-293,-103,52,50,'#8da9a4');
  oval(-256,-90,9,9,'#da6338');
  for(let j=0;j<52;j++){
    const h=17+Math.sin(j*.13)*8+Math.cos(j*.32)*4;
    rect(-293+j,-53-h,1,h,'#3c655a');
  }
  textAt('东 桥 印 象',-267,-36,10,'#833524');
  for(const x of [-294,-240]) oval(x,-105,2,2,'#70402d');
  g.restore();
  oval(193,-52,25,25,'#623e2d');
  oval(193,-52,21,21,'#fff2cd');
  for(let i=0;i<12;i++) oval(193+17*Math.sin(i*Math.PI/6),-52+17*Math.cos(i*Math.PI/6),1,1,'#573a29');
  g.strokeStyle='#432c21';
  g.lineWidth=2.5;
  g.beginPath();g.moveTo(182,-58);g.lineTo(193,-52);g.lineTo(199,-66);g.stroke();
  oval(193,-52,2,2,'#b84223');
  // Top-floor wall-mounted AC unit (appliance Lv.3!)
  if (levels.applianceLevel === 3) {
    rect(-250, -162, 86, 26, '#f0eee8');
    rect(-246, -142, 78, 4, '#a8b0b5');
    rect(-176, -156, 5, 5, '#4ee07a');
  }
  // Framed art print & wall shelf on Lv.3 bed / desk
  if (levels.bedLevel === 3) {
    rect(-330, -142, 48, 38, '#3f281b');
    rect(-326, -138, 40, 30, '#e8cfa6');
    rect(-322, -124, 32, 12, '#6f8e7e');
    rect(-302, -134, 10, 10, '#df9352');
  }
  if (levels.deskLevel === 3) {
    box(155, -2, 180, 16, 8, '#5a3a28', '#8a5d40', '#3f281d', 98);
    for (let k = 0; k < 9; k++) {
      rect(168 + k * 14, -128 - (k % 3) * 4, 10, 22 + (k % 3) * 4, ['#8c3c30', '#3c6258', '#c88d3a', '#48526e'][k % 4]);
    }
  }
  // Hanging warm ceiling light fixture
  rect(-4, -196, 3, 52, '#3d302a');
  g.fillStyle = '#c47b3a';
  g.beginPath();
  g.arc(-2, -134, 16, Math.PI, Math.PI * 2);
  g.fill();
  rect(-10, -134, 16, 5, '#fff4b8');
  halo(-2, -126, 95, '#ffca6e55');

  // South exit mat
  ground(-56, 526, 112, 26, '#8a523e');
  ground(-50, 530, 100, 18, '#5d3228');

  // Y-sorted room furniture stations
  type Layer = { y: number; paint: () => void };
  const layers: Layer[] = [];

  // 1. BED (top-left) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 205,
    paint: () => {
      const b = levels.bedLevel;
      const w = b === 3 ? 168 : b === 2 ? 152 : 138;
      const d = b === 3 ? 132 : b === 2 ? 120 : 108;
      const frame = b === 3 ? '#5e3c2c' : b === 2 ? '#8f5f3c' : '#6c747a';
      const blanket = b === 3 ? '#d8825a' : b === 2 ? '#5d8a74' : '#6e849e';
      box(-352, 198, w, d, b === 3 ? 28 : 22, frame, '#f0eadb', '#3f302c');
      // Headboard
      box(-352, 198 - d + 12, w, 12, b === 3 ? 58 : b === 2 ? 44 : 28, b === 3 ? '#a07258' : frame, frame, '#3f302c');
      const z = b === 3 ? 28 : 22;
      const seam = 198-d+44;
      box(-350,198,w-4,d-14,6,'#c7aa8e','#f7e8cf','#b89779',z);
      box(-349,199,w-6,d-43,9,'#493d42',blanket,'#433443',z+5);

      // Quilt folds in the plane of the mattress.
      g.save()
      g.transform(1,0,.36,.62,-349+.36*seam,.62*seam-z-14)
      const drop=d-45
      for(let i=5;i<w-20;i+=23){
        path('#3c233345',0,i,drop,i+8,drop*.3,i+5,drop)
        path('#fff3c660',2,i+5,drop-1,i+9,drop*.48)
      }
      if(b>1){
        for(let i=12;i<drop;i+=15)rect(0,i,w-6,2,'#fff4c544')
        rect(0,drop-10,w-6,4,'#f9d295')
      }
      if(b===3)for(let row=0;row<3;row++)for(let col=0;col<6;col++){
        const x=13+col*25+row%2*9,y=20+row*22
        path('#fff1bd',0,x-7,y,x,y-9,x+7,y,x,y+9)
        oval(x,y,3,4,'#963e32')
      }
      g.restore()
      for(const x of [-349,-367+w])rect(x+.36*198,113,12,12,'#483025')
      const hy=198-d+12
      for(let x=8;x<w-10;x+=18) rect(-352+x+.36*hy,.62*hy-(b===3?54:b===2?42:28),9,b===3?19:b===2?12:5,'#f3c79177')
      box(-350,seam+9,w-5,12,4,'#ab8b67','#f1d8ae','#664639',z+14);
      for(const x of (b===3?[-337,-268]:[-352+w/2-29])){
        box(x,seam-3,58,23,8,'#d4bfa6','#fff6df','#c7ac92',z+6);
        ground(x+4,seam-23,50,17,'#fffcf2',z+15);
        ground(x+9,seam-24,2,19,'#dcc194',z+15);
      }

      // A pair left askew, soft soles and striped straps.
      for(const x of [-239,-215]){
        const y=x===-239?140:145
        oval(x,y+3,9,13,'#301b24a0')
        oval(x,y,8,13,'#eee0bc')
        oval(x,y-4,9,7,b===3?'#7d3540':'#365d68')
        rect(x-7,y-4,14,2,'#ebbf7b')
      }
      const nx=-352+w+5
      box(nx,132,48,39,32,'#74472e','#c18b59','#513022')
      const a=nx+.36*132
      rect(a+4,54,40,15,'#a96f42')
      rect(a+19,58,9,3,'#ffd085')
      oval(a+5,34,10,4,'#483528')
      rect(a+3,10,4,25,'#dba764')
      path('#e8a454',0,a-8,16,a-3,0,a+13,0,a+18,16)
      oval(a+5,16,13,3,'#fff1b7')
      halo(a+5,20,43,'#ffc66499')
      mug(a+29,34,true)
      rect(a+13,38,21,10,'#222030')
      rect(a+15,39,16,7,'#71b2c0')
      path('#fff2cf',1.6,a+34,43,a+52,43,a+56,55,a+55,79,a+62,87,a+74,82)
      rect(a+73,79,5,6,'#f9eacc')
      if(b>=2){
        // Folded throw at the foot.
        box(-322,196,65,18,5,'#764434','#e5b871','#b98450',z+15)
        for(let j=0;j<9;j++)rect(-250+j*7,123-z-16,2,7,'#ffe5ae')
      }
      tag(`床铺 Lv.${b} · 睡觉 E`, -268 + 0.36 * 118, 0.62 * (198-d) - (b===3?66:46), nearStation === 'bed');
    },
  });

  // 2. WARDROBE + DIARY SAVE POINT (north-center-left)
  layers.push({
    y: 95,
    paint: () => {
      box(-132, 92, 94, 48, 118, '#7a5136', '#a87552', '#4c3222');
      const u = -132 + 0.36 * 92;
      const v = 0.62 * 92;

      g.save();g.translate(u,v)
      rect(4,-112,86,106,'#33262a')
      rect(6,-102,76,3,'#d1a978')
      for(let i=0;i<4;i++){
        const x=10+i*11
        path('#c5ac89',1,x+6,-101,x+6,-95,x-2,-89,x+16,-89,x+6,-95)
        path(['#547a85','#c58152','#eddfb0','#8b4a4d'][i],0,x-3,-89,x+13,-89,x+17,-78,x+13,-69,x+12,-43-i%2*12,x,-43-i%2*12,x,-72,x-6,-74)
        rect(x+4,-84,2,32,'#40233544')
      }
      rect(5,-36,49,4,'#a16f4e')
      for(let i=0;i<3;i++)rect(10+i,-14-i*7,31,6,['#bb7951','#aec9c2','#ebdbb4'][i])
      rect(49,-114,42,111,'#936441')
      rect(54,-108,32,95,'#744931')
      rect(56,-106,29,90,'#865838')
      rect(54,-64,4,16,'#f5c878')
      path('#a87850',0,0,-116,-18,-106,-18,10,0,0)
      rect(-15,-59,3,14,'#e6c380')
      // Old leather suitcase on top, brass clasps and luggage tag.
      rect(7,-151,61,28,'#9a4531')
      rect(7,-141,61,2,'#542d28')
      path('#482628',3,29,-151,29,-158,45,-158,45,-151)
      for(const x of [14,55]){rect(x,-151,5,28,'#63362b');rect(x,-143,6,6,'#eac37c')}
      rect(40,-137,10,9,'#f1d9aa')
      g.restore()
      box(-32,86,26,18,30,'#9c4b39','#bc634c','#5e2e24')
      rect(u+98,v-40,21,7,'#fff2c7')
      tag('衣柜/日记存档 E', u + 36, v - 166, nearStation === 'wardrobe');
    },
  });

  // 3. DESK (top-right) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 148,
    paint: () => {
      const dk = levels.deskLevel;
      const top = dk === 3 ? '#6b4732' : dk === 2 ? '#b88858' : '#e6e8ec';
      const leg = dk === 3 ? '#3b2820' : dk === 2 ? '#785032' : '#96a0a8';
      const w = dk === 3 ? 190 : dk === 2 ? 156 : 124;
      for(const x of [156,152+w-11]) for(const y of [69,115])
        box(x,y,7,7,33,leg,top,'#483328');
      box(152,116,w,58,5,leg,top,'#3c2e28',32);
      box(152+w-41,114,39,49,14,leg,top,'#483328',18);
      rect(152+w-26+0.36*114,43,13,2,'#e5ba67');
      const u = 152 + 0.36 * 116;
      const v = 0.62 * 116 - 36;

      const sx=u+23
      // Hinged laptop with editor, sidebar, and separate keyboard deck.
      rect(sx-2,-32,54,37,'#26272e')
      rect(sx,-29,50,30,'#194160')
      rect(sx,-29,50,5,'#529cb1')
      rect(sx+2,-22,9,21,'#273145')
      for(let i=0;i<5;i++){
        rect(sx+14+(i%3)*3,-21+i*4,[27,16,20,31,22][i],2,['#edba76','#a1dbd2','#f2efe0'][i%3])
      }
      path('#b0bbc4',0,sx-2,5,sx+52,5,sx+65,26,sx+9,26)
      for(let j=0;j<4;j++)for(let k=0;k<10;k++)rect(sx+3+j*2+k*5,7+j*3,4,2,'#343847')
      rect(sx+29,20,13,5,'#7c8998')
      mug(u+9,29)
      if(dk>=2){
        const px=u+89
        rect(px,-17,13,20,'#3c625a')
        for(let i=0;i<3;i++)path(['#d38b4b','#ad4334','#262839'][i],2,px+5+i*2,-12,px-2+i*8,-30-i*3)
        oval(px+7,25,7,9,'#3f4353')
        rect(px+6,17,2,5,'#d4bf9b')
      }
      if(dk===3){
        const mx=u+109
        rect(mx+21,-8,6,16,'#212534')
        rect(mx+11,6,26,3,'#323b49')
        rect(mx,-45,48,39,'#212534')
        rect(mx+3,-42,42,31,'#699bb7')
        for(let i=0;i<6;i++)rect(mx+6+i*6,-15-(i*7%19),4,3+i*7%19,'#feecba')
        halo(mx+24,-22,32,'#88deff44')
      }
      const cx=u+52
      for(const dx of [-15,12])rect(cx+dx,66,5,29,leg)
      oval(cx,69,23,9,leg)
      rect(cx-19,33,39,39,dk===3?'#24313a':'#835636')
      rect(cx-15,38,31,24,dk===3?'#465766':'#af7f4c')
      path('#345469',0,cx-20,34,cx+3,32,cx+14,41,cx+10,60,cx+3,58,cx+1,77,cx-22,74,cx-21,55,cx-25,69,cx-33,65)
      path('#91b5bc',2,cx-17,35,cx-6,45,cx+2,34)
      rect(cx-8,46,2,26,'#28384a')
      rect(cx-19,52,8,7,'#527487')
      const lx=u;
      oval(lx,v-20,10,4,'#323a33');
      rect(lx-1,v-51,3,31,'#364e45');
      rect(lx-8,v-55,16,6,'#346859');
      rect(lx-13,v-49,26,7,'#427e68');
      oval(lx,v-42,11,3,'#ffea9b');
      halo(lx,v-33,36,'#ffe69480');
      for(let i=0;i<3;i++){
        const x=152+w-33+i*2;
        box(x,106,25,16,4,'#ebd4ad',['#b54030','#49675d','#40608b'][i],'#533122',37+i*4);
      }
      tag(`书桌 Lv.${dk} · 学习/接单 E`, u + w / 2, -57, nearStation === 'desk');
    },
  });

  // 4. KITCHENETTE (mid-left) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 395,
    paint: () => {
      const app = levels.applianceLevel;
      const counterColor = app === 3 ? '#d8e0e4' : app === 2 ? '#b8b0a0' : '#7a7e82';
      const frontColor = app === 3 ? '#4c6d64' : app === 2 ? '#8f6948' : '#585c60';
      box(-352, 388, 152, 58, 42, frontColor, counterColor, '#343638');
      const u = -352 + 0.36 * 388;
      const v = 0.62 * 388 - 42;
      for(let j=0;j<3;j++){
        rect(u+4+j*49,v+4,45,34,'#22171844');
        rect(u+6+j*49,v+6,41,30,frontColor);
        rect(u+22+j*49,v+9,12,3,'#d5c8ac');
      }
      ground(-345,338,90,43,'#252631',43);
      for(const dx of [16,57]){
        oval(u+dx,v-17,17,9,'#9ca4a2');
        oval(u+dx,v-17,14,7,'#191d28');
        oval(u+dx,v-17,10,5,'#5085bb');
        oval(u+dx,v-3,4,2,'#afae9b');
      }
      rect(u-5,v-29,42,4,'#281a17');
      rect(u+2,v-32,28,15,'#a53f26');
      oval(u+16,v-18,14,5,'#a53f26');
      oval(u+16,v-32,15,6,'#e8d2a6');
      oval(u+16,v-36,5,3,'#362826');
      rect(u+64,v-23,22,3,'#522e1e');
      oval(u+57,v-21,16,8,'#14161e');
      oval(u+57,v-23,12,5,'#5b514a');
      if (app >= 2) {
        rect(u + 92, v - 22, 24, 18, '#f0eae0');
        oval(u+104,v-22,12,5,'#c2b39d');
        rect(u+99,v-14,10,5,'#463527');
        // Mini-fridge (Lv.2) or tall fridge (Lv.3), sized clear of the tag & bed
        const fh = app === 3 ? 74 : 52;
        box(-202, 386, 40, 42, fh, '#e2eaee', '#f6f8fa', '#b4c2c9');
      }
      if (app === 3) {
        // Range hood + warm under-cabinet strip
        box(-348, 368, 118, 28, 22, '#aeb8be', '#cdd4d8', '#7d868c', 82);
        rect(u + 12, v - 42, 108, 3, '#ffe49e');
        halo(u + 66, v - 32, 44, '#ffd47855');
      }
      // Soy sauce bottle
      rect(u + 8, v - 18, 5, 14, '#5a3222');
      tag(`小厨房 Lv.${app} · 做饭 E`, u + 76, v - (app === 3 ? 96 : 50), nearStation === 'kitchen');
    },
  });

  // 5. BATHROOM (mid-right) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 425,
    paint: () => {
      const app = levels.applianceLevel;
      const wallFront = app === 3 ? '#cbe3ea99' : app === 2 ? '#e2e6e8' : '#969894';
      const wallTop = app === 3 ? '#eef8fa' : app === 2 ? '#cfd4d8' : '#787a76';
      box(188, 326, 168, 16, app === 3 ? 98 : app === 2 ? 78 : 56, wallFront, wallTop, '#6e767a');
      const u = 188 + 0.36 * 326;
      const v = 0.62 * 326;
      if (app === 1) {
        // Cold shower pipe + plastic bucket
        rect(u + 122, v - 82, 4, 82, '#6c7276');
        rect(u + 114, v - 84, 16, 4, '#545a5e');
        rect(u + 34, v + 12, 20, 22, '#c85e4c');
      } else if (app === 2) {
        // Electric water heater + red indicator + striped curtain
        rect(u + 32, v - 76, 44, 24, '#f0f4f6');
        rect(u + 36, v - 58, 5, 5, '#ff4838');
        for (let sx = 92; sx < 156; sx += 10) {
          rect(u + sx, v - 72, 10, 68, Math.floor(sx / 10) % 2 === 0 ? '#6ea6c4' : '#eef5f8');
        }
      } else {
        // Rainfall thermostatic shower + backlit mirror
        rect(u + 118, v - 94, 4, 94, '#b8c4cc');
        rect(u + 96, v - 96, 36, 5, '#d4e0e6');
        g.fillStyle = '#fff5d8ee';
        g.beginPath();
        g.arc(u + 46, v - 58, 18, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#a8cad8';
        g.beginPath();
        g.arc(u + 46, v - 58, 14, 0, Math.PI * 2);
        g.fill();
        halo(u + 46, v - 58, 34, '#fff0c466');
      }
      tag(`卫生间 Lv.${app} · 洗澡 E`, u + 84, v - 104, nearStation === 'bathroom');
    },
  });

  layers.push({ y: playerY, paint: drawPlayer });
  layers.sort((a, b) => a.y - b.y);
  for (const l of layers) l.paint();

  // Exit label
  const exitX = 0.36 * 540;
  rect(exitX - 36, 328, 72, 16, '#251812da');
  textAt('出口 ↓ E', exitX, 340, 11, '#fff0c8');

  // Subtle ambient indoor tint
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = sky.interiorTint;
  g.globalAlpha = 0.25 + 0.35 * sky.night;
  g.fillRect(-1200, -600, 2400, 1400);
  g.restore();
}

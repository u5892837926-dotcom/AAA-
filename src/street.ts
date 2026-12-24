const c = document.querySelector('canvas')!;
let g = c.getContext('2d')!;
const shops = ['南风花房', '东桥书局', '山茶咖啡', '日和面包', '青禾商店'];
const centers = shops.map((_, i) => (i - 2) * 360);
const accents = ['#547760', '#395367', '#934839', '#c58338', '#386860'];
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
  props:load('street/props'), facade: load('street/front'), paving: load('street/paving'),
  cafe: load('street/cafe'), terrace: load('street/near'),
  asphalt:load('tex3d/ground/asphalt'),wood:load('tex3d/ground/wood_floor'),
  rug:load('tex3d/props/room_rug'), foliage:load('tex3d/props/plant_fg'),
  parked:load('tex3d/props/ebike_parked'),
  sedan:load('sprites/vehicles/sedan'),van:load('sprites/vehicles/van'),
  tile:load('tex3d/walls/facade_bianli'),brick:load('tex3d/walls/facade_chaofen')
}
function load(path:string){
  const bitmap=new Image()
  bitmap.src='./assets/'+path+'.png'
  return bitmap
}
function stamp(img:HTMLImageElement,x:number,y:number,w:number,h:number){
 if(img.naturalWidth)g.drawImage(img,x,y,w,h)
}
function tile(img:HTMLImageElement,x:number,y:number,w:number,h:number,scale:number){
 if(!img.naturalWidth)return
 const fill=g.createPattern(img,'repeat')
 if(!fill)return
 fill.setTransform(new DOMMatrix().scale(scale))
 g.fillStyle=fill;g.fillRect(x,y,w,h)
}
function plane(img:HTMLImageElement,x:number,y:number,w:number,d:number,scale:number,z=0){
 g.save();g.transform(1,0,.36,.62,0,-z);tile(img,x,y,w,d,scale);g.restore()
}
function shade(x:number,y:number,w:number,h:number,alpha:number){
 g.save();g.translate(x,y);g.scale(w,h)
 const grad=g.createRadialGradient(0,0,0,0,0,1)
 grad.addColorStop(0,'rgba(12,9,22,'+alpha+')');grad.addColorStop(1,'rgba(12,9,22,0)')
 g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
}
const heights=[321,212,319,212,324]
function backdrop(){
  for(let row=0;row<2;row++){
    for(let j=-10;j<=10;j++){
      const x=j*185+row*78
      const h=230+Math.floor(noise(j+row)*4)*79
      const bottom=-244+row*143
      const face=j%2?material.tile:material.brick
      box(x-.36*(bottom/.62),bottom/.62,183,100,h,'#696361','#967e66','#403f49')
      if(face.naturalWidth)g.drawImage(face,0,0,192,253,x,bottom-h,183,h)
      rect(x,bottom-h,183,h,row?'#22304688':'#58637685')
      for(let a=0;a<4;a++)rect(x+12+a*41,bottom-h-15,29,15,'#504b45')
      if(j%2)tree(x+69,bottom/.62+16,70)
    }
  }
  rect(-2200,-830,4400,730,'#403e514f')
}
function shop(x:number,i:number){
 const h=heights[i],w=[246,272,266,242,259][i],left=x-w/2
 const col=[1,0,1,2,0][i]
 const img=material.facade
 // Roof and side share the projection of the old demo. Front faces use
 // separate UV regions so the door stays 54px tall for every roof height.
 box(left,0,w,171,h,'#765040','#635e58','#302431')
 if(img.naturalWidth){
   g.save();g.translate(left,0);g.transform(.36,.62,0,1,0,0)
   g.drawImage(img,1026,0,506,573,-171,-h,171,h)
   rect(-171,-h,171,h,'#151626b0')
   for(let k=-160;k<0;k+=46)rect(k,-h,4,h,'#15142175')
   g.restore()
   const sx=[0,526,1020][col],sw=[525,483,516][col]
   const dx=[-9,-7,3][col]
   g.save();g.beginPath();g.rect(left,-h,w,h);g.clip()
   g.drawImage(img,sx,580,sw,444,left+dx,-103,w+10,103)
   if(i>0&&i<4){
    const signX=[39,539,1047][col]
    g.drawImage(img,signX,584,441,89,x-103,-104,206,28)
   }
   const sy=h>300?0:305
   g.drawImage(img,sx,sy,sw,580-sy,left,-h,w,h-103)
   g.restore()
 }
 if(i===0||i===4){
    rect(left,-103,w,31,accents[i]);rect(left,-101,w,2,'#e7d499')
    textAt(shops[i],x,-80,20)
 }
 // Tiled parapets and utility sheds sit above the apartment walls.
 plane(material.paving,left,-171,w,171,.28,h)
 ground(left,-171,w,171,'#39273766',h)
 box(left-4,3,w+8,9,6,'#51382f','#d4b486','#3f3741',h)
 box(left+24,-51,72,57,29,'#775446','#d6ba8b','#302836',h)
 for(let j=0;j<7;j++)rect(left+10+j*8,-h-55,4,19,'#3a2c29')
 stamp(material.terrace,left-30,-h-112,w+18,120)
 shade(x,5,w*.82,24,.88)
 for(const sign of [-1,1]){
   const u=x+sign*(w/2-4)
   rect(u,-h,4,h,'#3e3029');rect(u+1,-h,1,h,'#cf9360')
   for(let y=12;y<h;y+=48)rect(u-1,-y,6,3,'#302729')
 }
}
function street(){
 ground(-3200,-2000,6400,4000,'#655b50')
 plane(material.paving,-2800,-700,5600,2700,.24)
 ground(-2800,-650,5600,650,'#1319278f')
 backdrop()
 plane(material.asphalt,-2800,218,5600,284,1.5)
 ground(-2800,218,5600,284,'#7a70604a')
  for (let y of [218, 496]) ground(-2400, y, 4800, 6, '#fff2d1');
  for (let x = -1600; x < 1600; x += 84) ground(x, 358, 48, 4, '#e5bf78');
  for (let y = 234; y < 490; y += 24) ground(132, y, 96, 13, '#eee5cf');
  paving();
  for(const x of centers){
   ground(x-126,-35,251,56,'#1c172149')
   shade(x+133,-22,107,138,.68)
  }
  centers.forEach(shop);
  for(const [x,y,w,d] of [[-206,97,82,13],[58,35,51,11],[310,178,90,12],[-420,276,131,16],[113,308,78,8],[-675,326,94,16],[640,195,74,13]])puddle(x,y,w,d)
  contactShadows()
  streetscape();
  fixtures();
}
function draw() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(
    c.width / 2 - camera.x - 0.36 * camera.y,
    c.height / 2 - 0.62 * camera.y,
  );
  if (inside) room();
  else {outdoors();foreground()}
  lighting();
  if (!inside && period !== 1) {
    g.save();
    g.globalAlpha = period === 3 ? 0.69 : 0.46;
    for (const p of walkers) if (p.wait <= 0) person(p);
    g.globalAlpha = 0.92;
    person(player);
    g.restore();
  }
  g.resetTransform();
  focus();
  minimap();
  hud();
}
function resize() {
  c.width = innerWidth;
  c.height = innerHeight;
  draw();
}
onresize = resize;

function sprite(name: string) {
  const img = new Image();
  img.src = './assets/sprites/' + name + '.png';
  return img;
}
const player = {
  stride: 0,
  moving: false,
  x: 0,
  y: 120,
  img: sprite('hero/entrepreneur'),
  dir: 1,
};
const camera = { x: 0, y: 120 };
const keys = new Set<string>();
onkeydown = (e) => keys.add(e.key.toLowerCase());
onkeyup = (e) => keys.delete(e.key.toLowerCase());
onblur = () => keys.clear();
function person(p: typeof player) {
  g.save();
  g.translate(p.x + 0.36 * p.y, 0.62 * p.y);
  g.fillStyle = '#38201466';
  g.beginPath();
  const step = p.moving
    ? [0, 1, 2, 1, 0, -1, -2, -1][Math.floor(p.stride / 3) % 8]
    : 0;
  g.ellipse(
    step * 0.4,
    0,
    11 + Math.abs(step),
    4 - Math.abs(step) * 0.4,
    0,
    0,
    7,
  );
  g.fill();
  g.scale(p.dir, 1);
  if (p.img.naturalWidth) {
    const w = (36 * p.img.width) / p.img.height;
    const h = p.img.height,
      bob = Math.abs(step) === 2 ? 1 : 0;
    if (!p.moving) g.drawImage(p.img, -w / 2, -36, w, 36);
    else {
      for (const side of [-1, 1]) {
        g.save();
        g.translate(side * w * 0.14, -10 + bob);
        g.rotate(-side * step * 0.19);
        const lift = side * step < 0 ? 2 : 0;
        g.drawImage(
          p.img,
          side < 0 ? 0 : p.img.width / 2,
          h * 0.72,
          p.img.width / 2,
          h * (inside?.23:.34),
          side < 0 ? -w * 0.36 : -w * 0.14,
          0,
          w / 2,
          10 - bob - lift,
        );
        g.restore();
      }
      g.drawImage(p.img, 0, 0, p.img.width, h * 0.75, -w / 2, -36 + bob, w, 27);
    }
    if ('pause' in p && Number(p.pause) > 0) {
      const hand = Math.round(Math.sin(last * 0.007));
      rect(4, -18 + hand, 6, 8, '#242536');
      rect(5, -17 + hand, 4, 5, '#c0e5de');
      rect(4, -12 + hand, 4, 3, '#ecb881');
    }
  }
  g.restore();
}
let last = performance.now();
function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  const dx = down('d', 'arrowright') - down('a', 'arrowleft'),
    dy = down('s', 'arrowdown') - down('w', 'arrowup');
  const oldX = player.x,
    oldY = player.y;
  if (dx) player.dir = dx;
  const speed = (185 * dt) / Math.max(1, Math.hypot(dx, dy));
  if (inside) {
    const x = player.x + dx * speed,
      y = player.y + dy * speed;
    const free = (a: number, b: number) =>
      Math.abs(a) < 378 &&
      b > 12 &&
      b < 548 &&
      !furniture.some(
        ([u, v, w, d]) =>
          a > u - 11 && a < u + w + 11 && b > v - d - 10 && b < v + 10,
      );
    if (free(x, player.y)) player.x = x;
    if (free(player.x, y)) player.y = y;
  } else {
    player.x = Math.max(-850, Math.min(850, player.x + dx * speed));
    player.y = Math.max(10, Math.min(665, player.y + dy * speed));
  }
  const distance = Math.hypot(player.x - oldX, player.y - oldY);
  player.moving = distance > 0;
  player.stride += distance * 0.58;
  for (const axis of ['x', 'y'] as const)
    camera[axis] +=
      ((inside
        ? (axis === 'x' ? 0 : 210) + 0.16 * player[axis]
        : player[axis]) -
        camera[axis]) *
      (1 - Math.exp(-9 * dt));
  if (!inside) traffic(dt);
  draw();
  requestAnimationFrame(tick);
}

function minimap() {
  g.save();
  g.translate(c.width - 210, 24);
  rect(0, 0, 186, 104, '#151715bb');
  g.strokeStyle = '#ffffff55';
  g.strokeRect(0.5, 0.5, 185, 103);
  for (const y of [47, 66]) rect(8, y, 170, 1, '#ddddcc88');
  for (const x of centers) rect(91 + x * 0.09, 23, 4, 4, '#eadccc');
  g.fillStyle = '#ffcb58';
  g.beginPath();
  g.arc(
    inside ? 93 : 93 + player.x * 0.09,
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
  textAt(
    ['清晨  06:15', '正午  12:00', '黄昏  18:20', '夜晚  21:30'][period],
    82,
    49,
    14,
  );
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

let inside = false;
const furniture = [
  [-340, 80, 220, 60, 90],
  [-345, 170, 280, 54, 40],
  [130, 75, 160, 54, 100],
  ...[-235, 214].flatMap((x) => [
    [x - 53, 380, 106, 88, 32],
    [x - 99, 357, 36, 42, 22],
    [x + 65, 357, 36, 42, 22],
  ]),
  [104, 514, 204, 56, 30],
];
function room() {
  rect(-3000, -3000, 6000, 6000, '#412f2a');
  ground(-410, 0, 820, 560, '#b67c51');
  for (let i = 0; i < 28; i++)
    ground(-410, i * 20, 820, 18, ['#ddb17b', '#d3a272', '#e2b47e'][i % 3]);
  box(-420, 0, 840, 24, 184, '#f0cd94', '#ffe3aa');
  for (let x of [-420, 400])
    box(x, 560, 20, 560, 125, '#815038', '#edb982', '#ae7653');
  cafeWall();
  rect(-90, -140, 180, 101, '#784833');
  rect(-84, -134, 168, 89, '#34463b');
  textAt('山 茶 咖 啡', 0, -100, 20);
  textAt('COFFEE   /   09 — 20', 0, -72, 12);
  ground(-340, 237, 680, 202, '#984c37');
  ground(-330, 248, 660, 180, '#bd7049');
  for (let j = 0; j < 37; j++)
    for (const y of [160, 256]) {
      rect(-244 + 18 * j + (y - 160) * 0.58, y, 8, 4, '#ffd288');
      rect(-242 + 18 * j + (y - 160) * 0.58, y + 5, 4, 3, '#78362a');
    }
  for (let j = 0; j < 28; j++)
    for (let k = 0; k < 5; k++)
      ground(-385 + k * 160 + (j % 2) * 65, j * 20, 2, 18, '#8d462e55');
  for (const x of [-362, 342]) {
    box(x - 15, 115, 31, 27, 37, '#b85c3f', '#70392d');
    for (let j = 0; j < 16; j++) {
      const u = x + 42 + Math.sin(j * 7) * 23,
        v = -22 + noise(j) * 41;
      line(x + 39, 36, u, v, '#465234', 3);
      rect(u - 5, v, 13, 11, j % 2 ? '#718d42' : '#486542');
      rect(u - 2, v - 3, 9, 5, '#a1ae4b');
    }
  }
  function item([x, y, w, d, h]: number[], i: number) {
    ground(x - 4, y - d, w + 20, d + 14, '#3c1f1644');
    const seat = h < 32;
    box(x, y, w, d, h, seat ? '#486056' : '#8a5034', '#c1854f', '#56362c');
    box(
      x - 3,
      y + 3,
      w + 6,
      d + 6,
      5,
      seat ? '#698571' : '#bc804a',
      seat ? '#97a276' : '#ffda95',
      '#70452f',
      h,
    );
    if (i === 0 || i === 2) {
      for (let j = 0; j < 3; j++) {
        const v = 0.62 * y - h + 7 + j * 27;
        rect(x + 0.36 * y + 7, v, w - 14, 22, '#52332a');
        for (let u = 10; u < w - 14; u += 7)
          rect(
            x + 0.36 * y + u,
            v + 2 + Math.floor(noise(u + j) * 6),
            6,
            20 - Math.floor(noise(u + j) * 6),
            ['#fbd398', '#a94231', '#638271', '#d6833f', '#c1bca6', '#53626b'][
              (u + j) % 6
            ],
          );
      }
    }
    if (i === 0 || i === 2)
      for (let j = 0; j < 3; j++)
        for (let u = 11; u < w - 14; u += 7)
          rect(x + 0.36 * y + u, 0.62 * y - h + 20 + j * 27, 4, 2, '#ffe7ad99');
    if (i === 1) {
      box(-310, 152, 74, 33, 36, '#454642', '#ccbfa4', '#342b27', 45);
      for (let k = 0; k < 5; k++)
        box(
          -185 + k * 19,
          158,
          12,
          12,
          13,
          '#ffe4bf',
          '#fff5de',
          '#93684a',
          45,
        );
    }
    if (i === 1) counter();
    if (seat)
      box(x, y - d + 6, w, 8, 20, '#687845', '#aabc7a', '#465233', h + 5);
    if (h === 32)
      box(x + 44, y - 38, 17, 16, 19, '#f5dfbd', '#739460', '#af7050', 37);
    if (h === 32) {
      for (const u of [22, 85]) cup(x + u + 124, 174);
      rect(x + 169, 161, 18, 6, '#506c37');
      for (let n = 0; n < 4; n++)
        rect(
          x + 169 + n * 5,
          153 + Math.sin(n) * 4,
          5,
          6,
          n % 2 ? '#ffd229' : '#f06635',
        );
    }
    if (i === 4 || i === 8 || i === 9) {
      const img = walkers[i === 9 ? 1 : i === 4 ? 4 : 0].img;
      const u = x + 0.36 * y + (i === 9 ? 72 : 12),
        v = 0.62 * y - h - 5;
      if (img.naturalWidth)
        g.drawImage(
          img,
          0,
          0,
          img.width,
          img.height * 0.8,
          u - 9,
          v - 26,
          18,
          28,
        );
      for (const d of [-5, 2]) {
        rect(u + d, v, 5, 8, '#353949');
        rect(u + d, v + 6, 8, 4, '#31262b');
      }
    }
  }
  furniture.forEach((f, i) => {
    if (f[1] < player.y) item(f, i);
  });
  person(player);
  furniture.forEach((f, i) => {
    if (f[1] >= player.y) item(f, i);
  });
  for (const x of [-165, 138]) {
    rect(x, -194, 2, 90, '#453629');
    g.fillStyle = '#87432a';
    g.beginPath();
    g.arc(x, -85, 29, Math.PI, 2 * Math.PI);
    g.fill();
    rect(x - 24, -86, 48, 6, '#ffd166');
    rect(x - 13, -84, 26, 6, '#ffffc3');
    halo(x, -79, 67, '#ffae437f');
    const glow = g.createRadialGradient(x, -85, 1, x, -85, 152);
    glow.addColorStop(0, '#fff7ae85');
    glow.addColorStop(1, '#ffbf3800');
    g.fillStyle = glow;
    g.fillRect(x - 155, -240, 310, 310);
  }
  ground(-48, 536, 96, 24, '#ffdd93');
}
addEventListener('keydown', (e) => {
  if (e.repeat || e.key.toLowerCase() !== 'e' || Math.abs(player.x) > 52)
    return;
  if (inside ? player.y < 490 : player.y > 135) return;
  inside = !inside;
  camera.x = player.x = 0;
  camera.y = player.y = inside ? 512 : 68;
});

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
  const a = centers[i % 5],
    b = centers[(i + 2) % 5];
  const path = [
    [a, 0],
    [a, 115],
    [b, 115],
    [b, 0],
    [b, 115],
    [180, 115],
    [180, 570],
    [180, 115],
    [a, 115],
  ];
  const index = [1, 2, 2, 5, 6, 3, 1, 8][i];
  return {
    stride: i * 4,
    moving: false,
    pause: i === 6 ? 2 : 0,
    x: path[index][0],
    y: path[index][1],
    dir: 1,
    img: sprite('walkers/' + name),
    index,
    path,
    wait: i === 5 ? 2 : 0,
    name: ['小叶', '陈先生', '阿芳', '林伯', '周姐', '小许', '沈姨', '阿杰'][i],
  };
});
const cars = [
  { x: -350, y: 434, dir: 1, color: '#b34832' },
  { x: 355, y: 294, dir: -1, color: '#397574' },
];
function traffic(dt: number) {
  for (const p of walkers) {
    p.moving = false;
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
    if (dx) p.dir = Math.sign(dx);
    if (d <= dt * 66) {
      p.x = x;
      p.y = y;
      p.index = next;
      if (!y) p.wait = 3;
      if (next === 2 || next === 8) p.pause = 1.5 + noise(x) * 2;
    } else {
      p.moving = true;
      p.stride += dt * 66;
      p.x += (dx * dt * 66) / d;
      p.y += (dy * dt * 66) / d;
    }
  }
  for (const car of cars) {
    const blocked = [...walkers, player].some((p) => {
      const ahead = (p.x - car.x) * car.dir;
      return ahead >= 0 && ahead < 106 && Math.abs(p.y - car.y) < 61;
    });
    if (!blocked) car.x += dt * 168 * car.dir;
    if (car.x * car.dir > 1750) car.x = -1750 * car.dir;
  }
}
function vehicles(){
  for(const {x,y,dir} of cars){
    g.save();g.translate(x+.36*y,.62*y);g.scale(dir,1)
    shade(4,0,80,15,.92)
    stamp(dir>0?material.sedan:material.van,-54,dir>0?-45:-58,108,dir>0?49:62)
    g.restore()
  }
}
function outdoors() {
  paintBlock();
  const people = [...walkers.filter((p) => p.wait <= 0), player];
  for (const p of people) if (p.y < 260) person(p);
  chat();
  vehicles();
  for (const p of people) if (p.y >= 260) person(p);
  for (const p of walkers)
    if (p.wait <= 0 && Math.hypot(player.x - p.x, player.y - p.y) < 68) {
      const x = p.x + 0.36 * p.y,
        y = 0.62 * p.y;
      rect(x - 26, y - 61, 52, 19, '#231812bb');
      textAt(p.name, x, y - 47, 12);
    }
}

function prop(index:number,x:number,y:number,width:number,height:number){
 const [sx,sy,sw,sh]=[[0,0,517,527],[530,35,472,500],[1028,0,508,533],[16,628,475,343],[513,588,510,365],[1096,555,367,441]][index]
 if(material.props.naturalWidth)g.drawImage(material.props,sx,sy,sw,sh,x-width/2,y-height,width,height)
}
function tree(x:number,y:number,size:number){
  shade(x+.36*y,.62*y,1.22*size,.36*size,.9)
  prop(0,x+.36*y,.62*y,size*1.97,size*2.18)
}
function streetscape(){
  for(const [i,x] of centers.entries()){
    if(i!==2&&i!==4)tree(x-173,58,i===3?57:76)
    for(const dir of [-1,1]){
      const u=x+dir*103
      shade(u,13,59,10,.8)
      prop(2,u,15,dir===1?50:43,dir===1?52:40)
    }
    if(i===0||i===3)stall(x-30,125)
    else{
      const u=x-(x===0?49:82)
      shade(u-8,121,73,10,.88)
      prop(3,u,118,80,45)
    }
    if(i===2||i===4)prop(2,x+145,394,79,71)
    if(i%2)tree(x+99,747,71)
  }
}
const blurLayer = document.createElement('canvas');
const blur = blurLayer.getContext('2d')!;
function focus() {
  const w = c.width,
    h = c.height;
  // Blur only the distant roofline and nearest foreground.
  const band = Math.ceil(h * (inside?.23:.34));
  if (blurLayer.width !== w || blurLayer.height !== band) {
    blurLayer.width = w;
    blurLayer.height = band;
  }
  for (const y of [0, h - band]) {
    blur.clearRect(0, 0, w, band);
    blur.save();
    blur.filter = inside?'blur(3px)':'blur(5px)';
    blur.drawImage(c, 0, y, w, band, 0, 0, w, band);
    blur.restore();
    const mask = blur.createLinearGradient(0, y ? band : 0, 0, y ? 0 : band);
    mask.addColorStop(0, 'black');
    mask.addColorStop(1, 'transparent');
    blur.save();
    blur.globalCompositeOperation = 'destination-in';
    blur.fillStyle = mask;
    blur.fillRect(0, 0, w, band);
    blur.restore();
    g.drawImage(blurLayer, 0, y);
  }
  const edge=g.createRadialGradient(w*.5,h*.48,h*.19,w*.5,h*.48,Math.hypot(w,h)*.55)
  edge.addColorStop(0,'#08091b00');edge.addColorStop(.55,'#0a0a1628');edge.addColorStop(1,'#06061499')
  g.fillStyle=edge;g.fillRect(0,0,w,h)
  const tint = g.createLinearGradient(0, 0, 0, h);
  tint.addColorStop(0, period === 3 ? '#422e710d' : '#ffdfa533');
  tint.addColorStop(0.5, '#ffbf5305');
  tint.addColorStop(1, '#34190844');
  g.fillStyle = tint;
  g.fillRect(0, 0, w, h);
}
// Cache world-space scenery separately from people, traffic and camera effects.
const block = document.createElement('canvas');
function paintBlock() {
  if (!block.width || block.height !== 1900) {
    block.width = 4000;
    block.height = 1900;
    const screen = g;
    g = block.getContext('2d')!;
    g.translate(2000, 850);
    street();
    bakeLights();
    g = screen;
  }
  rect(-4000, -2000, 8000, 4000, '#858e63');
  g.drawImage(block, -2000, -850);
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
  rect(-21, 0, 49, 3, '#463d3966');
  for (const u of [-14, 14]) {
    ring(u, -7, 7, '#282e32', 3);
    ring(u, -7, 5, '#bba88c', 1);
  }
  const paint = motor ? '#bd4532' : '#317586';
  line(-14, -7, -5, -18, paint);
  line(-5, -18, 0, -7, paint);
  line(-14, -7, 0, -7, paint);
  line(0, -7, 10, -19, paint);
  line(14, -7, 9, -23, '#333741');
  rect(5, -24, 8, 3, '#34323d');
  rect(-11, -20, 10, 3, '#352c2a');
  if (motor) {
    rect(-16, -16, 18, 8, paint);
    rect(-17, -20, 15, 4, '#2e2d35');
    rect(9, -19, 7, 7, '#ffc364');
  } else rect(12, -22, 9, 6, '#95704b');
  g.restore();
}
function stall(x:number,y:number){
 shade(x-6,y,70,12,.83)
 prop(1,x,y,87,90)
}
function fixtures() {
  for (const [i, x] of centers.entries()) {
    const u = x + 120;
    rect(u - 3, 28, 6, 99, '#354043');
    rect(u - 7, 112, 14, 15, '#384242');
    rect(u - 24, 25, 28, 4, '#333a40');
    rect(u - 29, 29, 15, 13, '#584836');
    rect(u - 27, 31, 11, 9, '#ffde91');
    rect(u - 31, 24, 19, 4, '#373433');
    box(x - 38, 195, 18, 18, 27, '#426659', '#90a58b');
    rect(x + 34, 99, 12, 5, '#1c3738');
    if (i % 2 === 0) {
      rect(x + 153, 108, 9, 19, '#b93926');
      rect(x + 149, 114, 17, 6, '#98251f');
      rect(x + 152, 106, 11, 4, '#f3763d');
    }
    if(i!==1)stamp(material.parked,x-74,3,48,36);
    if (i !== 3) cycle(x - 104, 47, i % 2 !== 0);
    if (i === 1) stall(x + 82, 369);
    else {
      cycle(x + 27, 364, true);
      cycle(x + 80, 359, false);
    }
    if (i % 2 === 0) {
      const a = x - 127;
      rect(a, -210, 8, 246, '#645649');
      rect(a, -210, 3, 246, '#917f68');
      rect(a - 17, -199, 44, 5, '#423a37');
      for (let j = 0; j < 3; j++) {
        rect(a - 12 + j * 15, -207, 6, 9, '#465059');
        g.strokeStyle = '#292637cb';
        g.lineWidth = j === 1 ? 2 : 1.3;
        g.beginPath();
        g.moveTo(a, -196 + j * 9);
        g.quadraticCurveTo(a + 350, -84 + j * 15, a + 720, -196 + j * 9);
        g.stroke();
      }
      for (let j = 0; j < 4; j++) rect(a, 3 + j * 7, 8, 4, '#f3b432');
    }
    rect(x + 132, -111, 30, 5, '#513328');
    rect(x + 145, -108, 24, 67, '#54322c');
    rect(x + 147, -106, 20, 63, '#ffd996');
    [...['花房', '书局', '咖啡', '面包', '商店'][i]].forEach((t, j) =>
      textAt(t, x + 157, -82 + j * 23, 16, '#923627'),
    );
  }
}
let period = 1,
  rain = false;
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (/^[1-4]$/.test(e.key)) period = Number(e.key) - 1;
  if (e.key.toLowerCase() === 'r') rain = !rain;
});
function halo(x: number, y: number, r: number, color: string, ratio = 1) {
  g.save();
  g.translate(x, y);
  g.scale(1, ratio);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, '#ff9c3100');
  g.fillStyle = glow;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}
function sunlight(){
  // Slanted light falls across the lane between the taller blocks.
  g.save()
  const light=g.createLinearGradient(-510,-160,484,350)
  for(const [t,color] of [
    [0,'#0b112368'],[.19,'#16192960'],[.285,'#362b382a'],
    [.31,'#ffda8010'],[.34,'#42365037'],[.38,'#26243821'],
    [.49,'#ffd17f22'],[.56,'#44324423'],[.62,'#0e172977'],
    [.70,'#1e1c2a73'],[.80,'#6d502a12'],[1,'#0b13236a']
  ] as const)light.addColorStop(t,color)
  g.fillStyle=light;g.fillRect(-2600,-880,5200,2200)
  g.globalCompositeOperation='screen'
  for(const [x,w] of [[-85,250],[65,44],[345,120],[-245,24]]){
    g.save();g.translate(x,0);g.transform(1,0,-.51,1,0,0)
    const beam=g.createLinearGradient(-w,0,w,0)
    beam.addColorStop(0,'#ffcb6300');beam.addColorStop(.5,'#ffd9821d');beam.addColorStop(1,'#ffcb6300')
    g.fillStyle=beam;g.fillRect(-w,-560,w*2,1050);g.restore()
  }
  g.restore()
}
function puddle(x:number,y:number,width:number,depth:number){
 g.save();g.translate(x,y)
 g.beginPath()
 for(let i=0;i<55;i++){
  const a=i*Math.PI*2/55
  const r=.55+.45*noise(x+i)
  g.lineTo(Math.cos(a)*width*r,Math.sin(a)*depth*r)
 }
 g.closePath();g.clip()
 rect(-width,-depth,width*2,depth*2,'#172537ad')
 g.globalAlpha=.58
 g.scale(1,-1)
 g.drawImage(block,2000+x-width,850-138,width*2,138,-width,-depth,width*2,depth*2)
 g.globalAlpha=1
 for(let i=0;i<11;i++)rect((noise(i)-.5)*width*1.5,(noise(x+i)-.5)*depth*2,3+noise(i+2)*18,1,'#fff7db97')
 g.restore()
}
function contactShadows(){
 for(const [i,x] of centers.entries()){
   shade(x,2,175,26,.83)
   shade(x+112,126,23,6,.84)
   line(x+121,126,x+12,167,'#19132266',4)
   shade(x-29,30,82,9,.43)
   shade(x+37,123,20,9,.72)
   if(i===0||i===3)shade(x-54,129,97,15,.83)
   for(let k=0;k<140;k++){
    const a=noise(k+i)*Math.PI*2,d=noise(i+k+99)
    const u=x-176+Math.cos(a)*d*92,v=80+Math.sin(a)*d*45
    rect(u,v,4+noise(k)*13,2+noise(k+1)*4,'#13162422')
   }
 }
}
function foreground(){
  // Separate foreground moves a little faster than the street and leaves
  // the focus area clear when the player reaches the opposite pavement.
  g.save()
  const y=248+Math.max(0,camera.y-240)*.38
  g.translate(-.075*camera.x,y)
  for(let i=-2;i<=2;i++){
   const x=i*1210
   stamp(material.terrace,x-823,10,631,331)
   prop(0,x+369,365,333,307)
   prop(2,x-222,284,196,183)
   prop(0,x-592,322,255,287)
   prop(2,x+258,308,157,159)
   for(let j=0;j<10;j++)stamp(material.foliage,x-670+j*130,232+noise(j)*45,210,125)
  }
  g.restore()
}
const emission=document.createElement('canvas')
function bakeLights(){
 // Sample each facade once. Threshold warm light and feather the mask
 // so the windows and hand-painted shop signs retain their own silhouettes.
 emission.width=1800;emission.height=332
 const ctx=emission.getContext('2d')!
 ctx.drawImage(block,1100,518,1800,332,0,0,1800,332)
 const pixels=ctx.getImageData(0,0,1800,332)
 const rgba=pixels.data
 for(let k=0;k<rgba.length;k+=4){
   const x=(k/4)%1800,y=332-Math.floor(k/4/1800)
   const i=Math.floor(x/360),u=Math.abs(x%360-180)
   const window=y>108
   const r=rgba[k],g=rgba[k+1],b=rgba[k+2]
   const threshold=window?140:65
   const value=Math.max(0,r*.75+g*.25-threshold)
   const edge=Math.min(1,(115-u)/13,(heights[i]-y)/30)
   rgba[k+3]=edge>0?Math.min(255,value*(window?2.2:2.9))*edge:0
   if(window){rgba[k+1]=g*.82;rgba[k+2]=b*.6}
 }
 ctx.putImageData(pixels,0,0)
}
function nightWindows(){
 g.drawImage(emission,-900,-332)
 for(const [i,x] of centers.entries()){
   halo(x,-74,111,'#ffa14539',.53)
   halo(x,10,133,'#ff972d85',.37)
   halo(x+18,-166,56,'#ffbe433a')
   if(i===2)halo(x+25,-271,56,'#ffab532b')
   for(let k=0;k<22;k++)rect(x-83+noise(i+k)*166,8+noise(k)*41,4+noise(k)*19,1,'#ffd9826b')
 }
}
function lighting() {
  g.save();
  g.globalCompositeOperation = 'multiply';
  if (inside) {
    rect(
      -3000,
      -2000,
      6000,
      4000,
      ['#f3dad7', '#fff6ec', '#ffcfab', '#bc8d94'][period],
    );
    g.globalCompositeOperation = 'screen';
    for (const x of [-165, 138]) halo(x, 35, 215, '#ffab454a');
    g.restore();
    return;
  }
  rect(
    -3000,
    -2000,
    6000,
    4000,
    ['#c0c8e5', '#fff9f0', '#ef996e', '#46588e'][period],
  );
  if (rain) rect(-3000, -2000, 6000, 4000, '#a5b5d8');
  if(period===1||period===2)sunlight()
  if (period !== 1) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = [0.43, 0, 0.74, 1][period];
    nightWindows()
    for(const [i,x] of centers.entries()){
      halo(x + 157, -74, 49, '#ff862fa6');
      rect(x + 147, -106, 20, 63, '#ffad5399');
      halo(x + 99, 35, 54, '#ff9e35bd');
      rect(x + 93, 31, 11, 9, '#fff8b4');
      halo(x + 111, 128, 88, '#ffbb5879', 0.42);
      if (i === 1) halo(x + 82, 332, 89, '#ff96328a');
      if (i === 3 || i === 0) halo(x - 30, 87, 59, '#ff96328a');
    }
    for (const car of cars)
      halo(
        car.x + car.y * 0.36 + car.dir * 58,
        car.y * 0.62,
        58,
        '#fff1aca8',
        0.5,
      );
    halo(player.x + player.y * 0.36, player.y * 0.62 - 15, 39, '#ffe0ba49');
  }
  if (rain) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 0.55;
    for (const x of centers)
      for (let j = 0; j < 92; j++) {
        const y = 144 + noise(j) * 163;
        rect(x + 98 + noise(j + 8) * 68, y, noise(j + 3) * 42, 2, '#fca94b66');
      }
    g.resetTransform();
    for (let i = 0; i < 460; i++) {
      const y = (noise(i + 8) * c.height + last * 0.54) % c.height;
      const x = noise(i) * c.width - y * 0.1;
      line(x, y, x - 1, y + 9, '#d7efff96', 1);
    }
  }
  g.restore();
}
function chat() {
  for (const [i, x] of [-510, -481].entries()) {
    const y = 375;
    g.save();
    g.translate(x, y);
    const img = walkers[6 + i].img;
    g.scale(i ? -1 : 1, 1);
    const nod = Math.round(Math.sin(last * 0.004 + i * 3));
    rect(-10, 0, 20, 3, '#352a2955');
    if (img.naturalWidth) g.drawImage(img, -8, -36 + nod, 17, 36 - nod);
    rect(6, -15 + nod * 2, 5, 3, '#d49f70');
    g.restore();
  }
}
function cup(x: number, y: number) {
  rect(x - 8, y, 17, 3, '#65322677');
  rect(x - 5, y - 8, 10, 9, '#fff0cf');
  rect(x - 4, y - 8, 8, 2, '#643125');
  ring(x + 6, y - 4, 3, '#ffdfa1', 1);
  rect(x - 3, y - 14, 2, 4, '#fffbdb99');
}
function counter() {
  rect(-256, 15, 67, 19, '#2d3532');
  for (let i = 0; i < 3; i++) {
    const x = -248 + i * 20;
    ring(x, 20, 3, '#d9b27b');
    rect(x - 1, 24, 3, 6, '#e0c69a');
    cup(x, 48);
  }
  for (let i = 0; i < 4; i++) {
    const x = -174 + i * 10;
    rect(x, 24, 8, 21, '#733c25');
    rect(x + 1, 27, 6, 9, '#f7d28d');
    rect(x + 2, 19, 4, 6, '#523225');
  }
  for (let i = 0; i < 10; i++) rect(-276 + i * 27, 71, 2, 31, '#58332788');
  rect(-194, 76, 90, 22, '#512e26');
  textAt('请 在 此 取 餐', -149, 92, 12);
  rect(-39, 29, 28, 22, '#4a3328');
  rect(-36, 31, 22, 16, '#344a48');
  textAt('¥', -25, 45, 12);
}
function cafeWall() {
  rect(-375, -161, 217, 103, '#894831');
  rect(-370, -156, 207, 93, '#273e39');
  textAt('本 日 手 冲', -266, -145, 14);
  for (const [i, t] of [
    '山茶拿铁     18',
    '桂花美式     15',
    '焦糖布丁     12',
  ].entries())
    textAt(t, -267, -130 + i * 13, 12);
  for (const x of [-147, 100, 338]) {
    rect(x, -148, 43, 65, '#794632');
    rect(x + 3, -145, 37, 59, '#ffdb95');
    rect(x + 7, -141, 29, 35, x === 100 ? '#749084' : '#ce6135');
    ring(x + 22, -124, 9, '#ffe8ae', 4);
    textAt(x === 100 ? '豆' : '茶', x + 21, -90, 14, '#633428');
  }
  rect(155, -166, 174, 113, '#633626');
  rect(
    161,
    -160,
    162,
    99,
    ['#a5baca', '#a4d7d5', '#fe9552', '#243169'][period],
  );
  for (let i = 0; i < 5; i++) {
    const x = 162 + i * 32;
    rect(x, -124 + (i % 2) * 11, 31, 57, i % 2 ? '#c77a52' : '#e3b47a');
    for (let j = 0; j < 3; j++)
      rect(x + 3 + j * 10, -100, 7, 15, period === 3 ? '#ffcf6b' : '#46606a');
    rect(x, -82, 31, 16, '#aa4031');
  }
  for (let j = 0; j < 4; j++) rect(159 + j * 54, -161, 5, 102, '#623826');
  rect(160, -132, 163, 5, '#74402e');
  for (let i = 0; i < 10; i++)
    rect(157 + i * 17, -165, 16, 12, i % 2 ? '#a63c28' : '#fff0c6');
}
document.fonts
  .load('12px "Fusion Pixel 12px Proportional zh_hans"')
  .then(() => (block.height = 0));


Promise.allSettled(Object.values(material).map(img=>img.decode())).then(()=>{
 block.height=0
 resize()
 requestAnimationFrame(tick)
})

export {};

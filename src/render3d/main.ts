import * as THREE from 'three';
import { createTrialLedger, STALLS } from '../trial/ledger';
import type { Stall } from '../trial/types';
import { TrialHud } from './hud';
import {
  ASSET_BASE,
  TEX_BASE,
  canvasTex,
  dropIn,
  dropInEmissive,
  makeAsphalt,
  makeFacade,
  makeGlow,
  makePlaster,
  makeRoof,
  makeSidewalk,
  makeSign,
  makeWoodFloor,
} from './textures';

/**
 * 《搞钱人生》3D 试玩竖切片（v1）。
 * 只验证镜头、尺度、遮挡、走路手感与「出租屋 → 夜市」的空间关系；
 * 不接经济系统，旧渲染器保留。
 */

const app = document.getElementById('app');
if (!app) throw new Error('#app not found');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1524);
scene.fog = new THREE.Fog(0x0d1524, 38, 110);

// 相机装置（参照 Sunmeadow Ranch 的 CameraRig）：FOV 34、俯角 30°、距离 34、前视 3.6m —— B 案冻结定稿；
// 跟随玩家并支持左键拖拽旋转/俯仰、滚轮缩放、R 复位视角。?fov=28 可临时试 FOV（对比用）。
// 定稿理由：角色可读性优先（约 72px）；10m 楼入画，12m 楼顶略出画（参考游戏本身也不追求整栋入画）。
const camQuery = new URLSearchParams(window.location.search);
const INITIAL_FOV = Math.min(70, Math.max(12, Number(camQuery.get('fov')) || 34));
const camera = new THREE.PerspectiveCamera(INITIAL_FOV, window.innerWidth / window.innerHeight, 0.1, 300);
const DEG = Math.PI / 180;
const CAM_RIG = {
  yaw: 0,
  yawTarget: 0,
  pitch: 30 * DEG,
  pitchTarget: 30 * DEG,
  distance: 34,
  distanceTarget: 34,
  minPitch: 5 * DEG,
  maxPitch: 80 * DEG,
  minDistance: 14,
  maxDistance: 90,
  yawLimit: 35 * DEG,
  followLambda: 5,
  followLambdaY: 3.5,
  rotateLambda: 7,
  pitchLambda: 6,
  zoomLambda: 6,
};
/** 是否处于出租屋室内固定机位模式（见 updateIndoorMode） */
let isIndoor = false;

// ---------- 灯光 ----------
scene.add(new THREE.HemisphereLight(0x44597a, 0x2c1e14, 0.95));

const key = new THREE.DirectionalLight(0xffe2bd, 2.2);
key.position.set(-16, 26, 18);
key.target.position.set(0, 0, -3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -34;
key.shadow.camera.right = 34;
key.shadow.camera.top = 34;
key.shadow.camera.bottom = -34;
key.shadow.camera.near = 1;
key.shadow.camera.far = 90;
key.shadow.bias = -0.0006;
scene.add(key, key.target);

// ---------- 工具 ----------
function tiled(tex: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

const asphalt = makeAsphalt();
const sidewalk = makeSidewalk();
const plaster = makePlaster();
const roofTex = makeRoof();
const wood = makeWoodFloor();
const glowTex = makeGlow();

function groundPlane(
  w: number,
  d: number,
  x: number,
  z: number,
  material: THREE.Material,
  y = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

// ---------- 地面：柏油路 + 两侧人行道 ----------
// 马路收窄到 6m，人行道加宽到 3m，摊位靠人行道外沿站
const ROAD_D = 6;
const WALK_D = 3;
const ROAD_EDGE = ROAD_D / 2;
const WALK_MID = ROAD_EDGE + WALK_D / 2;

const asphaltMat = new THREE.MeshStandardMaterial({
  map: tiled(asphalt, 25, ROAD_D / 2),
  roughness: 0.78,
  metalness: 0.05,
});
dropIn(`${TEX_BASE}/ground/asphalt.png`, { repeat: [25, ROAD_D / 2] }, (t) => {
  asphaltMat.map = t;
  asphaltMat.needsUpdate = true;
});
scene.add(groundPlane(50, ROAD_D, 0, 0, asphaltMat));

const walkMat = new THREE.MeshStandardMaterial({ map: tiled(sidewalk, 25, WALK_D / 2), roughness: 0.9 });
dropIn(`${TEX_BASE}/ground/sidewalk.png`, { repeat: [25, WALK_D / 2] }, (t) => {
  walkMat.map = t;
  walkMat.needsUpdate = true;
});
scene.add(groundPlane(50, WALK_D, 0, -WALK_MID, walkMat, 0.04));
scene.add(groundPlane(50, WALK_D, 0, WALK_MID, walkMat, 0.04));
// 地面兜底（暗色泥地）：铺到 260×220，转到侧后方也不露背景黑底（远端靠雾接到背景色）
scene.add(
  groundPlane(260, 220, 0, 0, new THREE.MeshStandardMaterial({ color: 0x171c26, roughness: 1 }), -0.02),
);

// ---------- 远景楼群剪影：填住场景四周边缘，转视角不露黑 ----------
const skylineMat = new THREE.MeshStandardMaterial({
  color: 0x1a2436,
  roughness: 1,
  emissive: 0x060b14,
  emissiveIntensity: 1,
});
const skylineWinMat = new THREE.MeshBasicMaterial({
  color: 0xffcf87,
  transparent: true,
  opacity: 0.5,
  side: THREE.DoubleSide,
});
function skylineBox(
  w: number,
  h: number,
  d: number,
  x: number,
  z: number,
  face: 'n' | 's' | 'e' | 'w',
): void {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skylineMat);
  m.position.set(x, h / 2, z);
  scene.add(m);
  // 朝场景内侧的零星亮窗，让远景楼在夜色里读得出轮廓
  const seed = Math.abs(Math.round(x * 3 + z * 7));
  for (let i = 0; i < 6; i++) {
    if ((seed + i * 5) % 4 === 0) continue;
    const wy = 3.5 + Math.floor(i / 2) * ((h - 7) / 3);
    const along = ((i % 2) - 0.5) * 0.45;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), skylineWinMat);
    if (face === 'n') win.position.set(x + along * w, wy, z + d / 2 + 0.06);
    else if (face === 's') {
      win.position.set(x + along * w, wy, z - d / 2 - 0.06);
      win.rotation.y = Math.PI;
    } else if (face === 'e') {
      win.position.set(x - w / 2 - 0.06, wy, z + along * d);
      win.rotation.y = -Math.PI / 2;
    } else {
      win.position.set(x + w / 2 + 0.06, wy, z + along * d);
      win.rotation.y = Math.PI / 2;
    }
    scene.add(win);
  }
}
// 北侧：现有临街楼后面一排更高的远景楼
for (let i = 0; i < 15; i++) {
  skylineBox(8, 15 + ((i * 7) % 11), 10, -64 + i * 9.2, -32, 'n');
}
// 南侧（默认背对相机，转过去时能看到）
for (let i = 0; i < 13; i++) {
  skylineBox(9, 12 + ((i * 5) % 9), 10, -62 + i * 10.3, 44, 's');
}
// 东、西两侧
for (let i = 0; i < 8; i++) {
  const z = -30 + i * 10;
  skylineBox(10, 13 + ((i * 5) % 10), 8, 48, z, 'e');
  skylineBox(10, 12 + ((i * 3) % 9), 8, -48, z, 'w');
}

// ---------- 建筑 ----------
const FRONT_Z = -6;
const DEPTH = 8;

const sideMat = new THREE.MeshStandardMaterial({
  map: tiled(plaster, 2, 2),
  color: 0x8b8f99,
  roughness: 0.95,
});
dropIn(`${TEX_BASE}/walls/plaster.png`, { repeat: [2, 2] }, (t) => {
  sideMat.map = t;
  sideMat.needsUpdate = true;
});
const roofMat = new THREE.MeshStandardMaterial({
  map: tiled(roofTex, 3, 3),
  color: 0x9aa0a8,
  roughness: 0.95,
});
dropIn(`${TEX_BASE}/walls/roof.png`, { repeat: [3, 3] }, (t) => {
  roofMat.map = t;
  roofMat.needsUpdate = true;
});
const bottomMat = new THREE.MeshStandardMaterial({ color: 0x15171b });

interface ShopDef {
  name: string;
  bg: string;
  fg: string;
  glow: number;
}

interface BuildingDef {
  x0: number;
  x1: number;
  h: number;
  base: string;
  seed: number;
  /** 贴图槽位后缀：facade_<key>.png / facade_<key>_emissive.png / sign_<key>.png */
  key: string;
  shop?: ShopDef;
}

const buildings: BuildingDef[] = [
  { x0: -24, x1: -17, h: 10, base: '#5d6068', seed: 11, key: 'b1' },
  { x0: -17, x1: -13, h: 7, base: '#6b5f55', seed: 12, key: 'pifa', shop: { name: '批发部', bg: '#2f4a7a', fg: '#ffe9b0', glow: 0x6aa0ff } },
  // -13 .. -8 是出租屋（挖开的单层房），不放楼体
  {
    x0: -8,
    x1: -2,
    h: 11,
    base: '#585c63',
    seed: 14,
    key: 'bianli',
    shop: { name: '深夜便利店', bg: '#1f5c4a', fg: '#d9ffe9', glow: 0x4dffb0 },
  },
  {
    x0: -2,
    x1: 5,
    h: 8,
    base: '#6a5c50',
    seed: 15,
    key: 'chaofen',
    shop: { name: '阿强炒粉', bg: '#7a2418', fg: '#ffe0a8', glow: 0xff7a4a },
  },
  {
    x0: 5,
    x1: 12,
    h: 12,
    base: '#555a64',
    seed: 16,
    key: 'yanjiu',
    shop: { name: '烟酒百货', bg: '#5a3b7a', fg: '#ffe4ff', glow: 0xc07aff },
  },
  {
    x0: 12,
    x1: 22,
    h: 9,
    base: '#61584e',
    seed: 17,
    key: 'wujin',
    shop: { name: '老张五金', bg: '#6b5a1f', fg: '#fff0b8', glow: 0xffd15a },
  },
];

for (const b of buildings) {
  const w = b.x1 - b.x0;
  const cx = (b.x0 + b.x1) / 2;
  const facade = makeFacade({
    widthM: w,
    heightM: b.h,
    base: b.base,
    seed: b.seed,
    shop: Boolean(b.shop),
    litRatio: 0.42,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: facade.texture,
    roughness: 0.9,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, b.h, DEPTH),
    [sideMat, sideMat, roofMat, bottomMat, frontMat, sideMat],
  );
  mesh.position.set(cx, b.h / 2, FRONT_Z - DEPTH / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  // 亮窗叠加一点自发光，代替 bloom；正式立面一到位就把它撤掉，改吃 _emissive.png
  const overlays: THREE.Mesh[] = [];
  for (const win of facade.litWindows) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(win.w, win.h),
      new THREE.MeshBasicMaterial({
        color: 0xffc07a,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    p.position.set(b.x0 + win.x, win.y, FRONT_Z + 0.012);
    scene.add(p);
    overlays.push(p);
  }
  dropIn(`${TEX_BASE}/walls/facade_${b.key}.png`, { wrap: 'clamp' }, (t) => {
    frontMat.map = t;
    frontMat.needsUpdate = true;
    for (const p of overlays) scene.remove(p);
  });
  dropInEmissive(`${TEX_BASE}/walls/facade_${b.key}_emissive.png`, frontMat);

  if (b.shop) {
    const shop = b.shop;
    const signW = Math.min(w - 1.2, 4.4);
    const signH = 0.62;
    const signMat = new THREE.MeshBasicMaterial({
      map: makeSign(shop.name, shop.bg, shop.fg, signW, signH),
      fog: false,
    });
    dropIn(`${TEX_BASE}/signs/sign_${b.key}.png`, { wrap: 'clamp' }, (t) => {
      signMat.map = t;
      signMat.needsUpdate = true;
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
    sign.position.set(cx, 2.72, FRONT_Z + 0.02);
    scene.add(sign);

    // 招牌光晕
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: shop.glow,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    s.scale.set(signW * 1.9, signH * 4.2, 1);
    s.position.set(cx, 2.7, FRONT_Z + 0.05);
    scene.add(s);

    const pl = new THREE.PointLight(shop.glow, 24, 12, 2);
    pl.position.set(cx, 2.5, FRONT_Z + 1.2);
    scene.add(pl);
  }
}

// 南侧街对面的楼体：转到侧后方（yaw ±60°）时补住画面，不露空场/黑底
// 放在 z=20..28（默认相机 z≈26 在其上方飞过，不挡街面），高度压到 7–10m
const southRow = [
  { x0: -26, x1: -18, h: 9, seed: 31 },
  { x0: -18, x1: -10, h: 10, seed: 32 },
  { x0: -10, x1: -4, h: 8, seed: 33 },
  { x0: -4, x1: 4, h: 9, seed: 34 },
  { x0: 4, x1: 12, h: 10, seed: 35 },
  { x0: 12, x1: 24, h: 8, seed: 36 },
];
for (const sb of southRow) {
  const w = sb.x1 - sb.x0;
  const cx = (sb.x0 + sb.x1) / 2;
  const facade = makeFacade({
    widthM: w,
    heightM: sb.h,
    base: '#4e5460',
    seed: sb.seed,
    shop: false,
    litRatio: 0.34,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: facade.texture,
    roughness: 0.9,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, sb.h, 8),
    [sideMat, sideMat, roofMat, bottomMat, sideMat, frontMat],
  );
  mesh.position.set(cx, sb.h / 2, 24);
  scene.add(mesh);
}

// ---------- 出租屋（剖开的单层房：屋顶与近侧墙消失） ----------
const ROOM = { x0: -13, x1: -8, z0: -10, z1: -6, h: 2.8 };
const roomCx = (ROOM.x0 + ROOM.x1) / 2;
const roomCz = (ROOM.z0 + ROOM.z1) / 2;
const roomWallMat = new THREE.MeshStandardMaterial({
  map: tiled(plaster, 2.2, 1.4),
  color: 0x8a7660,
  roughness: 0.95,
});
dropIn(`${TEX_BASE}/walls/plaster.png`, { repeat: [2.2, 1.4] }, (t) => {
  roomWallMat.map = t;
  roomWallMat.needsUpdate = true;
});

/**
 * 墙顶切面：一张 64×64，横向 2m 一铺、纵向整张压满 0.2m 墙厚。
 * 没有正式图时用深色灰泥顶着，避免切面像纸片。
 */
function cutMaterial(repeatX: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: tiled(plaster, repeatX, 1),
    color: 0x4a4238,
    roughness: 1,
  });
  dropIn(`${TEX_BASE}/walls/wall_cut.png`, { repeat: [repeatX, 1] }, (t) => {
    t.wrapT = THREE.ClampToEdgeWrapping;
    m.map = t;
    m.needsUpdate = true;
  });
  return m;
}

const roomFloorMat = new THREE.MeshStandardMaterial({ map: tiled(wood, 2.5, 2), roughness: 0.85 });
dropIn(`${TEX_BASE}/ground/wood_floor.png`, { repeat: [2.5, 2] }, (t) => {
  roomFloorMat.map = t;
  roomFloorMat.needsUpdate = true;
});
const roomFloor = groundPlane(
  ROOM.x1 - ROOM.x0,
  ROOM.z1 - ROOM.z0,
  roomCx,
  roomCz,
  roomFloorMat,
  0.06,
);
scene.add(roomFloor);

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

/** 剖开的墙：六面里只有顶面用切面贴图，其它五面用墙面贴图 */
function wallBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  cut: THREE.Material,
): void {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [roomWallMat, roomWallMat, cut, roomWallMat, roomWallMat, roomWallMat],
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
}

// 三面墙（近侧/南侧和屋顶不建），墙厚 0.2m，顶面露出切断面
wallBox(5, ROOM.h, 0.2, roomCx, ROOM.h / 2, ROOM.z0 + 0.1, cutMaterial(2.5));
wallBox(0.2, ROOM.h, 4, ROOM.x0 + 0.1, ROOM.h / 2, roomCz, cutMaterial(2));
wallBox(0.2, ROOM.h, 4, ROOM.x1 - 0.1, ROOM.h / 2, roomCz, cutMaterial(2));

// 后墙小窗（暖光）
const roomWindow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.2, 1.1),
  new THREE.MeshBasicMaterial({ color: 0xffb968, fog: false }),
);
roomWindow.position.set(roomCx + 0.4, 1.65, ROOM.z0 + 0.22);
scene.add(roomWindow);
box(1.24, 0.06, 0.04, roomCx + 0.4, 1.65, ROOM.z0 + 0.25, bottomMat, false);
box(0.06, 1.1, 0.04, roomCx + 0.4, 1.65, ROOM.z0 + 0.25, bottomMat, false);
box(1.36, 1.24, 0.05, roomCx + 0.4, 1.65, ROOM.z0 + 0.2, new THREE.MeshStandardMaterial({ color: 0x2a1d12 }), false);

// 床
box(1.5, 0.34, 2.1, -12.0, 0.23, -8.9, new THREE.MeshStandardMaterial({ color: 0x3a2a1c }));
box(1.4, 0.18, 2.0, -12.0, 0.49, -8.9, new THREE.MeshStandardMaterial({ color: 0x4d5c7d }));
box(0.8, 0.14, 0.42, -12.0, 0.62, -9.72, new THREE.MeshStandardMaterial({ color: 0xb9b4a5 }));

// 桌子
box(1.25, 0.06, 0.72, -9.45, 0.76, -8.55, new THREE.MeshStandardMaterial({ color: 0x4b341e }));
for (const dx of [-0.55, 0.55]) {
  for (const dz of [-0.29, 0.29]) {
    box(0.06, 0.76, 0.06, -9.45 + dx, 0.38, -8.55 + dz, new THREE.MeshStandardMaterial({ color: 0x33230f }));
  }
}
// 桌上的台灯
box(0.16, 0.02, 0.16, -9.75, 0.8, -8.7, new THREE.MeshStandardMaterial({ color: 0x22252a }));
const lampShade = new THREE.Mesh(
  new THREE.CylinderGeometry(0.07, 0.12, 0.18, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffc27a, side: THREE.DoubleSide, fog: false }),
);
lampShade.position.set(-9.75, 0.94, -8.7);
scene.add(lampShade);
const deskLight = new THREE.PointLight(0xffb066, 6, 5, 2);
deskLight.position.set(-9.7, 1.0, -8.6);
scene.add(deskLight);

// 地毯（正式贴图：旧地毯；贴图就位后材质底色回到白色，避免相乘变暗）
const rugMat = new THREE.MeshStandardMaterial({ color: 0x5c2520, roughness: 0.95 });
dropIn(`${TEX_BASE}/props/room_rug.png`, { wrap: 'clamp' }, (t) => {
  rugMat.map = t;
  rugMat.color.set(0xffffff);
  rugMat.needsUpdate = true;
});
const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.35), rugMat);
rug.rotation.x = -Math.PI / 2;
rug.position.set(-10.4, 0.085, -7.25);
rug.receiveShadow = true;
scene.add(rug);

// 格纹棉被：盖在床垫顶面（0.585m），整张不缩放
const bedSheetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
dropIn(`${TEX_BASE}/props/bed_sheet.png`, { wrap: 'clamp' }, (t) => {
  bedSheetMat.map = t;
  bedSheetMat.needsUpdate = true;
});
const bedSheet = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.0), bedSheetMat);
bedSheet.rotation.x = -Math.PI / 2;
bedSheet.position.set(-12.0, 0.585, -8.9);
bedSheet.receiveShadow = true;
scene.add(bedSheet);

// 屋内主灯
const roomLight = new THREE.PointLight(0xffb066, 16, 9, 2);
roomLight.position.set(-10.4, 2.25, -8.1);
scene.add(roomLight);
const roomBulb = new THREE.Mesh(
  new THREE.SphereGeometry(0.06, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xffd699, fog: false }),
);
roomBulb.position.set(-10.4, 2.3, -8.1);
scene.add(roomBulb);

// ---------- 路灯 ----------
function streetLamp(x: number, z: number): void {
  const metal = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.7 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8), metal);
  pole.position.set(x, 2.3, z);
  pole.castShadow = true;
  scene.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), metal);
  arm.position.set(x + 0.4, 4.55, z);
  scene.add(arm);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }),
  );
  head.position.set(x + 0.82, 4.48, z);
  scene.add(head);
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffb066,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  s.scale.set(3.2, 3.2, 1);
  s.position.set(x + 0.82, 4.45, z);
  scene.add(s);
  const l = new THREE.PointLight(0xffb066, 58, 17, 2);
  l.position.set(x + 0.82, 4.3, z);
  scene.add(l);
}
// 灯杆落在门店与门店之间，避免竖向遮挡招牌（上一版便利店招牌被灯杆挡字）
for (const x of [-19.8, -1.85, 4.95, 12.6, 20.0]) streetLamp(x, FRONT_Z + 1.3);

// ---------- 摊位 ----------
interface StallDef {
  x: number;
  z: number;
  name: string;
  color: string;
  accent: string;
  /** 槽位后缀：props/stall_awning_<key>.png、signs/stall_<key>.png */
  key: 'alley' | 'market';
  /** 摊车灯：巷口冷暗低亮，夜市口暖亮 */
  light: number;
  lightPower: number;
  glowPower: number;
}

const stalls: StallDef[] = [
  {
    x: -3.2,
    z: -WALK_MID,
    name: '巷口炒粉',
    color: '#3c4a5e',
    accent: '#9fb0c4',
    key: 'alley',
    light: 0x9fb6d6,
    lightPower: 8,
    glowPower: 0.32,
  },
  {
    x: 9,
    z: -WALK_MID,
    name: '夜市烧烤',
    color: '#b5532a',
    accent: '#ffe6b0',
    key: 'market',
    light: 0xffa85a,
    lightPower: 20,
    glowPower: 0.7,
  },
];

// 摊车台面：两张摊共用同一张可平铺拼板贴图
const counterTopMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
dropIn(`${TEX_BASE}/props/stall_counter_top.png`, { wrap: 'clamp' }, (t) => {
  counterTopMat.map = t;
  counterTopMat.needsUpdate = true;
});

function awningTexture(a: string, b: string): THREE.CanvasTexture {
  return canvasTex(
    32,
    32,
    (ctx) => {
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = b;
      ctx.fillRect(0, 0, 16, 32);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 28, 32, 4);
    },
    true,
  );
}

function createStall(s: StallDef): void {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5b432a, roughness: 0.9 });
  dropIn(`${TEX_BASE}/props/stall_wood.png`, { repeat: [1, 1] }, (t) => {
    woodMat.map = t;
    woodMat.color.set(0xffffff);
    woodMat.needsUpdate = true;
  });
  box(1.9, 0.82, 0.95, s.x, 0.42, s.z, woodMat);
  box(2.05, 0.08, 1.08, s.x, 0.88, s.z, new THREE.MeshStandardMaterial({ color: 0xb08d5e }));
  // 台面拼板贴图盖在最上层（与 2.05m×1.08m 台面同尺寸）
  const counterTop = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.08), counterTopMat);
  counterTop.rotation.x = -Math.PI / 2;
  counterTop.position.set(s.x, 0.925, s.z);
  counterTop.receiveShadow = true;
  scene.add(counterTop);
  // 支杆
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33 });
  for (const dx of [-0.9, 0.9]) {
    for (const dz of [-0.45, 0.45]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), poleMat);
      p.position.set(s.x + dx, 1.1 + 0.05, s.z + dz);
      scene.add(p);
    }
  }
  // 雨棚
  const awningMat = new THREE.MeshStandardMaterial({
    map: awningTexture(s.color, s.accent),
    roughness: 0.9,
  });
  dropIn(`${TEX_BASE}/props/stall_awning_${s.key}.png`, { repeat: [1, 1] }, (t) => {
    awningMat.map = t;
    awningMat.needsUpdate = true;
  });
  const canopy = box(2.25, 0.07, 1.5, s.x, 2.28, s.z + 0.15, awningMat);
  canopy.rotation.x = -0.08;
  // 摊车灯
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshBasicMaterial({ color: s.light, fog: false }),
  );
  bulb.position.set(s.x, 2.0, s.z + 0.35);
  scene.add(bulb);
  const sglow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: s.light,
      transparent: true,
      opacity: s.glowPower,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  sglow.scale.set(2.4, 2.4, 1);
  sglow.position.copy(bulb.position);
  scene.add(sglow);
  const light = new THREE.PointLight(s.light, s.lightPower, 7, 2);
  light.position.set(s.x, 1.95, s.z + 0.4);
  scene.add(light);

  // 摊位招牌
  const signMat = new THREE.MeshBasicMaterial({
    map: makeSign(s.name, s.color, s.accent, 1.5, 0.42),
    fog: false,
  });
  dropIn(`${TEX_BASE}/signs/stall_${s.key}.png`, { wrap: 'clamp' }, (t) => {
    signMat.map = t;
    signMat.needsUpdate = true;
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), signMat);
  // 招牌挂在棚前沿、正面朝镜头（+z）：棚檐前沿在 z+0.90，挂得太靠里会被棚檐吃掉上半截
  sign.position.set(s.x, 1.94, s.z + 0.9);
  scene.add(sign);

  // 台上的货
  const goods = [0xd14b3a, 0xe0b04a, 0x7eb36a, 0xc98a54];
  for (let i = 0; i < 4; i++) {
    box(
      0.28,
      0.16,
      0.3,
      s.x - 0.6 + i * 0.4,
      1.0,
      s.z + 0.05,
      new THREE.MeshStandardMaterial({ color: goods[i], roughness: 0.8 }),
    );
  }
}
stalls.forEach(createStall);

// ---------- 前景树篱（像素立牌，压住画面下缘，制造纵深） ----------
// 贴图槽位 props/plant_fg.png：128×64 = 4m×2m 一丛树篱。
// 低多边形树只做占位：树篱贴图加载成功后整组隐藏（404 就继续看占位）。
const treeFallback = new THREE.Group();
scene.add(treeFallback);

function tree(x: number, z: number, r: number): void {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.07, r * 0.11, r * 1.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x2a2016 }),
  );
  trunk.position.set(x, r * 0.7, z);
  treeFallback.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x24331e,
    roughness: 1,
    flatShading: true,
  });
  const a = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leafMat);
  a.position.set(x, r * 1.9, z);
  a.scale.y = 0.82;
  a.castShadow = true;
  treeFallback.add(a);
  const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.72, 0), leafMat);
  b.position.set(x + r * 0.55, r * 2.2, z - r * 0.25);
  treeFallback.add(b);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.66, 0), leafMat);
  c.position.set(x - r * 0.65, r * 1.75, z - r * 0.2);
  treeFallback.add(c);
}
tree(-21, 10.2, 2.3);
tree(-16, 11.2, 2.0);
tree(-10.5, 10.6, 2.2);
tree(-4.5, 11.4, 1.9);
tree(1.5, 10.4, 2.1);
tree(7.5, 11, 2.0);
tree(13, 10.4, 2.2);
tree(19, 11.2, 2.0);

/** 前景树篱立牌：同 32px/m 口径，4m×2m 一张，交错一点 z 做前后层次 */
const hedges: THREE.Mesh[] = [];
{
  const hedgeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const hedgeGeo = new THREE.PlaneGeometry(4, 2);
  let i = 0;
  for (let x = -22; x <= 22; x += 3.8, i++) {
    // 远排：拉远镜头时仍能看到前景绿篱
    const far = new THREE.Mesh(hedgeGeo, hedgeMat);
    far.position.set(x, 1, 10.3 + (i % 2) * 0.7);
    far.visible = false;
    scene.add(far);
    hedges.push(far);
    // 近排：新低机位默认画幅里压在画面底部（约 83–96% 高度），压住空路面
    const near = new THREE.Mesh(hedgeGeo, hedgeMat);
    near.position.set(x + 1.1, 1, 6.4 + (i % 2) * 0.45);
    near.visible = false;
    scene.add(near);
    hedges.push(near);
    // 中排：新视距下补住 79–86% 那一段空隙
    const mid = new THREE.Mesh(hedgeGeo, hedgeMat);
    mid.position.set(x + 0.5, 1, 8.2 + (i % 2) * 0.45);
    mid.visible = false;
    scene.add(mid);
    hedges.push(mid);
  }
  dropIn(`${TEX_BASE}/props/plant_fg.png`, { wrap: 'clamp' }, (t) => {
    hedgeMat.map = t;
    hedgeMat.emissiveMap = t;
    hedgeMat.emissive = new THREE.Color(0xffffff);
    hedgeMat.emissiveIntensity = 0.16;
    hedgeMat.needsUpdate = true;
    treeFallback.visible = false;
    for (const h of hedges) h.visible = true;
  });
}

// ---------- 人物立牌 ----------
/** 横排序列帧：128×64 = 4 帧 32×64；64×64 = 2 帧 32×64。 */
function loadStrip(mat: THREE.MeshStandardMaterial, url: string, frames: number): void {
  new THREE.TextureLoader().load(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1 / frames, 1);
    t.needsUpdate = true;
    mat.userData.stripReady = true;
    mat.userData.strip = t;
    mat.userData.frames = frames;
    mat.map = t;
    mat.emissiveMap = t;
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveIntensity = 0.26;
    mat.color.set(0xffffff);
    mat.needsUpdate = true;
  });
}
function billboard(
  url: string,
  x: number,
  z: number,
  heightM: number,
  fallback: number,
  stripFrames = 0,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: fallback,
    roughness: 0.9,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(heightM * 0.48, heightM), mat);
  mesh.position.set(x, heightM / 2, z);
  mesh.userData.baseY = heightM / 2;
  scene.add(mesh);

  // 脚底接触阴影
  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(heightM * 0.28, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(x, 0.02, z);
  scene.add(contact);
  // 记到立牌上，每帧跟网格同步位置（否则角色走动后影子留在出生点）
  mesh.userData.contact = contact;

  const img = new Image();
  if (stripFrames > 1) {
    // 横排序列帧（如 NPC 4 帧走路、2 帧待机）：直接按帧裁切，不做单张压缩
    loadStrip(mat, url, stripFrames);
  } else {
    img.onload = () => {
      // 已经有走路 strip 顶上来了就别再用单张立绘盖回去
      if (mat.userData.stripReady) return;
      // 源图 140×293 → 压到 64px 高，和 32px/m 的场景密度对齐
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 32, 64);
      ctx.drawImage(img, 0, 0, 32, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      mat.map = tex;
      mat.emissiveMap = tex;
      mat.emissive = new THREE.Color(0xffffff);
      mat.emissiveIntensity = 0.26;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    };
    img.src = url;
  }
  return mesh;
}

const player = billboard(`${ASSET_BASE}/assets/sprites/hero/urban_village_youth.png`, -4.5, 0.6, 1.8, 0xc9d4e6);
const npcs = [
  billboard(`${TEX_BASE}/sprites/npc_commuter_walk.png`, 1.5, 2.9, 1.76, 0xb9c2cc, 4),
  billboard(`${TEX_BASE}/sprites/npc_student_walk.png`, 6.2, -2.4, 1.68, 0xd7c39a, 4),
  billboard(`${TEX_BASE}/sprites/npc_auntie_walk.png`, 12.4, 2.9, 1.7, 0xc2a6a6, 4),
  billboard(`${TEX_BASE}/sprites/npc_office_lady_walk.png`, -14.4, 1.2, 1.74, 0xb0b8c6, 4),
];

/** Batch 2 的两位待机 NPC：批发部老板、收租房东 */
const bystanders = [
  billboard(`${TEX_BASE}/sprites/npc_pifa_boss.png`, -15.6, -5.4, 1.7, 0x6b5f55, 2),
  billboard(`${TEX_BASE}/sprites/npc_landlord.png`, -7.2, -5.45, 1.72, 0x8a7660, 2),
];

/** 城中村街景道具：透明立牌，贴图到了才显示，未到就留空 */
const props: THREE.Mesh[] = [];
function propPlane(url: string, x: number, z: number, w: number, h: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = true;
  props.push(mesh);
  mesh.visible = false;
  dropIn(url, { wrap: 'clamp' }, (t) => {
    mat.map = t;
    mat.emissiveMap = t;
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveIntensity = 0.12;
    mat.needsUpdate = true;
    mesh.visible = true;
  });
  scene.add(mesh);
  return mesh;
}

propPlane(`${TEX_BASE}/props/ebike_parked.png`, -7.6, 2.3, 2.0, 1.5);
propPlane(`${TEX_BASE}/props/crate_drink.png`, -16.7, -5.55, 1.0, 1.0);
propPlane(`${TEX_BASE}/props/crate_snack.png`, -14.35, -5.55, 1.0, 1.0);
propPlane(`${TEX_BASE}/props/stool_set.png`, 3.4, -5.1, 1.5, 1.0);
propPlane(`${TEX_BASE}/props/trash_bin.png`, -8.2, -5.05, 1.0, 1.5);
propPlane(`${TEX_BASE}/props/trash_bin.png`, 12.2, -5.05, 1.0, 1.5);
propPlane(`${TEX_BASE}/props/crate_snack.png`, 8.1, -5.15, 1.0, 1.0);
// 低机位近景道具：摆在南侧人行道边，填补底部空路面
propPlane(`${TEX_BASE}/props/ebike_parked.png`, -11.5, 5.3, 2.0, 1.5);
propPlane(`${TEX_BASE}/props/stool_set.png`, 4.4, 5.2, 1.5, 1.0);
propPlane(`${TEX_BASE}/props/trash_bin.png`, 10.6, 5.5, 1.0, 1.5);
propPlane(`${TEX_BASE}/props/crate_drink.png`, -3.2, 5.6, 1.0, 1.0);
propPlane(`${TEX_BASE}/props/ebike_parked.png`, 14.2, 5.35, 2.0, 1.5);

player.position.set(-4.5, 0.9, 0.6);

/**
 * 主角走路 strip：/assets/tex3d/sprites/hero_walk.png
 * 128×64 横排 4 帧（每帧 32×64，朝右），朝左时水平镜像；没放文件就继续用单张立绘。
 */
interface WalkStrip {
  tex: THREE.Texture;
  frames: number;
}
let heroStrip: WalkStrip | null = null;
let heroFacing = 1;
{
  const mat = player.material as THREE.MeshStandardMaterial;
  new THREE.TextureLoader().load(
    `${TEX_BASE}/sprites/hero_walk.png`,
    (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(1 / 4, 1);
      t.needsUpdate = true;
      mat.userData.stripReady = true;
      heroStrip = { tex: t, frames: 4 };
      mat.map = t;
      mat.emissiveMap = t;
      mat.emissive = new THREE.Color(0xffffff);
      mat.emissiveIntensity = 0.26;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    },
    undefined,
    () => {
      /* 没交 strip 就先看立绘 */
    },
  );
}

// NPC 沿街来回走：4 帧 strip 循环，朝左时水平镜像
interface Walker {
  mesh: THREE.Mesh;
  minX: number;
  maxX: number;
  dir: number;
  speed: number;
  phase: number;
}
const walkers: Walker[] = [
  { mesh: npcs[0], minX: -2.5, maxX: 5.4, dir: 1, speed: 1.15, phase: 0.3 },
  { mesh: npcs[1], minX: 2.0, maxX: 10.2, dir: -1, speed: 0.95, phase: 1.7 },
  { mesh: npcs[2], minX: 8.0, maxX: 16.0, dir: 1, speed: 1.05, phase: 2.4 },
  { mesh: npcs[3], minX: -19.0, maxX: -10.0, dir: -1, speed: 1.0, phase: 0.9 },
];

// ---------- 输入 ----------
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat) tryInteract();
  if (e.code === 'KeyR' && !e.repeat && !isIndoor) {
    // 一键复位视角
    CAM_RIG.yawTarget = 0;
    CAM_RIG.pitchTarget = 30 * DEG;
    CAM_RIG.distanceTarget = 34;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// 相机操作：左键拖拽旋转/俯仰，滚轮缩放（参照 Sunmeadow Ranch CameraRig 的手感）
let camDragging = false;
let camLastX = 0;
let camLastY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || uiPaused || isIndoor) return;
  camDragging = true;
  camLastX = e.clientX;
  camLastY = e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!camDragging) return;
  const ddx = e.clientX - camLastX;
  const ddy = e.clientY - camLastY;
  camLastX = e.clientX;
  camLastY = e.clientY;
  CAM_RIG.yawTarget = Math.max(
    -CAM_RIG.yawLimit,
    Math.min(CAM_RIG.yawLimit, CAM_RIG.yawTarget - ddx * 0.006),
  );
  CAM_RIG.pitchTarget = Math.max(
    CAM_RIG.minPitch,
    Math.min(CAM_RIG.maxPitch, CAM_RIG.pitchTarget + ddy * 0.004),
  );
});
const endCamDrag = (): void => {
  camDragging = false;
};
renderer.domElement.addEventListener('pointerup', endCamDrag);
renderer.domElement.addEventListener('pointercancel', endCamDrag);
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (uiPaused || isIndoor) return;
    CAM_RIG.distanceTarget = Math.max(
      CAM_RIG.minDistance,
      Math.min(CAM_RIG.maxDistance, CAM_RIG.distanceTarget + e.deltaY * 0.012),
    );
  },
  { passive: false },
);

const isWalkable = (x: number, z: number): boolean => {
  if (x < -22 || x > 22 || z < -9.8 || z > 6.3) return false;
  if (z < -5.3) return x > -12.6 && x < -8.4; // 只有出租屋里可以越过建筑线
  return true;
};

// ---------- HUD / 独立试玩账本 ----------
const ledger = createTrialLedger();
const hudRoot = document.getElementById('hud');
if (!hudRoot) throw new Error('#hud not found');
let uiPaused = false;
const hud = new TrialHud(hudRoot, ledger, (open) => {
  uiPaused = open;
});

interface InteractPoint {
  kind: 'purchase' | Stall;
  x: number;
  z: number;
  radius: number;
}
const interactPoints: InteractPoint[] = [
  { kind: 'purchase', x: -15, z: -4.9, radius: 2.2 },
  { kind: 'alley', x: stalls[0].x, z: stalls[0].z, radius: 2.3 },
  { kind: 'market', x: stalls[1].x, z: stalls[1].z, radius: 2.3 },
];

function nearestInteract(): InteractPoint | null {
  let best: InteractPoint | null = null;
  let bestDist = Infinity;
  for (const point of interactPoints) {
    const dist = Math.hypot(point.x - player.position.x, point.z - player.position.z);
    if (dist < point.radius && dist < bestDist) {
      best = point;
      bestDist = dist;
    }
  }
  return best;
}

function tryInteract(): void {
  if (hud.isPanelOpen()) return;
  const target = nearestInteract();
  if (!target) return;
  if (target.kind === 'purchase') {
    const phase = ledger.getState().phase;
    if (phase === 'home' || phase === 'purchase' || phase === 'chooseStall') hud.openPurchase();
    return;
  }
  hud.openStall(target.kind);
}

// ---------- 相机与循环 ----------
const GAME_MINUTES_PER_SECOND = 0.5;
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(player.position.x, 1.0, player.position.z);
const headPos = new THREE.Vector3();
let moving = false;

/** 相机焦点相对玩家往前（场景里 -z）偏一点：玩家落在画面中心偏下 ~58%，底部不被空路面占满 */
const LOOK_AHEAD = 3.6;

// ---------- 室内固定机位（出租屋）：低机位正对后墙，禁旋转/缩放 ----------
const INDOOR_FOCUS = new THREE.Vector3(roomCx, 1.35, roomCz - 0.3);
const INDOOR_PITCH = 12 * DEG;
const INDOOR_DISTANCE = 6.8;
let outdoorRig = { yawTarget: 0, pitchTarget: 30 * DEG, distanceTarget: 34 };

/** 进出出租屋时在「室外跟随」与「室内固定构图」之间切换（由阻尼平滑过渡） */
function updateIndoorMode(): void {
  const nowIndoor =
    player.position.z < -5.6 &&
    player.position.x > ROOM.x0 + 0.2 &&
    player.position.x < ROOM.x1 - 0.2;
  if (nowIndoor === isIndoor) return;
  isIndoor = nowIndoor;
  // 室内构图里隐藏门外待机 NPC（如房东）及其脚底阴影，避免落进室内前景
  for (const b of bystanders) {
    b.visible = !isIndoor;
    const contact = b.userData.contact as THREE.Mesh | undefined;
    if (contact) contact.visible = !isIndoor;
  }
  if (isIndoor) {
    outdoorRig = {
      yawTarget: CAM_RIG.yawTarget,
      pitchTarget: CAM_RIG.pitchTarget,
      distanceTarget: CAM_RIG.distanceTarget,
    };
    CAM_RIG.yawTarget = 0;
    CAM_RIG.pitchTarget = INDOOR_PITCH;
    CAM_RIG.distanceTarget = INDOOR_DISTANCE;
  } else {
    CAM_RIG.yawTarget = outdoorRig.yawTarget;
    CAM_RIG.pitchTarget = outdoorRig.pitchTarget;
    CAM_RIG.distanceTarget = outdoorRig.distanceTarget;
  }
}

/** 跟随相机：焦点阻尼跟随玩家，yaw/pitch/distance 平滑到目标值，焦点钳制在场景边界内 */
function updateCameraRig(dt: number, snap = false): void {
  if (snap) {
    if (isIndoor) camTarget.copy(INDOOR_FOCUS);
    else camTarget.set(player.position.x, 1.0, player.position.z - LOOK_AHEAD);
    CAM_RIG.yaw = CAM_RIG.yawTarget;
    CAM_RIG.pitch = CAM_RIG.pitchTarget;
    CAM_RIG.distance = CAM_RIG.distanceTarget;
  } else {
    if (isIndoor) headPos.copy(INDOOR_FOCUS);
    else headPos.set(player.position.x, 1.0, player.position.z - LOOK_AHEAD);
    const k = 1 - Math.exp(-CAM_RIG.followLambda * dt);
    const ky = 1 - Math.exp(-CAM_RIG.followLambdaY * dt);
    camTarget.x += (headPos.x - camTarget.x) * k;
    camTarget.y += (headPos.y - camTarget.y) * ky;
    camTarget.z += (headPos.z - camTarget.z) * k;
    CAM_RIG.yaw += (CAM_RIG.yawTarget - CAM_RIG.yaw) * (1 - Math.exp(-CAM_RIG.rotateLambda * dt));
    CAM_RIG.pitch +=
      (CAM_RIG.pitchTarget - CAM_RIG.pitch) * (1 - Math.exp(-CAM_RIG.pitchLambda * dt));
    CAM_RIG.distance +=
      (CAM_RIG.distanceTarget - CAM_RIG.distance) * (1 - Math.exp(-CAM_RIG.zoomLambda * dt));
  }
  // 焦点限制在场景内，避免镜头跟出边界或穿到建筑背后
  camTarget.x = Math.max(-22, Math.min(22, camTarget.x));
  camTarget.z = Math.max(-12, Math.min(7.6, camTarget.z));
  const cp = Math.cos(CAM_RIG.pitch);
  const sp = Math.sin(CAM_RIG.pitch);
  camera.position.set(
    camTarget.x + CAM_RIG.distance * cp * Math.sin(CAM_RIG.yaw),
    camTarget.y + CAM_RIG.distance * sp,
    camTarget.z + CAM_RIG.distance * cp * Math.cos(CAM_RIG.yaw),
  );
  // 机位基准与 lookAt 共用同一焦点（camTarget.y），实际俯角与设定值一致
  camera.lookAt(camTarget.x, camTarget.y, camTarget.z);
}

function frame(): void {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  let dx = 0;
  let dz = 0;
  if (!uiPaused) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) dz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  }
  moving = dx !== 0 || dz !== 0;
  // 移动方向跟随相机 yaw：拖拽转视角后，W 仍朝画面上方走
  const camCos = Math.cos(CAM_RIG.yaw);
  const camSin = Math.sin(CAM_RIG.yaw);
  const worldDx = dx * camCos + dz * camSin;
  const worldDz = -dx * camSin + dz * camCos;
  if (moving) {
    const len = Math.hypot(worldDx, worldDz);
    const speed = 3.4 * dt;
    const nx = player.position.x + (worldDx / len) * speed;
    const nz = player.position.z + (worldDz / len) * speed;
    // 分轴碰撞：先 X 后 Z
    if (isWalkable(nx, player.position.z)) player.position.x = nx;
    if (isWalkable(player.position.x, nz)) player.position.z = nz;
  }

  // 走路时轻微上下起伏（像素立牌的呼吸感）
  player.position.y = 0.9 + (moving ? Math.abs(Math.sin(t * 9)) * 0.035 : 0);
  if (worldDx !== 0) heroFacing = worldDx > 0 ? 1 : -1;
  if (heroStrip) {
    const f = moving ? Math.floor(t * 8) % heroStrip.frames : 0;
    heroStrip.tex.offset.x = f / heroStrip.frames;
    player.scale.x = heroFacing;
  }

  // NPC 沿 x 来回走，4 帧走路 strip 循环
  for (const walker of walkers) {
    walker.mesh.position.x += walker.dir * walker.speed * dt;
    if (walker.mesh.position.x >= walker.maxX) {
      walker.mesh.position.x = walker.maxX;
      walker.dir = -1;
    } else if (walker.mesh.position.x <= walker.minX) {
      walker.mesh.position.x = walker.minX;
      walker.dir = 1;
    }
    walker.mesh.position.y =
      (walker.mesh.userData.baseY as number) + Math.abs(Math.sin(t * 8 + walker.phase)) * 0.03;
    walker.mesh.scale.x = walker.dir >= 0 ? 1 : -1;
    const mat = walker.mesh.material as THREE.MeshStandardMaterial;
    const strip = mat.userData.strip as THREE.Texture | undefined;
    if (strip) {
      const frames = (mat.userData.frames as number) || 4;
      strip.offset.x = (Math.floor(t * 7 + walker.phase * 3) % frames) / frames;
    }
  }
  // 批发部老板 / 收租房东：2 帧待机
  bystanders.forEach((bystander, index) => {
    const mat = bystander.material as THREE.MeshStandardMaterial;
    const strip = mat.userData.strip as THREE.Texture | undefined;
    if (strip) {
      const frames = (mat.userData.frames as number) || 2;
      strip.offset.x = (Math.floor(t * 1.1 + index * 0.7) % frames) / frames;
    }
  });

  if (!uiPaused) {
    const report = ledger.advance(dt * GAME_MINUTES_PER_SECOND);
    if (report.feedback.length > 0) {
      hud.pushFeedback(report.feedback[report.feedback.length - 1]);
    }
  }

  // 交互提示 + HUD 快照
  const near = nearestInteract();
  const phase = ledger.getState().phase;
  if (near) {
    if (near.kind === 'purchase') {
      hud.setHint(
        phase === 'home' || phase === 'purchase' || phase === 'chooseStall'
          ? 'E 批发部 · 进货'
          : 'WASD / 方向键 走动',
      );
    } else {
      const stallName = STALLS[near.kind].label;
      hud.setHint(
        phase === 'selling'
          ? `E ${stallName} · 调价 / 收摊`
          : phase === 'settlement'
            ? `E ${stallName} · 结算交租`
            : `E ${stallName} · 摆摊`,
      );
    }
  } else {
    hud.setHint('WASD / 方向键 走动 · E 交互');
  }
  hud.update();

  // 立牌只绕 Y 轴对准相机（含前景树篱与街景道具）；脚底阴影跟随立牌
  for (const b of [player, ...npcs, ...bystanders, ...hedges, ...props]) {
    b.rotation.y = Math.atan2(camera.position.x - b.position.x, camera.position.z - b.position.z);
    const contact = b.userData.contact as THREE.Mesh | undefined;
    if (contact) contact.position.set(b.position.x, 0.02, b.position.z);
  }

  // 相机跟随（阻尼 + 可旋转/缩放，见 updateCameraRig）；进出出租屋切室内固定机位
  updateIndoorMode();
  updateCameraRig(dt);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// 开场就把相机放到位，避免第一帧从原点飞过去
updateCameraRig(0, true);

// 验收调试钩子：?debug=1 时挂出相机/角色状态与传送（自动截图取证用）
if (camQuery.get('debug') === '1') {
  const dbg = {
    state: () => ({
      indoor: isIndoor,
      cam: camera.position.toArray().map((n) => Number(n.toFixed(2))),
      player: player.position.toArray().map((n) => Number(n.toFixed(2))),
      yawDeg: Number((CAM_RIG.yaw / DEG).toFixed(1)),
      pitchDeg: Number((CAM_RIG.pitch / DEG).toFixed(1)),
      distance: Number(CAM_RIG.distance.toFixed(1)),
    }),
    teleport: (x: number, z: number) => {
      player.position.x = x;
      player.position.z = z;
      updateIndoorMode();
      updateCameraRig(0, true);
      return dbg.state();
    },
  };
  (window as unknown as { __camDebug?: typeof dbg }).__camDebug = dbg;
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

frame();

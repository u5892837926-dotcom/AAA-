import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { DayPhase, LocationDef, MapId, RoadNetworkDef } from '../types/game';
import { DIORAMA_BUILDINGS, type DioramaBuildingSpec } from '../engine/dioramaBuildings';
import type { WorldNpcEntity } from '../engine/rpgWorld';
import {
  clearCity3DProjectionHooks,
  setCity3DProjectionHooks,
} from '../engine/hd2d/cameraBridge';
import {
  applyCameraDrag,
  applyCameraWheel,
  createCameraRigState,
  createOcclusionState,
  stepCameraRig,
  stepOcclusionState,
  triggerCameraReset,
} from '../engine/hd2d/cameraRig';
import { HD2D_FROZEN_CONFIG } from '../engine/hd2d/config';
import {
  cloneLightingState,
  computeTargetLighting,
  stepLightingState,
} from '../engine/hd2d/lighting';
import {
  projectWorldToScreenPct,
  unprojectScreenPctToWorld,
  worldLogicToThreeXZ,
} from '../engine/hd2d/projection';
import { isWebGLAvailable } from '../engine/hd2d/renderMode';

export interface CityMap3DHeroPos {
  x: number;
  y: number;
  facing: string;
  sprinting: boolean;
}

export interface CityMap3DProps {
  mapId: MapId;
  heroPosRef: React.MutableRefObject<CityMap3DHeroPos>;
  heroAccentColor: string;
  worldNpcs: WorldNpcEntity[];
  locations: LocationDef[];
  roadNet?: RoadNetworkDef;
  streetLamps: Array<{ x: number; y: number }>;
  dayPhase: DayPhase;
  quarter: number;
  rainy: boolean;
  inputEnabled: boolean;
  overlayRef: React.RefObject<HTMLDivElement | null>;
  onWebGLUnavailable: (reason: string) => void;
}

const SCALE = HD2D_FROZEN_CONFIG.worldScale;
const CAM_CFG = HD2D_FROZEN_CONFIG.camera;
const OCC_CFG = HD2D_FROZEN_CONFIG.occlusion;

/** 程序化像素地面砖纹（纯内存 CanvasTexture，零外部素材依赖） */
function createGroundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2a3345';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#333e54';
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        if (((x + y) / 8) % 2 === 0) ctx.fillRect(x, y, 7, 7);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 64; i += 16) {
      ctx.fillRect(i, 0, 1, 64);
      ctx.fillRect(0, i, 64, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.needsUpdate = true;
  return tex;
}

/** 程序化都市建筑立面像素窗格贴图（仅借像素立面表现手法，零第三方素材） */
function createFacadeTexture(spec: DioramaBuildingSpec): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = spec.wallColor;
    ctx.fillRect(0, 0, 64, 64);

    // 底部深色基座与楼层分线
    ctx.fillStyle = spec.wallShade;
    ctx.fillRect(0, 54, 64, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 12; y < 54; y += 10) {
      ctx.fillRect(0, y, 64, 1);
    }

    // 像素窗格（部分暖色/霓虹亮灯，呈现都市层次）
    let seed = 0;
    for (let i = 0; i < spec.id.length; i++) seed = (seed * 31 + spec.id.charCodeAt(i)) >>> 0;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const wx = 5 + col * 11;
        const wy = 6 + row * 11;
        ctx.fillStyle = '#0c111d';
        ctx.fillRect(wx - 1, wy - 1, 8, 8);
        const r = (seed & 0xff) / 255;
        if (r < 0.42) {
          ctx.fillStyle = r < 0.28 ? '#fde68a' : spec.neonColor;
        } else {
          ctx.fillStyle = '#1b283f';
        }
        ctx.fillRect(wx, wy, 6, 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/** 程序化直立像素角色 Sprite 贴图（HD-2D 像素角色风格，无第三方图片） */
function createPixelCharacterTexture(
  shirtColor: string,
  accentColor: string,
  isHero: boolean,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    // 轮廓底影
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(6, 29, 12, 2);

    // 头发与头部
    ctx.fillStyle = isHero ? '#111827' : '#1f2937';
    ctx.fillRect(7, 3, 10, 4);
    ctx.fillStyle = '#fed7aa';
    ctx.fillRect(8, 7, 8, 6);
    // 像素眼
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(9, 9, 2, 2);
    ctx.fillRect(13, 9, 2, 2);

    // 外套/上衣与高光条
    ctx.fillStyle = shirtColor;
    ctx.fillRect(6, 13, 12, 10);
    ctx.fillStyle = accentColor;
    ctx.fillRect(10, 14, 4, 8);
    if (isHero) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(6, 13, 12, 1);
    }

    // 裤子与鞋
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(7, 23, 4, 6);
    ctx.fillRect(13, 23, 4, 6);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(7, 28, 4, 2);
    ctx.fillRect(13, 28, 4, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/** 构造一段道路薄片（用于按 roadNet 实绘都市路网） */
function buildRoadSegmentMesh(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  widthM: number,
  yPos: number,
  mat: THREE.Material,
  geometries: Set<THREE.BufferGeometry>,
): THREE.Mesh | null {
  const [x1, z1] = worldLogicToThreeXZ(ax, ay);
  const [x2, z2] = worldLogicToThreeXZ(bx, by);
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.2) return null;
  const geo = new THREE.PlaneGeometry(len + widthM * 0.65, widthM);
  geometries.add(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -Math.atan2(z2 - z1, x2 - x1);
  mesh.position.set((x1 + x2) * 0.5, yPos, (z1 + z2) * 0.5);
  mesh.receiveShadow = true;
  return mesh;
}

declare global {
  interface Window {
    __HD2D_P1__?: {
      getCameraState: () => {
        yawDeg: number;
        pitchDeg: number;
        distance: number;
        fovDeg: number;
      };
      setCameraAngles: (yawDeg: number, pitchDeg?: number, distance?: number) => void;
      triggerReset: () => void;
      getLightingSnapshot: () => {
        dayPhase: DayPhase;
        quarter: number;
        rainy: boolean;
        sunIntensity: number;
        neonEmissiveIntensity: number;
      };
      getOcclusionAlpha: () => number;
      measureProjectionError20: () => {
        sampleCount: number;
        maxErr: number;
        avgErr: number;
      };
    };
  }
}

export const CityMap3D: React.FC<CityMap3DProps> = ({
  mapId,
  heroPosRef,
  heroAccentColor,
  worldNpcs,
  locations,
  roadNet,
  streetLamps,
  dayPhase,
  quarter,
  rainy,
  inputEnabled,
  overlayRef,
  onWebGLUnavailable,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const npcsRef = useRef(worldNpcs);
  const locationsRef = useRef(locations);
  const roadNetRef = useRef(roadNet);
  const lampsRef = useRef(streetLamps);
  const dayPhaseRef = useRef(dayPhase);
  const quarterRef = useRef(quarter);
  const rainyRef = useRef(rainy);
  const inputEnabledRef = useRef(inputEnabled);
  const accentRef = useRef(heroAccentColor);
  const onFailRef = useRef(onWebGLUnavailable);

  npcsRef.current = worldNpcs;
  locationsRef.current = locations;
  roadNetRef.current = roadNet;
  lampsRef.current = streetLamps;
  dayPhaseRef.current = dayPhase;
  quarterRef.current = quarter;
  rainyRef.current = rainy;
  inputEnabledRef.current = inputEnabled;
  accentRef.current = heroAccentColor;
  onFailRef.current = onWebGLUnavailable;

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    if (!isWebGLAvailable()) {
      onFailRef.current('WebGL 不可用，已自动回退经典 2D 视角');
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      onFailRef.current('WebGL 渲染器初始化失败，已自动回退经典 2D 视角');
      return;
    }

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      onFailRef.current('WebGL 上下文丢失，已自动回退经典 2D 视角');
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    // 资源追踪池：卸载时严格全量 dispose，保证 10 次切图/切模式无内存泄漏
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.add(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.add(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.add(t);
      return t;
    };

    const scene = new THREE.Scene();
    const initialLighting = cloneLightingState(
      computeTargetLighting(dayPhaseRef.current, quarterRef.current, rainyRef.current),
    );
    const skyColor = new THREE.Color(
      initialLighting.sky.r,
      initialLighting.sky.g,
      initialLighting.sky.b,
    );
    const fogColor = new THREE.Color(
      initialLighting.fog.r,
      initialLighting.fog.g,
      initialLighting.fog.b,
    );
    scene.background = skyColor;
    const fog = new THREE.Fog(fogColor, initialLighting.fogNear, initialLighting.fogFar);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(CAM_CFG.fovDeg, 1, CAM_CFG.near, CAM_CFG.far);

    // 基础昼夜灯光（不含 PostFX）
    const hemi = new THREE.HemisphereLight(0xa4bddc, 0x252d3c, initialLighting.hemiIntensity);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe9c6, initialLighting.sunIntensity);
    sun.position.set(...initialLighting.sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -72;
    sun.shadow.camera.right = 72;
    sun.shadow.camera.top = 72;
    sun.shadow.camera.bottom = -72;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 190;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    scene.add(sun);

    // 外围无边界都市裙边 + 可玩主地板
    const skirtMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x111724, roughness: 0.96, metalness: 0.02 }),
    );
    const skirtMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(260, 260)), skirtMat);
    skirtMesh.rotation.x = -Math.PI / 2;
    skirtMesh.position.y = -0.05;
    scene.add(skirtMesh);

    const groundTex = trackTex(createGroundTexture());
    const groundMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: groundTex,
        color: 0xffffff,
        roughness: initialLighting.groundRoughness,
        metalness: initialLighting.groundMetalness,
      }),
    );
    const groundMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(126, 126)), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // 产业区地貌分层基座（港口水面、CBD 广场、校园绿地、夜市砖地）
    if (mapId === 'business') {
      const addPlinth = (
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        h: number,
        color: number,
        roughness = 0.88,
        metalness = 0.04,
      ) => {
        const w = (x2 - x1) * SCALE;
        const d = (y2 - y1) * SCALE;
        const [cx, cz] = worldLogicToThreeXZ((x1 + x2) * 0.5, (y1 + y2) * 0.5);
        const m = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(w, h, d)),
          trackMat(new THREE.MeshStandardMaterial({ color, roughness, metalness })),
        );
        m.position.set(cx, h * 0.5, cz);
        m.receiveShadow = true;
        scene.add(m);
      };
      addPlinth(-8, -4, 30, 18, 0.04, 0x0b2a47, 0.3, 0.35); // 港口水面
      addPlinth(37, 22, 65, 37, 0.14, 0x28324a, 0.82, 0.06); // CBD 市民广场
      addPlinth(72, 2, 102, 37, 0.12, 0x1b3a2b, 0.94, 0.02); // 大学城绿地
      addPlinth(37, 79, 65, 99, 0.12, 0x331f28, 0.88, 0.05); // 不夜食街砖地
    }

    // 道路与人行道网（按当前 mapId 的 roadNet 生成）
    const rn = roadNetRef.current;
    if (rn) {
      const carRoadMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x384254, roughness: 0.86, metalness: 0.06 }),
      );
      const walkRoadMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x525e75, roughness: 0.9, metalness: 0.02 }),
      );
      for (const [aId, bId] of rn.carEdges) {
        const a = rn.carNodes[aId];
        const b = rn.carNodes[bId];
        if (!a || !b) continue;
        const seg = buildRoadSegmentMesh(a[0], a[1], b[0], b[1], 4.2, 0.03, carRoadMat, geometries);
        if (seg) scene.add(seg);
      }
      for (const [aId, bId] of rn.walkEdges) {
        const a = rn.walkNodes[aId];
        const b = rn.walkNodes[bId];
        if (!a || !b) continue;
        const seg = buildRoadSegmentMesh(
          a[0],
          a[1],
          b[0],
          b[1],
          1.55,
          0.06,
          walkRoadMat,
          geometries,
        );
        if (seg) scene.add(seg);
      }
    }

    // 建筑体块（复用 DIORAMA_BUILDINGS：自动拆分为立体都市楼群 + 挑檐 + 霓虹招牌 + 遮挡自动退让）
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);
    const buildingMeshes: THREE.Object3D[] = [];
    const neonMaterials: THREE.MeshStandardMaterial[] = [];
    interface BuildingFadeGroup {
      id: string;
      box: THREE.Box3;
      materials: THREE.MeshStandardMaterial[];
      opacity: number;
    }
    const buildingFadeGroups = new Map<string, BuildingFadeGroup>();

    const specs = DIORAMA_BUILDINGS[mapId] ?? [];
    for (const spec of specs) {
      const blockW = Math.max(2.6, (spec.x2 - spec.x1) * SCALE - 1.6);
      const blockD = Math.max(2.6, (spec.y2 - spec.y1) * SCALE - 1.6);
      const baseH = Math.max(2.4, Math.min(6.0, spec.heightPct * 0.25));
      const [blockCx, blockCz] = worldLogicToThreeXZ(
        (spec.x1 + spec.x2) * 0.5,
        (spec.y1 + spec.y2) * 0.5,
      );

      // 宽街区拆分为 2~3 栋错落楼体，留出都市巷道与层次感，避免整块墙体遮挡镜头
      const subCount = blockW > 22 ? 3 : blockW > 13 ? 2 : 1;
      const gap = subCount > 1 ? 1.2 : 0;
      const subW = (blockW - gap * (subCount - 1)) / subCount;
      const groupMats: THREE.MeshStandardMaterial[] = [];
      const groupBox = new THREE.Box3();

      for (let si = 0; si < subCount; si++) {
        const subCx = blockCx - blockW * 0.5 + subW * 0.5 + si * (subW + gap);
        const hFactor = subCount === 1 ? 1 : si === 1 ? 1.12 : 0.88 + si * 0.04;
        const h = Math.max(2.2, Math.min(6.4, baseH * hFactor));
        const d = Math.max(2.4, blockD * (si % 2 === 0 ? 1.0 : 0.9));

        // 1. 地面台阶基座（强化立体高差）
        const podiumMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: spec.wallShade,
            roughness: 0.92,
            metalness: 0.04,
          }),
        );
        groupMats.push(podiumMat);
        const podium = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(subW + 0.4, 0.34, d + 0.4)),
          podiumMat,
        );
        podium.position.set(subCx, 0.17, blockCz);
        podium.receiveShadow = true;
        buildingGroup.add(podium);

        // 2. 主体建筑（带程序化像素立面窗格）
        const facadeTex = trackTex(createFacadeTexture(spec));
        const bodyMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: facadeTex,
            color: 0xffffff,
            roughness: 0.85,
            metalness: 0.06,
          }),
        );
        groupMats.push(bodyMat);
        const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(subW, h, d)), bodyMat);
        body.position.set(subCx, 0.34 + h * 0.5, blockCz);
        body.castShadow = true;
        body.receiveShadow = true;
        body.userData.buildingId = spec.id;
        buildingGroup.add(body);
        buildingMeshes.push(body);
        groupBox.expandByPoint(new THREE.Vector3(subCx - subW * 0.5, 0, blockCz - d * 0.5));
        groupBox.expandByPoint(new THREE.Vector3(subCx + subW * 0.5, h + 1.0, blockCz + d * 0.5));

        // 3. 挑檐屋顶（深色都市屋面 + 细檐口，不再整面铺亮黄色）
        const roofMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: spec.roofColor,
            roughness: 0.82,
            metalness: 0.08,
          }),
        );
        groupMats.push(roofMat);
        const roof = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(subW + 0.65, 0.36, d + 0.65)),
          roofMat,
        );
        roof.position.set(subCx, 0.34 + h + 0.18, blockCz);
        roof.castShadow = true;
        roof.receiveShadow = true;
        roof.userData.buildingId = spec.id;
        buildingGroup.add(roof);
        buildingMeshes.push(roof);

        // 屋顶楼梯间/设备间剪影，强化斜俯视微缩都市质感
        const pentMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: spec.wallShade,
            roughness: 0.88,
            metalness: 0.06,
          }),
        );
        groupMats.push(pentMat);
        const pent = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(Math.min(subW * 0.42, 3.2), 0.72, Math.min(d * 0.42, 2.8))),
          pentMat,
        );
        pent.position.set(subCx - subW * 0.16, 0.34 + h + 0.72, blockCz - d * 0.14);
        pent.castShadow = true;
        buildingGroup.add(pent);

        // 4. 都市霓虹招牌发光条（强度随昼夜/雨天平滑变化）
        const neonMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: spec.neonColor,
            emissive: new THREE.Color(spec.neonColor),
            emissiveIntensity: initialLighting.neonEmissiveIntensity,
            roughness: 0.35,
            metalness: 0.1,
          }),
        );
        neonMaterials.push(neonMat);
        groupMats.push(neonMat);
        const sign = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(Math.min(subW * 0.72, 4.8), 0.48, 0.2)),
          neonMat,
        );
        sign.position.set(subCx, Math.min(h * 0.65, 3.4), blockCz + d * 0.5 + 0.12);
        buildingGroup.add(sign);
      }

      buildingFadeGroups.set(spec.id, {
        id: spec.id,
        box: groupBox,
        materials: groupMats,
        opacity: 1,
      });
    }

    // 路灯与局部暖/青夜景光源（控制数量，兼顾观感与高帧率）
    const lampGroup = new THREE.Group();
    scene.add(lampGroup);
    const lampLights: THREE.PointLight[] = [];
    const lampBulbMats: THREE.MeshStandardMaterial[] = [];
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 6));
    const poleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.4 }),
    );
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 8));
    const poolGeo = trackGeo(new THREE.CircleGeometry(2.6, 20));
    const poolMats: THREE.MeshBasicMaterial[] = [];

    lampsRef.current.forEach((lp, idx) => {
      const [lx, lz] = worldLogicToThreeXZ(lp.x, lp.y);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(lx, 1.8, lz);
      pole.castShadow = true;
      lampGroup.add(pole);

      const tint = idx % 2 === 0 ? 0xffc86b : 0x38bdf8;
      const bulbMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: tint,
          emissive: new THREE.Color(tint),
          emissiveIntensity: initialLighting.lampIntensity,
          roughness: 0.3,
        }),
      );
      lampBulbMats.push(bulbMat);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lx, 3.65, lz);
      lampGroup.add(bulb);

      const poolMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: tint,
          transparent: true,
          opacity: Math.min(0.28, initialLighting.lampIntensity * 0.09),
          depthWrite: false,
        }),
      );
      poolMats.push(poolMat);
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx, 0.075, lz);
      lampGroup.add(pool);

      if (idx < 4) {
        const pt = new THREE.PointLight(tint, initialLighting.lampIntensity * 6.5, 22, 1.6);
        pt.position.set(lx, 3.4, lz);
        lampGroup.add(pt);
        lampLights.push(pt);
      }
    });

    // 地点光环锚点（配合 DOM 地点牌）
    const locGroup = new THREE.Group();
    scene.add(locGroup);
    const beaconRingGeo = trackGeo(new THREE.RingGeometry(0.55, 0.82, 24));
    const beaconRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x2ae8dc,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    for (const loc of locationsRef.current) {
      const [lx, lz] = worldLogicToThreeXZ(loc.x, loc.y);
      const ring = new THREE.Mesh(beaconRingGeo, beaconRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(lx, 0.08, lz);
      locGroup.add(ring);
    }

    // 主角直立像素板 + 地面阴影代理 + P1 遮挡可读性轮廓（depthTest:false，零建筑状态污染）
    const heroGroup = new THREE.Group();
    const heroTex = trackTex(createPixelCharacterTexture(accentRef.current || '#38bdf8', '#fde047', true));
    const heroPlaneGeo = trackGeo(new THREE.PlaneGeometry(1.45, 1.95));
    const heroMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: heroTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
        roughness: 0.75,
        metalness: 0.02,
      }),
    );
    const heroSprite = new THREE.Mesh(heroPlaneGeo, heroMat);
    heroSprite.position.y = 1.02;
    heroSprite.castShadow = true;
    heroGroup.add(heroSprite);

    const heroRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    const heroRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.55, 0.8, 28)), heroRingMat);
    heroRing.rotation.x = -Math.PI / 2;
    heroRing.position.y = 0.09;
    heroGroup.add(heroRing);

    // 遮挡透视轮廓层（被建筑挡住时 <0.26s 显形，离开建筑归零）
    const heroSilhouetteMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const heroSilhouette = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.3, 1.85)), heroSilhouetteMat);
    heroSilhouette.position.y = 1.02;
    heroSilhouette.renderOrder = 20;
    heroGroup.add(heroSilhouette);

    const heroOccRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const heroOccRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.62, 0.92, 28)),
      heroOccRingMat,
    );
    heroOccRing.rotation.x = -Math.PI / 2;
    heroOccRing.position.y = 0.12;
    heroOccRing.renderOrder = 21;
    heroGroup.add(heroOccRing);

    scene.add(heroGroup);

    // NPC 直立像素板（按 id 索引，支持昼夜日程迁移同步）
    const npcGroup = new THREE.Group();
    scene.add(npcGroup);
    const npcMeshById = new Map<string, THREE.Mesh>();
    const npcPlaneGeo = trackGeo(new THREE.PlaneGeometry(1.25, 1.72));
    const syncNpcMeshes = (list: WorldNpcEntity[]) => {
      const activeIds = new Set<string>();
      for (const wn of list) {
        activeIds.add(wn.npc.id);
        let mesh = npcMeshById.get(wn.npc.id);
        if (!mesh) {
          const npcTex = trackTex(createPixelCharacterTexture(wn.shirtColor, wn.accentColor, false));
          const npcMat = trackMat(
            new THREE.MeshStandardMaterial({
              map: npcTex,
              transparent: true,
              alphaTest: 0.15,
              side: THREE.DoubleSide,
              roughness: 0.8,
            }),
          );
          mesh = new THREE.Mesh(npcPlaneGeo, npcMat);
          mesh.castShadow = true;
          npcGroup.add(mesh);
          npcMeshById.set(wn.npc.id, mesh);
        }
        const [nx, nz] = worldLogicToThreeXZ(wn.x, wn.y);
        mesh.position.set(nx, 0.9, nz);
        mesh.visible = true;
      }
      npcMeshById.forEach((mesh, id) => {
        if (!activeIds.has(id)) mesh.visible = false;
      });
    };
    let lastNpcList = npcsRef.current;
    syncNpcMeshes(lastNpcList);

    // 冻结 CameraRig & 遮挡状态机
    const [initHX, initHZ] = worldLogicToThreeXZ(heroPosRef.current.x, heroPosRef.current.y);
    const rig = createCameraRigState(initHX, initHZ);
    const occState = createOcclusionState();

    // 预分配每帧复用对象（零 GC）
    const occRaycaster = new THREE.Raycaster();
    const occOrigin = new THREE.Vector3();
    const occTarget = new THREE.Vector3();
    const occDir = new THREE.Vector3();
    const curLighting = cloneLightingState(initialLighting);

    const projectWorld = (wx: number, wy: number): [number, number] | null => {
      if (host.clientWidth <= 0 || host.clientHeight <= 0) return null;
      const p = projectWorldToScreenPct(camera, wx, wy, 0);
      return [p.sx, p.sy];
    };
    const unprojectScreen = (sx: number, sy: number): [number, number] | null => {
      if (host.clientWidth <= 0 || host.clientHeight <= 0) return null;
      return unprojectScreenPctToWorld(camera, sx, sy, true);
    };
    setCity3DProjectionHooks(projectWorld, unprojectScreen, () => rig.yaw);

    // 交互输入：左键拖拽旋转/俯仰、滚轮缩放、R 键平滑复位
    let dragging = false;
    let dragMoved = 0;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (!inputEnabledRef.current || e.button !== 0) return;
      dragging = true;
      dragMoved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      applyCameraDrag(rig, dx, dy);
    };
    const endDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
      canvas.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      if (!inputEnabledRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      applyCameraWheel(rig, e.deltaY);
    };
    const onClickCapture = (e: MouseEvent) => {
      if (dragMoved > 6) {
        e.stopPropagation();
        e.preventDefault();
        dragMoved = 0;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!inputEnabledRef.current || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.code === 'KeyR') {
        triggerCameraReset(rig);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', endDrag);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('click', onClickCapture, true);
    window.addEventListener('keydown', onKeyDown);

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // 同步 60fps DOM 热点/E气泡位置（直接更新样式，零 React 重渲染、零漂移、零重影）
    const syncOverlayDom = () => {
      const overlay = overlayRef.current;
      if (!overlay) return;
      const items = overlay.querySelectorAll<HTMLElement>('[data-hd2d-wx]');
      for (let i = 0; i < items.length; i++) {
        const el = items[i];
        const wx = Number(el.dataset.hd2dWx);
        const wy = Number(el.dataset.hd2dWy);
        if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
        const proj = projectWorldToScreenPct(camera, wx, wy, 0);
        const inView =
          proj.inFront &&
          proj.sx >= -15 &&
          proj.sx <= 115 &&
          proj.sy >= -15 &&
          proj.sy <= 115;
        el.style.left = `${proj.sx.toFixed(3)}%`;
        el.style.top = `${proj.sy.toFixed(3)}%`;
        el.style.visibility = inView ? 'visible' : 'hidden';
      }
    };

    // 暴露轻量只读/测试验证接口（用于自动化验收 P1-2/P1-3/P1-4，卸载时清空）
    window.__HD2D_P1__ = {
      getCameraState: () => ({
        yawDeg: (rig.yaw * 180) / Math.PI,
        pitchDeg: (rig.pitch * 180) / Math.PI,
        distance: rig.distance,
        fovDeg: camera.fov,
      }),
      setCameraAngles: (yawDeg: number, pitchDeg?: number, distance?: number) => {
        rig.resetAnim = null;
        rig.yaw = (Math.max(-35, Math.min(35, yawDeg)) * Math.PI) / 180;
        rig.yawTarget = rig.yaw;
        if (pitchDeg !== undefined) {
          rig.pitch = (Math.max(30, Math.min(34, pitchDeg)) * Math.PI) / 180;
          rig.pitchTarget = rig.pitch;
        }
        if (distance !== undefined) {
          rig.distance = Math.max(22, Math.min(34, distance));
          rig.distanceTarget = rig.distance;
        }
      },
      triggerReset: () => triggerCameraReset(rig),
      getLightingSnapshot: () => ({
        dayPhase: dayPhaseRef.current,
        quarter: quarterRef.current,
        rainy: rainyRef.current,
        sunIntensity: curLighting.sunIntensity,
        neonEmissiveIntensity: curLighting.neonEmissiveIntensity,
      }),
      getOcclusionAlpha: () => occState.alpha,
      measureProjectionError20: () => {
        const hx = heroPosRef.current.x;
        const hy = heroPosRef.current.y;
        const offsets: Array<[number, number]> = [
          [-10, -10], [-5, -10], [0, -10], [5, -10], [10, -10],
          [-10, -5],  [-5, -5],  [0, -5],  [5, -5],  [10, -5],
          [-8, 0],    [-4, 0],   [0, 0],   [4, 0],   [8, 0],
          [-6, 4],    [-3, 4],   [0, 4],   [3, 4],   [6, 4],
        ];
        let maxErr = 0;
        let sumErr = 0;
        let count = 0;
        for (const [ox, oy] of offsets) {
          const wx = Math.max(2, Math.min(98, hx + ox));
          const wy = Math.max(3, Math.min(96, hy + oy));
          const p = projectWorldToScreenPct(camera, wx, wy, 0);
          if (!p.inFront) continue;
          const u = unprojectScreenPctToWorld(camera, p.sx, p.sy, false);
          if (!u) continue;
          const err = Math.hypot(u[0] - wx, u[1] - wy);
          maxErr = Math.max(maxErr, err);
          sumErr += err;
          count++;
        }
        return { sampleCount: count, maxErr, avgErr: count > 0 ? sumErr / count : 0 };
      },
    };

    let raf = 0;
    const clock = new THREE.Clock();

    const frame = () => {
      if (document.hidden) {
        clock.getDelta();
        raf = requestAnimationFrame(frame);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
      const heroPos = heroPosRef.current;
      const [heroX, heroZ] = worldLogicToThreeXZ(heroPos.x, heroPos.y);
      heroGroup.position.set(heroX, 0, heroZ);

      // 1. 连续平滑昼夜/四季/雨天光照（绝不跳变）
      const targetLight = computeTargetLighting(
        dayPhaseRef.current,
        quarterRef.current,
        rainyRef.current,
      );
      stepLightingState(curLighting, targetLight, dt);

      skyColor.setRGB(curLighting.sky.r, curLighting.sky.g, curLighting.sky.b);
      fog.color.setRGB(curLighting.fog.r, curLighting.fog.g, curLighting.fog.b);
      fog.near = curLighting.fogNear;
      fog.far = curLighting.fogFar;

      sun.color.setRGB(curLighting.sunColor.r, curLighting.sunColor.g, curLighting.sunColor.b);
      sun.intensity = curLighting.sunIntensity;
      sun.position.set(curLighting.sunPos[0], curLighting.sunPos[1], curLighting.sunPos[2]);

      hemi.color.setRGB(curLighting.hemiSky.r, curLighting.hemiSky.g, curLighting.hemiSky.b);
      hemi.groundColor.setRGB(
        curLighting.hemiGround.r,
        curLighting.hemiGround.g,
        curLighting.hemiGround.b,
      );
      hemi.intensity = curLighting.hemiIntensity;

      groundMat.roughness = curLighting.groundRoughness;
      groundMat.metalness = curLighting.groundMetalness;

      for (let i = 0; i < neonMaterials.length; i++) {
        neonMaterials[i].emissiveIntensity = curLighting.neonEmissiveIntensity;
      }
      for (let i = 0; i < lampBulbMats.length; i++) {
        lampBulbMats[i].emissiveIntensity = curLighting.lampIntensity;
      }
      for (let i = 0; i < poolMats.length; i++) {
        poolMats[i].opacity = Math.min(0.28, curLighting.lampIntensity * 0.09);
      }
      for (let i = 0; i < lampLights.length; i++) {
        lampLights[i].intensity = curLighting.lampIntensity * 6.5;
      }

      // 2. CameraRig 阻尼跟随 + 旋转/缩放/R 复位
      const pose = stepCameraRig(rig, heroX, heroZ, dt);
      camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
      camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
      camera.updateMatrixWorld();

      // 像素角色直立面朝相机 yaw（保留经典 HD-2D 像素立体感）
      if (npcsRef.current !== lastNpcList) {
        lastNpcList = npcsRef.current;
        syncNpcMeshes(lastNpcList);
      }
      heroSprite.rotation.y = rig.yaw;
      heroSilhouette.rotation.y = rig.yaw;
      npcMeshById.forEach((mesh) => {
        mesh.rotation.y = rig.yaw;
      });

      // 3. P1 基础遮挡可读性检测（主角轮廓 + 紧贴镜头前景建筑无残留退让）
      occOrigin.copy(camera.position);
      occTarget.set(heroX, 1.0, heroZ);
      occDir.subVectors(occTarget, occOrigin);
      const camToHeroDist = occDir.length();
      const blockingIds = new Set<string>();
      let occludedNow = false;
      if (camToHeroDist > 0.5 && buildingMeshes.length > 0) {
        occDir.divideScalar(camToHeroDist);
        occRaycaster.set(occOrigin, occDir);
        occRaycaster.far = camToHeroDist - 0.5;
        const hits = occRaycaster.intersectObjects(buildingMeshes, false);
        for (let i = 0; i < hits.length; i++) {
          const bid = hits[i].object.userData.buildingId as string | undefined;
          if (bid) blockingIds.add(bid);
        }
        occludedNow = blockingIds.size > 0;
      }
      // 镜头紧贴/落入前景建筑上方视野区时亦做柔和退让，防止屋顶糊满视口
      buildingFadeGroups.forEach((grp) => {
        const nearCam =
          camera.position.x >= grp.box.min.x - 3.0 &&
          camera.position.x <= grp.box.max.x + 3.0 &&
          camera.position.z >= grp.box.min.z - 3.0 &&
          camera.position.z <= grp.box.max.z + 3.0 &&
          camera.position.y <= grp.box.max.y + 8.0;
        if (nearCam) blockingIds.add(grp.id);
      });
      buildingFadeGroups.forEach((grp) => {
        const targetOp = blockingIds.has(grp.id) ? 0.22 : 1.0;
        const step = dt / Math.max(0.05, OCC_CFG.revealTimeSec);
        if (grp.opacity < targetOp) grp.opacity = Math.min(targetOp, grp.opacity + step);
        else if (grp.opacity > targetOp) grp.opacity = Math.max(targetOp, grp.opacity - step);
        const isFaded = grp.opacity < 0.99;
        for (let i = 0; i < grp.materials.length; i++) {
          const m = grp.materials[i];
          if (m.opacity !== grp.opacity) m.opacity = grp.opacity;
          if (m.transparent !== isFaded) {
            m.transparent = isFaded;
            m.depthWrite = !isFaded;
            m.needsUpdate = true;
          }
        }
      });

      const occAlpha = stepOcclusionState(occState, occludedNow, dt);
      heroSilhouetteMat.opacity = occAlpha * OCC_CFG.maxSilhouetteOpacity * 0.65;
      heroOccRingMat.opacity = occAlpha * OCC_CFG.maxSilhouetteOpacity;

      // 4. 渲染 + 60fps 零漂移 DOM 热点同步
      renderer.render(scene, camera);
      syncOverlayDom();

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endDrag);
      canvas.removeEventListener('pointercancel', endDrag);
      canvas.removeEventListener('pointerleave', endDrag);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      clearCity3DProjectionHooks();
      delete window.__HD2D_P1__;

      // 恢复 DOM 热点可见性，保证回退 2D 零残留
      const overlay = overlayRef.current;
      if (overlay) {
        const items = overlay.querySelectorAll<HTMLElement>('[data-hd2d-wx]');
        for (let i = 0; i < items.length; i++) {
          items[i].style.visibility = '';
        }
      }

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [mapId, heroPosRef, overlayRef]);

  return (
    <div
      ref={hostRef}
      className="city-map-3d-host"
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 1 }}
    >
      <canvas
        ref={canvasRef}
        className="city-map-3d-canvas"
        style={{ display: 'block', width: '100%', height: '100%', cursor: 'grab' }}
      />
    </div>
  );
};

export default CityMap3D;

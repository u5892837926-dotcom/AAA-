import * as THREE from 'three';

/**
 * v1 贴图口径：1 世界单位 = 1 米，1 米 = 32 像素。
 * 所有程序化占位贴图按这个密度绘制，Gemini 的正式贴图直接照此尺寸替换。
 */
export const PX_PER_M = 32;

/** 静态资源根路径（兼容 file://、app://local/ 与 dev server，零 404） */
const RAW_BASE =
  (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
export const ASSET_BASE = RAW_BASE === '/' ? '.' : RAW_BASE.replace(/\/$/, '');

/** 正式贴图根目录（public/assets/tex3d → 相对路径 ./assets/tex3d） */
export const TEX_BASE = `${ASSET_BASE}/assets/tex3d`;

export interface DropInOptions {
  /** 平铺次数，默认 1×1 */
  repeat?: [number, number];
  /** 'repeat' 可平铺（默认）；'clamp' 整张只贴一次 */
  wrap?: 'repeat' | 'clamp';
}

/**
 * 正式贴图热替换槽位：文件存在就用它顶掉占位贴图，404 时保持占位不动。
 * 采样口径与占位一致（单位/米 32px、Nearest 放大、mipmap+各向异性 4、sRGB）。
 */
export function dropIn(url: string, o: DropInOptions, apply: (t: THREE.Texture) => void): void {
  new THREE.TextureLoader().load(
    url,
    (t) => {
      const wrap = o.wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.wrapS = wrap;
      t.wrapT = wrap;
      if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
      t.needsUpdate = true;
      apply(t);
    },
    undefined,
    () => {
      /* 没交就先看占位 */
    },
  );
}

/** 发光贴图补丁：黑底 + 只留发光部分，挂到 material.emissiveMap */
export function dropInEmissive(url: string, mat: THREE.MeshStandardMaterial): void {
  dropIn(url, { wrap: 'clamp' }, (t) => {
    mat.emissiveMap = t;
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveIntensity = 1.1;
    mat.needsUpdate = true;
  });
}

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w: number, h: number, draw: Draw, repeat = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  ctx.imageSmoothingEnabled = false;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/** 潮湿柏油路，64×64 = 2m×2m，可无缝重复 */
export function makeAsphalt(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    ctx.fillStyle = '#2f343c';
    ctx.fillRect(0, 0, 64, 64);
    const r = rng(7);
    for (let i = 0; i < 520; i++) {
      const x = Math.floor(r() * 64);
      const y = Math.floor(r() * 64);
      ctx.fillStyle = r() > 0.5 ? '#3a4049' : '#23272e';
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = '#1d2127';
    for (let i = 0; i < 3; i++) {
      let x = Math.floor(r() * 64);
      let y = 0;
      while (y < 64) {
        ctx.fillRect(x, y, 1, 2);
        x += r() > 0.5 ? 1 : -1;
        y += 2;
        if (x < 0) x = 0;
        if (x > 63) x = 63;
      }
    }
    // 一点湿光：浅色碎块
    ctx.fillStyle = '#4c545e';
    for (let i = 0; i < 40; i++) ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1, 1);
  }, true);
}

/** 人行道水泥砖，64×64 = 2m×2m */
export function makeSidewalk(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    ctx.fillStyle = '#66655f';
    ctx.fillRect(0, 0, 64, 64);
    const r = rng(21);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = r() > 0.5 ? '#72716a' : '#5b5a54';
      ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1, 1);
    }
    ctx.fillStyle = '#34342f';
    ctx.fillRect(0, 0, 64, 2);
    ctx.fillRect(0, 32, 64, 2);
    ctx.fillRect(0, 0, 2, 64);
    ctx.fillRect(32, 0, 2, 64);
    // 裂缝与小草
    ctx.fillStyle = '#2e2e29';
    for (let i = 0; i < 18; i++) ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 2, 1);
    ctx.fillStyle = '#3f4a2c';
    for (let i = 0; i < 6; i++) ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1, 2);
  }, true);
}

/** 出租屋木地板，64×64 = 2m×2m */
export function makeWoodFloor(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    const r = rng(33);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 2; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#6a4526' : '#5e3c20';
        ctx.fillRect(col * 32, row * 8, 32, 8);
      }
    }
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = r() > 0.5 ? '#7a502c' : '#523318';
      ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1, 1);
    }
    ctx.fillStyle = '#3a2411';
    for (let y = 0; y < 64; y += 8) ctx.fillRect(0, y, 64, 1);
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * 16 + 8;
      ctx.fillRect(off, row * 8, 1, 8);
    }
  }, true);
}

/** 通用外墙灰泥，64×64 = 2m×2m，供侧墙/室内墙重复使用 */
export function makePlaster(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    ctx.fillStyle = '#9a948a';
    ctx.fillRect(0, 0, 64, 64);
    const r = rng(51);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = r() > 0.5 ? '#a49e93' : '#8b857b';
      ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1, 1);
    }
    // 雨渍：从上往下
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(r() * 64);
      const len = 10 + Math.floor(r() * 30);
      ctx.fillStyle = 'rgba(60,55,48,0.35)';
      ctx.fillRect(x, 0, 1, len);
    }
    // 一条砖缝
    ctx.fillStyle = 'rgba(70,64,56,0.5)';
    ctx.fillRect(0, 31, 64, 1);
    ctx.fillRect(20, 0, 1, 31);
    ctx.fillRect(52, 32, 1, 32);
  }, true);
}

export interface FacadeOptions {
  widthM: number;
  heightM: number;
  base: string;
  seed: number;
  /** 底层是否做卷帘门店面 */
  shop: boolean;
  litRatio?: number;
}

/**
 * 每栋楼正面一张整面立面，尺寸 = 米 × 32px，不重复。
 * 窗户位置由同一套网格算法决定，场景里会在亮窗处叠加暖光片。
 */
export function makeFacade(o: FacadeOptions): {
  texture: THREE.CanvasTexture;
  litWindows: Array<{ x: number; y: number; w: number; h: number }>;
} {
  const W = Math.round(o.widthM * PX_PER_M);
  const H = Math.round(o.heightM * PX_PER_M);
  const lit: Array<{ x: number; y: number; w: number; h: number }> = [];
  const r = rng(o.seed);
  const litRatio = o.litRatio ?? 0.45;

  const texture = canvasTex(W, H, (ctx) => {
    ctx.fillStyle = o.base;
    ctx.fillRect(0, 0, W, H);
    // 颗粒
    for (let i = 0; i < W * H * 0.06; i++) {
      const x = Math.floor(r() * W);
      const y = Math.floor(r() * H);
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 1, 1);
    }
    // 楼层分隔
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let f = 1; f * 3 < o.heightM; f++) {
      ctx.fillRect(0, H - f * 3 * PX_PER_M, W, 2);
    }
    // 顶部雨渍
    for (let i = 0; i < W / 14; i++) {
      const x = Math.floor(r() * W);
      const len = 20 + Math.floor(r() * 90);
      ctx.fillStyle = 'rgba(20,18,15,0.18)';
      ctx.fillRect(x, 0, 2 + Math.floor(r() * 2), len);
    }

    const winW = Math.round(1.1 * PX_PER_M);
    const winH = Math.round(1.5 * PX_PER_M);
    const floors = Math.floor(o.heightM / 3);
    for (let f = 0; f < floors; f++) {
      const isGround = f === 0;
      if (isGround && o.shop) continue;
      const usable = o.widthM - 1.2;
      const n = Math.max(1, Math.floor(usable / 1.9));
      const step = usable / n;
      const centerY = (f * 3 + 1.75) * PX_PER_M;
      for (let i = 0; i < n; i++) {
        const cx = (0.6 + step * (i + 0.5)) * PX_PER_M;
        const x = Math.round(cx - winW / 2);
        const y = Math.round(H - centerY - winH / 2);
        ctx.fillStyle = '#15161a';
        ctx.fillRect(x - 2, y - 2, winW + 4, winH + 4);
        const on = r() < litRatio;
        if (on) {
          const g = ctx.createLinearGradient(0, y, 0, y + winH);
          g.addColorStop(0, '#ffd58a');
          g.addColorStop(1, '#c47a2c');
          ctx.fillStyle = g;
          lit.push({ x: cx / PX_PER_M, y: centerY / PX_PER_M, w: winW / PX_PER_M, h: winH / PX_PER_M });
        } else {
          ctx.fillStyle = '#1b2534';
          ctx.fillRect(x, y, winW, winH);
          ctx.fillStyle = '#24344a';
          ctx.fillRect(x, y, winW, 6);
          ctx.fillStyle = '#111823';
          ctx.fillRect(x, y + winH - 5, winW, 5);
        }
        if (on) ctx.fillRect(x, y, winW, winH);
        // 窗框十字
        ctx.fillStyle = '#0e0f12';
        ctx.fillRect(x + Math.floor(winW / 2), y, 2, winH);
        ctx.fillRect(x, y + Math.floor(winH / 2), winW, 2);
        // 防盗网
        ctx.fillStyle = 'rgba(18,18,20,0.8)';
        for (let k = 4; k < winW; k += 8) ctx.fillRect(x + k, y - 2, 1, winH + 4);
        // 空调外机
        if (r() < 0.4) {
          ctx.fillStyle = '#8c8f93';
          ctx.fillRect(x + winW + 2, y + winH - 18, 22, 16);
          ctx.fillStyle = '#3b3e42';
          ctx.beginPath();
          ctx.arc(x + winW + 12, y + winH - 10, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (o.shop) {
      // 底层：卷帘门 + 招牌底色
      const signH = Math.round(0.7 * PX_PER_M);
      const shutterTop = Math.round(2.35 * PX_PER_M);
      ctx.fillStyle = '#5a5e63';
      ctx.fillRect(Math.round(0.5 * PX_PER_M), H - shutterTop, W - PX_PER_M, shutterTop);
      for (let y = H - shutterTop; y < H; y += 4) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(Math.round(0.5 * PX_PER_M), y, W - PX_PER_M, 1);
      }
      // 半边拉起的门：里面透出暖光
      ctx.fillStyle = '#1a1510';
      ctx.fillRect(Math.round(0.9 * PX_PER_M), H - Math.round(2.0 * PX_PER_M), Math.round(1.4 * PX_PER_M), Math.round(2.0 * PX_PER_M));
      ctx.fillStyle = '#ffb45e';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(Math.round(0.95 * PX_PER_M), H - Math.round(1.9 * PX_PER_M), Math.round(1.3 * PX_PER_M), Math.round(1.9 * PX_PER_M));
      ctx.globalAlpha = 1;
      // 招牌底色条
      ctx.fillStyle = '#3f1512';
      ctx.fillRect(0, H - shutterTop - signH, W, signH);
      ctx.fillStyle = '#7a2a20';
      ctx.fillRect(0, H - shutterTop - signH + 3, W, 2);
    } else {
      // 底楼零星亮门
      ctx.fillStyle = '#241a12';
      ctx.fillRect(Math.round(W / 2 - 24), H - Math.round(2.0 * PX_PER_M), 48, Math.round(2.0 * PX_PER_M));
      ctx.fillStyle = '#d98a3a';
      ctx.globalAlpha = 0.5;
      ctx.fillRect(Math.round(W / 2 - 21), H - Math.round(1.9 * PX_PER_M), 42, Math.round(1.8 * PX_PER_M));
      ctx.globalAlpha = 1;
    }
  });

  return { texture, litWindows: lit };
}

/** 屋顶：铁皮/水泥，64×64 = 2m×2m */
export function makeRoof(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    ctx.fillStyle = '#3d3a36';
    ctx.fillRect(0, 0, 64, 64);
    const r = rng(91);
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = '#2c2a27';
      ctx.fillRect(x, 0, 2, 64);
      ctx.fillStyle = '#4a4640';
      ctx.fillRect(x + 2, 0, 1, 64);
    }
    for (let i = 0; i < 120; i++) ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1, 1);
    ctx.fillStyle = 'rgba(84,88,64,0.5)';
    for (let i = 0; i < 10; i++) ctx.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 3, 2);
  }, true);
}

/** 发光招牌文字（不透明），w/h 米 */
export function makeSign(text: string, bg: string, fg: string, wM: number, hM: number): THREE.CanvasTexture {
  const W = Math.round(wM * PX_PER_M);
  const H = Math.round(hM * PX_PER_M);
  return canvasTex(W, H, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.fillStyle = fg;
    const size = Math.floor(H * 0.62);
    ctx.font = `bold ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, H / 2 + 1);
  });
}

/** 暖光晕，给路灯/灯串做假 bloom */
export function makeGlow(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,214,150,1)');
    g.addColorStop(0.25, 'rgba(255,176,96,0.55)');
    g.addColorStop(0.6, 'rgba(255,140,60,0.16)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

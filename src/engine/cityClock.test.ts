import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import {
  CLOCK_CONFIG,
  actionClockMinutes,
  activePedestrianCount,
  advanceClockForAction,
  advanceClockForSleep,
  advanceGameMinutes,
  advanceWander,
  confirmQuarterClock,
  formatClock,
  getShopHours,
  isShopOpenAt,
  pauseReasonFor,
  pedestrianDensityAt,
  shopLightLevel,
  shopOpenFactor,
  skyAt,
  solarElevationDeg,
  wanderGameMinutesPerSecond,
  wrapMinutes,
} from './cityClock';
import { executeStreetShopAction } from './streetSession';
import { createNewGame } from './gameLoop';
import { migrateSaveState } from './storage';
import { STREET_SHOP_CENTERS, type StreetShopId } from '../street/streetBridge';

function loadConfig(): GameConfigBundle {
  const dir = path.resolve(process.cwd(), 'public/data');
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  return {
    origins: read('origins'),
    talents: read('talents'),
    skills: read('skills'),
    routes: read('routes'),
    trends: read('trends'),
    npcs: read('npcs'),
    events: read('events'),
    endings: read('endings'),
    locations: read('locations'),
    parttime: read('parttime'),
    stress: read('stress'),
    items: read('items'),
    careers: read('careers'),
    roads: { business: read('roads_business'), living: read('roads_living') },
    interiors: read('interiors'),
    clock: read('clock'),
  };
}

const config = loadConfig();
const newGame = () => createNewGame(config, 'urban_village_youth', [], 'normal');

function hexChannels(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

describe('混合时间系统 · 配置与流速', () => {
  it('集中配置文件：闲逛 1 现实分钟 = 8 游戏分钟，暂停项齐全', () => {
    const onDisk = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/data/clock.json'), 'utf8'),
    );
    expect(onDisk.wander.realMinutesToGameMinutes).toBe(8);
    expect(CLOCK_CONFIG.wander.realMinutesToGameMinutes).toBe(8);
    expect(onDisk.pausedBy).toEqual(['bag', 'settings', 'longTalk', 'majorChoice']);
    expect(wanderGameMinutesPerSecond(config.clock)).toBeCloseTo(8 / 60, 6);
  });

  it('街道闲逛：现实 60 秒推进 8 游戏分钟，跨午夜回绕', () => {
    const start = 10 * 60; // 10:00
    expect(advanceWander(start, 60)).toBe(start + 8);
    expect(advanceWander(start, 15)).toBe(start + 2);
    expect(advanceWander(start, 0)).toBe(start);
    expect(advanceWander(23 * 60 + 55, 60)).toBe((23 * 60 + 55 + 8) % 1440); // 00:03
    // 连续多小时闲逛只回绕时钟，不跨季：23:50 起闲逛 90 现实秒 = 12 游戏分钟
    expect(advanceWander(23 * 60 + 50, 90)).toBe(2);
  });

  it('固定推进：wrapMinutes / advanceGameMinutes / formatClock 边界正确', () => {
    expect(wrapMinutes(-1)).toBe(1439);
    expect(wrapMinutes(1440)).toBe(0);
    expect(wrapMinutes(Number.NaN)).toBe(0);
    expect(advanceGameMinutes(510, 180)).toBe(690);
    expect(advanceGameMinutes(1380, 120)).toBe(60);
    expect(advanceGameMinutes(undefined, 30)).toBe(570); // 缺省 09:00 + 30 分钟
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(510)).toBe('08:30');
    expect(formatClock(1100.9)).toBe('18:20');
  });

  it('城市时钟跨天不改变季度、回合、现金与阶段（不惩罚探索）', () => {
    const state = newGame();
    expect(state.turn).toBe(1);
    const late = { ...state, clockMinutes: 23 * 60 + 59 };
    // 在街角一直站到凌晨再到清晨，推过整天也只回绕分钟
    const after = advanceClockForAction(late, 'sleep', undefined, config.clock);
    expect(after.turn).toBe(state.turn);
    expect(after.phase).toBe(state.phase);
    expect(after.cash).toBe(state.cash);
    expect(after.maxTurns).toBe(state.maxTurns);
    expect(after.clockMinutes).toBe(advanceGameMinutes(23 * 60 + 59, 480));
  });
});

describe('混合时间系统 · 行动推进（工作 / 休息 / 睡眠 / 季度确认）', () => {
  it('工作与送外卖一班按任务类型推进 2~4 小时', () => {
    const workIds = [
      'cafe_parttime',
      'bakery_helper',
      'bakery_partner_shift',
      'store_porter',
      'fruit_porter',
      'wang_help_prep',
      'wang_poach_promo',
      'liu_route_drill',
      'liu_deputy_dispatch',
      'liu_private_run',
      'florist_delivery_run',
      'delivery_ride',
    ];
    for (const id of workIds) {
      const minutes = actionClockMinutes(id, 'work', config.clock);
      expect(minutes, id).toBeGreaterThanOrEqual(120);
      expect(minutes, id).toBeLessThanOrEqual(240);
    }
    expect(actionClockMinutes('florist_delivery_run', 'work', config.clock)).toBe(240);
    expect(actionClockMinutes('delivery_ride', 'work', config.clock)).toBe(240);
    expect(actionClockMinutes('cafe_parttime', 'work', config.clock)).toBe(180);
    // 未知工作动作按类型兜底 3 小时
    expect(actionClockMinutes('some_new_shift', 'work', config.clock)).toBe(180);
  });

  it('打工 / 休息经 executeStreetShopAction 真实推进时钟，经济与季度不变', () => {
    const state = newGame();
    const before = { ...state, clockMinutes: 510 };
    const work = executeStreetShopAction(before, config, 'camellia_cafe', 'cafe_parttime');
    expect(work.ok).toBe(true);
    expect(work.state.clockMinutes).toBe(510 + 180);
    expect(work.state.turn).toBe(before.turn);
    expect(work.state.lastQuarterSummary).toEqual(before.lastQuarterSummary);
    expect(work.cashDelta).toBe(work.state.cash - before.cash);
    expect(work.cashDelta).toBeGreaterThan(0);

    // 休息在行动阶段执行（季度阶段切换沿用原逻辑，不在此用例范围内）
    const actionPhase = { ...before, phase: 'action' as const };
    const rest = executeStreetShopAction(actionPhase, config, 'camellia_cafe', 'cafe_rest');
    expect(rest.ok).toBe(true);
    expect(rest.state.clockMinutes).toBe(510 + 40);

    const purchase = executeStreetShopAction(before, config, 'camellia_cafe', 'cafe_coffee');
    expect(purchase.ok).toBe(true);
    expect(purchase.state.clockMinutes).toBe(510 + 10);
    // 失败动作不推进时间
    const poor = { ...before, cash: 0 };
    const failed = executeStreetShopAction(poor, config, 'camellia_cafe', 'cafe_coffee');
    expect(failed.ok).toBe(false);
    expect(failed.state.clockMinutes).toBe(before.clockMinutes);
  });

  it('睡眠推进指定时长并回绕；季度确认后推进到新季度清晨', () => {
    const night = { ...newGame(), clockMinutes: 23 * 60 };
    const morning = advanceClockForSleep(night, config.clock);
    expect(morning.clockMinutes).toBe(7 * 60);
    expect(morning.turn).toBe(night.turn);
    const day = advanceClockForSleep({ ...newGame(), clockMinutes: 10 * 60 }, config.clock);
    expect(day.clockMinutes).toBe(18 * 60);

    const endOfQuarter = { ...newGame(), clockMinutes: 21 * 60 + 40, turn: 3 };
    const confirmed = confirmQuarterClock(endOfQuarter, config.clock);
    expect(confirmed.clockMinutes).toBe(510);
    expect(confirmed.turn).toBe(3);
    expect(confirmed.cash).toBe(endOfQuarter.cash);
  });
});

describe('混合时间系统 · 暂停规则', () => {
  it('背包、设置、长对话、重大剧情选择暂停；其余面板不暂停', () => {
    expect(pauseReasonFor({ drawer: 'bag' })).toBe('bag');
    expect(pauseReasonFor({ drawer: 'phone', phoneApp: 'settings' })).toBe('settings');
    expect(pauseReasonFor({ drawer: 'talk' })).toBe('longTalk');
    expect(pauseReasonFor({ drawer: 'shop' })).toBe('longTalk');
    expect(pauseReasonFor({ drawer: 'none', talking: true })).toBe('longTalk');
    expect(pauseReasonFor({ drawer: 'event' })).toBe('majorChoice');
    expect(pauseReasonFor({ drawer: 'report' })).toBe('majorChoice');
    expect(pauseReasonFor({ drawer: 'none', mandatory: true })).toBe('majorChoice');
    for (const drawer of ['none', 'tasks', 'map', 'career', 'log', 'menu']) {
      expect(pauseReasonFor({ drawer }), drawer).toBeNull();
    }
    expect(pauseReasonFor({ drawer: 'phone', phoneApp: 'lock' })).toBeNull();
    expect(pauseReasonFor({ drawer: 'phone', phoneApp: 'messages' })).toBeNull();
  });
});

describe('混合时间系统 · 连续光照（太阳高度角驱动，无四段硬切）', () => {
  it('太阳高度角：正午最高、午夜最低、日出日落为 0°', () => {
    expect(solarElevationDeg(735)).toBeGreaterThan(70);
    expect(solarElevationDeg(0)).toBeLessThan(-60);
    expect(solarElevationDeg(360)).toBeCloseTo(0, 5);
    expect(solarElevationDeg(1110)).toBeCloseTo(0, 5);
    expect(solarElevationDeg(375)).toBeGreaterThan(0); // 06:15 清晨
    expect(solarElevationDeg(1100)).toBeGreaterThan(0); // 18:20 夕阳
  });

  it('天色/光照逐分钟连续变化，没有离散硬切', () => {
    let prev = skyAt(0);
    for (let m = 1; m <= 1440; m++) {
      const cur = skyAt(m);
      expect(Math.abs(cur.ambientAlpha - prev.ambientAlpha), `ambient@${m}`).toBeLessThan(0.03);
      expect(Math.abs(cur.lightAlpha - prev.lightAlpha), `lights@${m}`).toBeLessThan(0.08);
      expect(Math.abs(cur.daylight - prev.daylight), `daylight@${m}`).toBeLessThan(0.04);
      const a = hexChannels(prev.tint);
      const b = hexChannels(cur.tint);
      for (let c = 0; c < 3; c++) {
        expect(Math.abs(a[c] - b[c]), `tint@${m}`).toBeLessThanOrEqual(16);
      }
      prev = cur;
    }
  });

  it('清晨 / 正午 / 夕阳 / 夜晚 的天空与灯光符合预期', () => {
    const dawn = skyAt(375); // 06:15
    const noon = skyAt(735); // 12:15
    const dusk = skyAt(1100); // 18:20
    const night = skyAt(1290); // 21:30
    expect(noon.ambientAlpha).toBe(0);
    expect(noon.lightAlpha).toBeCloseTo(0, 5);
    expect(noon.daylight).toBe(1);
    expect(noon.tint.toLowerCase()).toBe('#fff9f0');
    expect(night.ambientAlpha).toBe(1);
    expect(night.lightAlpha).toBe(1);
    expect(night.daylight).toBe(0);
    expect(dawn.daylight).toBeGreaterThan(0.1);
    expect(dawn.daylight).toBeLessThan(0.9);
    expect(dawn.lightAlpha).toBeGreaterThan(0.5);
    expect(dusk.golden).toBeGreaterThan(0.8);
    // 夕阳偏暖（红 > 蓝），清晨偏冷（蓝 > 红）
    const [dr, , db] = hexChannels(dusk.tint);
    const [ar, , ab] = hexChannels(dawn.tint);
    expect(dr).toBeGreaterThan(db);
    expect(ab).toBeGreaterThan(ar);
    expect(dusk.ambientAlpha).toBeGreaterThan(0.3);
    expect(dusk.ambientAlpha).toBeLessThan(0.9);
  });

  it('夕阳时段影子拉长、正午影子最短，且早晚方向相反', () => {
    const sunrise = skyAt(380);
    const noon = skyAt(735);
    const sunset = skyAt(1100);
    const len = (s: ReturnType<typeof skyAt>) => Math.hypot(s.shadowDx, s.shadowDy);
    expect(len(sunrise)).toBeGreaterThan(len(noon) * 1.5);
    expect(len(sunset)).toBeGreaterThan(len(noon) * 1.5);
    expect(sunrise.shadowSide).toBe(1); // 上午影子偏右
    expect(sunset.shadowSide).toBe(-1); // 下午影子偏左
    expect(sunset.shadowAlpha).toBeGreaterThan(0.05);
    expect(noon.shadowAlpha).toBeGreaterThan(sunset.shadowAlpha);
    expect(skyAt(1290).shadowAlpha).toBe(0); // 夜晚由路灯投影
    expect(skyAt(1100).shadowReach).toBeGreaterThan(noon.shadowReach);
  });

  it('店铺灯逐盏亮起、清晨反向、打烊店面不亮', () => {
    // 任意时刻：靠前的店铺先亮（0 号阈值最低）
    for (let m = 0; m < 1440; m += 5) {
      const s = skyAt(m);
      const steady = STREET_SHOP_CENTERS.map((shop) => shopOpenFactor(shop.id, m) === 1);
      const levels = STREET_SHOP_CENTERS.map((_, i) => shopLightLevel(i, s));
      for (let i = 1; i < levels.length; i++) {
        // 打烊/开门淡入淡出窗口内允许单店更暗；稳定营业时严格按阈值先后点亮
        if (!steady[i] || !steady[i - 1]) continue;
        expect(levels[i - 1], `m=${m} shop ${i}`).toBeGreaterThanOrEqual(levels[i] - 1e-9);
      }
    }
    // 傍晚存在“部分亮”的过渡分钟：第一盏已亮、最后一盏未亮
    let duskPartial = false;
    for (let m = 17 * 60; m < 19 * 60; m++) {
      const s = skyAt(m);
      const first = shopLightLevel(0, s);
      const last = shopLightLevel(5, s);
      if (first > 0.2 && last === 0) {
        duskPartial = true;
        break;
      }
    }
    expect(duskPartial).toBe(true);
    // 清晨反向：天色渐亮时高阈值（靠后）的店铺先熄，靠前的店铺最后熄灭
    // （用餐时段把营业窗口固定在营业时间，隔离开门时间因子单独看天色）
    let dawnPartial = false;
    for (let m = 5 * 60; m < 7 * 60; m++) {
      const s = { ...skyAt(m), minutes: 12 * 60 };
      if (shopLightLevel(0, s) > 0.2 && shopLightLevel(5, s) === 0) {
        dawnPartial = true;
        // 与傍晚同一亮度相比：傍晚是 0 号先亮、5 号未亮；清晨是 5 号已灭、0 号仍亮
        expect(shopLightLevel(0, s)).toBeGreaterThan(shopLightLevel(5, s));
        break;
      }
    }
    expect(dawnPartial).toBe(true);
    // 19:00 六店全开且全亮；21:00 日和面包已打烊变暗，青禾仍亮
    const evening = skyAt(19 * 60);
    for (let i = 0; i < 6; i++) expect(shopLightLevel(i, evening)).toBeGreaterThan(0.99);
    const late = skyAt(21 * 60);
    const bakery = STREET_SHOP_CENTERS.findIndex((s) => s.id === 'rihe_bakery');
    const store = STREET_SHOP_CENTERS.findIndex((s) => s.id === 'qinghe_store');
    expect(shopLightLevel(bakery, late)).toBe(0);
    expect(shopLightLevel(store, late)).toBeGreaterThan(0.99);
  });
});

describe('混合时间系统 · 作息挂钩（营业开关 / 行人密度）', () => {
  it('营业时间：正午全开、凌晨全关、清晨书局未开门、店家错峰打烊', () => {
    const ids = STREET_SHOP_CENTERS.map((s) => s.id);
    for (const id of ids) {
      expect(isShopOpenAt(id, 12 * 60), id).toBe(true);
      expect(isShopOpenAt(id, 3 * 60), id).toBe(false);
    }
    expect(isShopOpenAt('nanfeng_florist', 8 * 60 + 30)).toBe(true);
    expect(isShopOpenAt('camellia_cafe', 8 * 60 + 30)).toBe(true);
    expect(isShopOpenAt('rihe_bakery', 8 * 60 + 30)).toBe(true);
    expect(isShopOpenAt('qinghe_store', 8 * 60 + 30)).toBe(true);
    expect(isShopOpenAt('dongqiao_books', 8 * 60 + 30)).toBe(false);
    expect(isShopOpenAt('dongqiao_books', 9 * 60)).toBe(true);
    expect(isShopOpenAt('dongqiao_fruit', 19 * 60 + 31)).toBe(false);
    expect(isShopOpenAt('qinghe_store', 22 * 60 + 12)).toBe(true);
    expect(isShopOpenAt('qinghe_store', 22 * 60 + 31)).toBe(false);
    expect(getShopHours('camellia_cafe')).toMatchObject({ open: '08:00', close: '22:00' });
    // 开门/打烊淡入淡出
    expect(getShopHours('dongqiao_books' as StreetShopId)?.openMinutes).toBe(540);
    // 深夜天色下检验面包店 06:30 开门后的灯光淡入（隔离天色因子）
    const darkSky = skyAt(1290);
    const bakeryIdx = STREET_SHOP_CENTERS.findIndex((s) => s.id === 'rihe_bakery');
    const before = shopLightLevel(bakeryIdx, { ...darkSky, minutes: 6 * 60 + 29 });
    const during = shopLightLevel(bakeryIdx, { ...darkSky, minutes: 6 * 60 + 35 });
    const after = shopLightLevel(bakeryIdx, { ...darkSky, minutes: 6 * 60 + 45 });
    expect(before).toBe(0);
    expect(during).toBeCloseTo(0.5, 5);
    expect(after).toBe(1);
    // 同理打烊前 5 分钟灯光淡出
    expect(shopLightLevel(bakeryIdx, { ...darkSky, minutes: 19 * 60 + 55 })).toBeCloseTo(0.5, 5);
    expect(shopLightLevel(bakeryIdx, { ...darkSky, minutes: 20 * 60 })).toBe(0);
  });

  it('行人密度：清晨少、正午多、深夜稀', () => {
    const dawn = activePedestrianCount(6 * 60, 8);
    const morning = activePedestrianCount(8 * 60, 8);
    const noon = activePedestrianCount(12 * 60, 8);
    const dusk = activePedestrianCount(18 * 60 + 30, 8);
    const late = activePedestrianCount(2 * 60, 8);
    const midnight = activePedestrianCount(23 * 60 + 30, 8);
    expect(noon).toBe(8);
    expect(late).toBe(2);
    expect(dawn).toBeLessThan(morning);
    expect(morning).toBeLessThan(noon);
    expect(late).toBeLessThan(dawn);
    expect(midnight).toBeLessThan(dawn);
    expect(dusk).toBeGreaterThan(dawn);
    expect(pedestrianDensityAt(12 * 60)).toBe(1);
    expect(pedestrianDensityAt(2 * 60)).toBeLessThan(0.1);
    // 小时之间平滑插值
    expect(activePedestrianCount(11 * 60 + 30, 8)).toBeGreaterThanOrEqual(7);
  });
});

describe('混合时间系统 · 旧存档兼容', () => {
  it('缺少 clockMinutes 的旧存档迁移后补 08:30，其余字段与回合不变', () => {
    const fresh = newGame();
    const legacy = { ...fresh, clockMinutes: undefined } as unknown as GameState;
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.clockMinutes).toBe(510);
    expect(migrated.turn).toBe(fresh.turn);
    expect(migrated.cash).toBe(fresh.cash);
    expect(migrated.phase).toBe(fresh.phase);
    // 已有连续时间（如 10:37）的存档按原样保留，不被四段整点覆盖
    const midMorning = migrateSaveState({ ...fresh, clockMinutes: 637 }, config);
    expect(midMorning.clockMinutes).toBe(637);
  });
});

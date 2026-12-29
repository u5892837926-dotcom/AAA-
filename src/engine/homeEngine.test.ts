import { ensureChenArc } from './chenArcEngine';
import { energyGuidance } from './energyGuidance';
import { getInventoryState, useInventoryItem } from './inventoryEngine';
import { getEffectiveEnergyMax } from './stressEngine';
import { isShopOpenAt } from './cityClock';
import { getActiveNeighborsAt } from './neighborEngine';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import { createNewGame } from './gameLoop';
import {
  FURNITURE_CATALOG,
  HOME_COOK_FALLBACK_COST,
  cookAtHome,
  ensureHomeState,
  getHomeAccessStatus,
  showerAtHome,
  sleepAtHome,
  studyAtHomeDesk,
  orderHomeFurniture,
  upgradeHomeFurniture,
  workAtHomeDesk,
} from './homeEngine';
import { addItemToInventory, hasInventoryItem } from './inventoryEngine';
import { createRng } from './rng';
import { migrateSaveState } from './storage';
import { computeStaminaMax } from './stressEngine';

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

function makeState(over: Partial<GameState> = {}): GameState {
  const base = createNewGame(config, 'urban_village_youth', [], 'normal', 42);
  return {
    ...base,
    cash: 10000,
    clockMinutes: 600,
    stats: { ...base.stats, energy: 1, stamina: 40, stress: 50 },
    ...over,
  };
}

describe('出租屋引擎与三档家具升级', () => {
  it('睡觉推进 8 小时不跨季度，回精力/体力/降压随床铺档位提升，并限制每季精力恢复次数', () => {
    const s1 = makeState();
    const r1 = sleepAtHome(s1, config);
    expect(r1.ok).toBe(true);
    expect(r1.state.turn).toBe(s1.turn);
    expect(r1.state.clockMinutes).toBe(1080);
    expect(r1.state.stats.energy).toBe(2);
    expect(r1.state.stats.stamina).toBe(66);
    expect(r1.state.stats.stress).toBe(44);

    // Lv.3 床铺回满精力、体力 +55、压力 -16
    const s3 = makeState({
      homeState: { bedLevel: 3, deskLevel: 1, applianceLevel: 1, sleepsThisTurn: 0, lastResetTurn: 1 },
    });
    const r3 = sleepAtHome(s3, config);
    expect(r3.state.stats.energy).toBe(s3.stats.energyMax);
    expect(r3.state.stats.stamina).toBe(95);
    expect(r3.state.stats.stress).toBe(34);

    // 超过每季 2 次后仍可补觉但不额外加精力
    const capped = makeState({
      homeState: { bedLevel: 3, deskLevel: 1, applianceLevel: 1, sleepsThisTurn: 2, lastResetTurn: 1 },
    });
    const rc = sleepAtHome(capped, config);
    expect(rc.ok).toBe(true);
    expect(rc.state.stats.energy).toBe(capped.stats.energy);
  });

  it('做饭优先消耗买菜食材包（免费），否则扣 ¥22；家电 Lv.2+ 额外打包家常热饭', () => {
    const noPack = makeState();
    const rFallback = cookAtHome(noPack, config);
    expect(rFallback.ok).toBe(true);
    expect(rFallback.state.cash).toBe(noPack.cash - HOME_COOK_FALLBACK_COST);
    expect(rFallback.state.clockMinutes).toBe(645);
    expect(hasInventoryItem(rFallback.state, 'home_meal')).toBe(false);

    const withPack = addItemToInventory(
      makeState({ homeState: { bedLevel: 1, deskLevel: 1, applianceLevel: 2, lastResetTurn: 1 } }),
      config,
      'grocery_pack',
      1,
    ).state;
    const rPack = cookAtHome(withPack, config);
    expect(rPack.ok).toBe(true);
    expect(rPack.state.cash).toBe(withPack.cash);
    expect(hasInventoryItem(rPack.state, 'grocery_pack')).toBe(false);
    expect(hasInventoryItem(rPack.state, 'home_meal')).toBe(true);
  });

  it('洗澡免费降压，家电档位越高降压和体力恢复越多', () => {
    const r1 = showerAtHome(makeState(), config);
    const r3 = showerAtHome(
      makeState({ homeState: { bedLevel: 1, deskLevel: 1, applianceLevel: 3, lastResetTurn: 1 } }),
      config,
    );
    expect(r1.state.stats.stress).toBe(40);
    expect(r3.state.stats.stress).toBe(26);
    expect(r3.state.stats.stamina).toBe(52);
  });

  it('书桌学习折扣与远程接单收益随书桌档位递增', () => {
    const s1 = makeState();
    const s3 = makeState({ homeState: { bedLevel: 1, deskLevel: 3, applianceLevel: 1, lastResetTurn: 1 } });
    const study1 = studyAtHomeDesk(s1, config, 'eloquence');
    const study3 = studyAtHomeDesk(s3, config, 'eloquence');
    expect(study1.ok && study3.ok).toBe(true);
    expect(s3.cash - study3.state.cash).toBeLessThan(s1.cash - study1.state.cash);
    expect(study3.state.skills.eloquence).toBe(s3.skills.eloquence + 1);
    expect(study3.state.stats.stress).toBe(46);

    const w1 = workAtHomeDesk(s1, config, createRng(7));
    const w3 = workAtHomeDesk(s3, config, createRng(7));
    expect(w3.state.cash - s3.cash).toBeGreaterThan(w1.state.cash - s1.cash);
  });

  it('家具升级 Lv.1 -> Lv.2 -> Lv.3 校验资金、封顶 Lv.3，床铺升级提升体力上限', () => {
    const s0 = makeState();
    const baseCap = computeStaminaMax(s0, config);
    const u2 = upgradeHomeFurniture(orderHomeFurniture(s0, 'bed').state, config, 'bed');
    expect(u2.ok).toBe(true);
    expect(u2.state.cash).toBe(s0.cash - FURNITURE_CATALOG.bed[1].cost);
    expect(ensureHomeState(u2.state).bedLevel).toBe(2);
    expect(computeStaminaMax(u2.state, config)).toBe(baseCap + 5);

    const u3 = upgradeHomeFurniture(orderHomeFurniture(u2.state, 'bed').state, config, 'bed');
    expect(u3.ok).toBe(true);
    expect(ensureHomeState(u3.state).bedLevel).toBe(3);
    expect(computeStaminaMax(u3.state, config)).toBe(baseCap + 12);

    const over = upgradeHomeFurniture(u3.state, config, 'bed');
    expect(over.ok).toBe(false);
    expect(orderHomeFurniture(makeState({ cash: 100 }), 'desk').ok).toBe(false);
  });

  it('门禁状态覆盖未租房 / 正常租住 / 欠租提醒 / 连欠锁门 / 已退租', () => {
    const unmet = makeState();
    expect(getHomeAccessStatus(unmet)).toMatchObject({ allowed: false, status: 'unrented' });

    const renting = makeState({
      chenArc: {
        stage: 'acquainted',
        metTurn: 1,
        workShiftsCount: 1,
        totalEarned: 0,
        memoryNotes: [],
        nodesDone: ['view_room'],
        rentMonthly: 450,
        arrearsCount: 0,
        renting: true,
        subletUnlocked: false,
        repairedRoom: false,
        rentGrace: false,
        arrearsByWork: false,
      },
    });
    expect(getHomeAccessStatus(renting)).toMatchObject({ allowed: true, status: 'renting' });

    const warn = { ...renting, chenArc: { ...renting.chenArc!, arrearsCount: 1 } };
    expect(getHomeAccessStatus(warn)).toMatchObject({ allowed: true, status: 'arrears_warning' });

    const locked = { ...renting, chenArc: { ...renting.chenArc!, arrearsCount: 2 } };
    expect(getHomeAccessStatus(locked)).toMatchObject({ allowed: false, status: 'arrears_locked' });

    const evicted = { ...renting, chenArc: { ...renting.chenArc!, renting: false } };
    expect(getHomeAccessStatus(evicted)).toMatchObject({ allowed: false, status: 'evicted' });
  });

  it('旧版 v0.4.0 存档（无 homeState / neighborState / chenArc）可无损迁移且体力上限不变', () => {
    const raw = makeState({ cash: 3000, stats: { ...makeState().stats, stamina: 75 } });
    delete raw.homeState;
    delete raw.chenArc;
    const beforeCap = computeStaminaMax(raw, config);
    const migrated = migrateSaveState(raw, config);
    expect(migrated.cash).toBe(3000);
    expect(migrated.stats.stamina).toBe(75);
    expect(migrated.homeState).toBeUndefined();
    expect(migrated.stats.staminaMax).toBe(beforeCap);
  });
});

it.each(['bed', 'desk', 'appliance'] as const)('%s 网购先扣款，跨季保留，摆放不重复收费', cat => {
  const s = makeState();
  const ordered = orderHomeFurniture(s, cat);
  expect(ordered.ok).toBe(true);
  expect(orderHomeFurniture(ordered.state, cat).ok).toBe(false);
  expect(computeStaminaMax(ordered.state, config)).toBe(computeStaminaMax(s, config));
  const placed = upgradeHomeFurniture({ ...ordered.state, turn: s.turn + 1 }, config, cat);
  expect(placed.ok).toBe(true);
  expect(placed.state.cash).toBe(s.cash - FURNITURE_CATALOG[cat][1].cost);
  expect(upgradeHomeFurniture(placed.state, config, cat).ok).toBe(false);
});

it('跨夜按实际恢复量反馈，早晨作息更新但季度不动', () => {
  const base = makeState();
  const night = { ...base, clockMinutes: 1390, stats: { ...base.stats,
    stamina: base.stats.staminaMax - 2, stress: 2, energy: base.stats.energyMax } };
  night.stats.energy = getEffectiveEnergyMax(night, config);
  const wake = sleepAtHome(night, config);
  expect(wake.state.turn).toBe(night.turn);
  expect(wake.state.clockMinutes).toBe(430);
  expect(wake.message).toContain('23:10→次日07:10');
  expect(wake.message).toContain('精力0 体力+2 压力-2');
  expect(getActiveNeighborsAt(night.clockMinutes)).toHaveLength(0);
  expect(getActiveNeighborsAt(wake.state.clockMinutes!).some(n => n.activity === '晨练打太极')).toBe(true);
  expect(isShopOpenAt('camellia_cafe', wake.state.clockMinutes!)).toBe(false);
  expect(isShopOpenAt('camellia_cafe', 480)).toBe(true);
});

describe('店铺精力指引', () => {
  function empty() {
    const s = makeState();
    return { ...s, stats: { ...s.stats, energy: 0 } };
  }

  it('按门禁与本季剩余回精次数提示睡觉', () => {
    const s = empty();
    expect(energyGuidance(s, config).sleeps).toBe(0);
    const rented = { ...s, chenArc: { ...ensureChenArc(s), renting: true } };
    expect(energyGuidance(rented, config).sleeps).toBe(2);
    const locked = { ...rented, chenArc: { ...rented.chenArc, arrearsCount: 2 } };
    expect(energyGuidance(locked, config).sleeps).toBe(0);
    const used = { ...rented, homeState: { ...ensureHomeState(rented), sleepsThisTurn: 2 } };
    expect(energyGuidance(used, config).sleeps).toBe(0);
    expect(energyGuidance({ ...used, turn: used.turn + 1 }, config).sleeps).toBe(2);
  });

  it('现金、营业时间、背包容量不足时不建议买咖啡', () => {
    const s = empty();
    expect(energyGuidance(s, config).coffee?.price).toBe(18);
    expect(energyGuidance({ ...s, cash: 17 }, config).coffee).toBeUndefined();
    expect(energyGuidance({ ...s, clockMinutes: 1320 }, config).coffee).toBeUndefined();
    const full = { ...s, inventoryState: { ...getInventoryState(s), baseCapacity: 0 } };
    expect(energyGuidance(full, config).coffee).toBeUndefined();
  });

  it('排除已限饮的功能饮料，喝咖啡不重置兼职名额', () => {
    const s = { ...empty(), partTimeCountThisTurn: 2 };
    const bag = addItemToInventory(addItemToInventory(s, config, 'energy_drink').state, config, 'coffee').state;
    const limited = { ...bag, inventoryState: { ...getInventoryState(bag), energyDrinksThisTurn: 2 } };
    const guide = energyGuidance(limited, config);
    expect(guide.items.map(i => i.id)).toEqual(['coffee']);
    expect(guide.coffee).toBeUndefined();
    const used = useInventoryItem(limited, config, 'coffee').state;
    expect(energyGuidance(used, config)).toMatchObject({ exhausted: false, shiftsFull: true, items: [] });
    expect(used.turn).toBe(s.turn);
  });
});

import { existsSync, readFileSync as readRawFile } from 'node:fs';
import { resolve } from 'node:path';
import { catalogue, doorstep } from './doorstep';
import { SHOP_PRODUCT_IMAGES } from '../street/phoneShop';

it('receives a paid parcel exactly once even after saving',()=>{
  const s=makeState();
  expect(doorstep(s,config,'coffee').ok).toBe(false);
  s.chenArc={...ensureChenArc(s),renting:true};
  const paid=doorstep(s,config,'coffee').state;
  expect(paid.cash).toBe(s.cash-18);
  const taken=doorstep(JSON.parse(JSON.stringify(paid)),config,'coffee',true);
  expect(taken.ok).toBe(true);
  expect(taken.state.cash).toBe(paid.cash);
  expect(doorstep(taken.state,config,'coffee',true).ok).toBe(false);
});

it('covers all 16 shop products with valid PNG assets and calibrated real-world prices', () => {
  const expectedItemPrices: Record<string, [number, number]> = {
    grocery_pack: [18, 0],
    soy_sauce: [8, 0],
    coffee: [18, 0],
    cap_mask: [39, 10],
    running_shoes: [399, 120],
    tea_gift_box: [168, 80],
    walkie_talkie: [158, 50],
    pos_machine: [299, 90],
    camera: [4699, 2300],
    laptop: [5999, 2900],
  };
  const ids = Object.values(catalogue).flat();
  expect(ids).toHaveLength(10);
  for (const id of ids) {
    const def = config.items.find((i) => i.id === id);
    expect(def, id).toBeDefined();
    expect([def!.price, def!.sellPrice], id).toEqual(expectedItemPrices[id]);
    expect(SHOP_PRODUCT_IMAGES[id], id).toBe(`./assets/shop/${id}.png`);
    const file = resolve(`public/assets/shop/${id}.png`);
    expect(existsSync(file), file).toBe(true);
    const bytes = readRawFile(file);
    expect(bytes.length, id).toBeGreaterThan(500);
    expect([...bytes.subarray(0, 4)], id).toEqual([0x89, 0x50, 0x4e, 0x47]);
  }

  const expectedFurnPrices: Record<string, number> = {
    bed_2: 600,
    bed_3: 1800,
    desk_2: 580,
    desk_3: 2200,
    appliance_2: 1180,
    appliance_3: 2680,
  };
  for (const key of ['bed', 'desk', 'appliance'] as const) {
    for (const tier of [2, 3] as const) {
      const spec = FURNITURE_CATALOG[key][tier - 1];
      const imgKey = `${key}_${tier}`;
      expect(spec.cost, imgKey).toBe(expectedFurnPrices[imgKey]);
      expect(SHOP_PRODUCT_IMAGES[imgKey], imgKey).toBe(`./assets/shop/${imgKey}.png`);
      const file = resolve(`public/assets/shop/${imgKey}.png`);
      expect(existsSync(file), file).toBe(true);
      const bytes = readRawFile(file);
      expect(bytes.length, imgKey).toBeGreaterThan(500);
      expect([...bytes.subarray(0, 4)], imgKey).toEqual([0x89, 0x50, 0x4e, 0x47]);
    }
  }

  // Legacy save without doorstepParcels still reads, orders, and collects cleanly
  const legacy = { ...makeState(), chenArc: { ...ensureChenArc(makeState()), renting: true } };
  delete legacy.doorstepParcels;
  const ordered = doorstep(legacy, config, 'cap_mask');
  expect(ordered.ok).toBe(true);
  expect(ordered.state.cash).toBe(legacy.cash - 39);
  const collected = doorstep(ordered.state, config, 'cap_mask', true);
  expect(collected.ok).toBe(true);
  expect(collected.state.doorstepParcels).toEqual([]);
});

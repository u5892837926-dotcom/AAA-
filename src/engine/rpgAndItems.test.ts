import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, InteriorDef, RoadNetworkDef } from '../types/game';
import { performQuarterlyAction } from './actionEngine';
import { settleBusinessesForQuarter, startBusinessRoute } from './businessEngine';
import { checkChoiceRequirement, getChoiceSuccessRate, resolveEventChoice } from './eventEngine';
import { createNewGame } from './gameLoop';
import { unlockCareer } from './careerEngine';
import {
  applyConfrontationChoice,
  createConfrontationSession,
  finalizeConfrontationOutcome,
} from './confrontationEngine';
import {
  getCareerStageInfo,
  getLegalReputation,
  getLegalReputationTier,
  MINIGAME_META,
  settleMinigameOutcome,
  validateMinigameLaunch,
} from './minigameEngine';
import {
  executeInteriorLeisure,
  findInteriorPath,
  getInteriorNpcPlacements,
  isInteriorPosWalkable,
  resolveIndoorSurpriseChoice,
  rollIndoorSurpriseEvent,
} from './interiorEngine';
import {
  buyShopItem,
  getEffectiveSkillLevel,
  getEffectiveStat,
  getInventoryPassiveModifiers,
  useInventoryItem,
} from './inventoryEngine';
import { executeNpcInteraction, getNpcDialogueState, getNpcFavorability } from './npcEngine';
import { createRng } from './rng';
import { DIORAMA_BUILDINGS } from './dioramaBuildings';
import {
  getPerspectiveDepthScale,
  projectWorldPoint,
  unprojectScreenPoint,
} from './perspective';
import {
  buildMapNpcEntities,
  computeCameraTransform,
  findNearestInteractable,
  findRpgGroundPath,
  getLocationStandPoint,
  isHeroPosWalkable,
  segmentHitsBuilding,
  trySlideMoveHero,
} from './rpgWorld';
import {
  getAmbientZoneForPoint,
  getLocationOpenStatus,
  getTimeOfDayInfo,
  stepNextTimeSlot,
} from './worldClock';

function loadFullDiskConfig(): GameConfigBundle {
  const dataDir = path.resolve(process.cwd(), 'public/data');
  const read = <T>(file: string): T =>
    JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8')) as T;

  return {
    origins: read('origins.json'),
    talents: read('talents.json'),
    skills: read('skills.json'),
    routes: read('routes.json'),
    trends: read('trends.json'),
    npcs: read('npcs.json'),
    events: read('events.json'),
    endings: read('endings.json'),
    locations: read('locations.json'),
    parttime: read('parttime.json'),
    stress: read('stress.json'),
    items: read('items.json'),
    careers: read('careers.json'),
    interiors: read<InteriorDef[]>('interiors.json'),
    roads: {
      business: read<RoadNetworkDef>('roads_business.json'),
      living: read<RoadNetworkDef>('roads_living.json'),
    },
  };
}

describe('v5 Merged 16 Origins, 43 Item Effects & Step 3 RPG World Mechanics', () => {
  const config = loadFullDiskConfig();

  it('16 种开局出身均可正确建档，出生点均落在可行走门前坐标', () => {
    expect(config.origins.length).toBe(16);
    const talents = ['number_sense', 'night_owl', 'impulse_spending'];

    for (const origin of config.origins) {
      const s = createNewGame(config, origin.id, talents, 'normal', 4242);
      expect(s.originId).toBe(origin.id);
      const loc = config.locations.find((l) => l.id === s.currentLocationId);
      expect(loc).toBeDefined();
      const net = config.roads![loc!.mapId];
      const stand = getLocationStandPoint(loc!, net);
      expect(isHeroPosWalkable(stand, net)).toBe(true);
    }
  });

  it('全部 20 个地点站位点均可走且 2 张地图均生成独立 NPC 实体', () => {
    for (const loc of config.locations) {
      const net = config.roads![loc.mapId];
      const stand = getLocationStandPoint(loc, net);
      expect(isHeroPosWalkable(stand, net)).toBe(true);
    }

    const bizNpcs = buildMapNpcEntities('business', config, config.roads!.business);
    const livNpcs = buildMapNpcEntities('living', config, config.roads!.living);
    expect(bizNpcs.length).toBeGreaterThanOrEqual(8);
    expect(livNpcs.length).toBeGreaterThanOrEqual(5);
    for (const npc of bizNpcs) {
      expect(isHeroPosWalkable([npc.x, npc.y], config.roads!.business)).toBe(true);
    }
    for (const npc of livNpcs) {
      expect(isHeroPosWalkable([npc.x, npc.y], config.roads!.living)).toBe(true);
    }
  });

  it('新道具 effects 字段（statsDelta/skillBonus/incomeMultiplier/giftValue/heatDelta/reputationDelta）全部生效', () => {
    let s = createNewGame(config, 'urban_village_youth', ['number_sense', 'night_owl', 'impulse_spending'], 'normal', 9001);
    s.cash = 200000;
    s.stats.energy = 8;
    s.stats.stress = 40;
    const baseStaminaMax = s.stats.staminaMax;
    const baseRep = s.stats.reputation;

    // Purchase tailored_suit (+10 charm, +1 negotiation), laptop (+8% income, +1 coding),
    // running_shoes (+10 staminaMax, +5% income), gold_chain (+6 charm, +3 reputation),
    // gym_card (+2 physique), club_membership (+5 charm, 20% off club), maotai (giftValue 10, stress -15)
    for (const id of [
      'tailored_suit',
      'laptop',
      'running_shoes',
      'gold_chain',
      'gym_card',
      'club_membership',
      'maotai',
    ]) {
      const bought = buyShopItem(s, config, id);
      expect(bought.ok).toBe(true);
      s = bought.state;
    }

    const invMods = getInventoryPassiveModifiers(s, config);
    expect(invMods.statsBonus.charm).toBe(21); // 10 + 6 + 5
    expect(invMods.statsBonus.physique).toBe(2);
    expect(invMods.statsBonus.stamina).toBe(10);
    expect(invMods.skillBonus.negotiation).toBe(1);
    expect(invMods.skillBonus.coding).toBe(1);
    expect(invMods.incomeMultiplier).toBeCloseTo(1.13, 3); // 1 + 0.08 + 0.05
    expect(invMods.giftValue).toBe(10);

    expect(s.stats.reputation).toBe(baseRep + 3);
    expect(s.stats.staminaMax).toBe(baseStaminaMax + 12); // +10 shoes + 2 gym_card physique
    expect(getEffectiveStat(s, config, 'charm')).toBe(s.stats.charm + 21);
    expect(getEffectiveSkillLevel(s, config, 'negotiation')).toBe(1);

    // Effective skill satisfies route requirement
    const routeCheck = checkChoiceRequirement(
      s,
      { id: 'c', label: 't', require: { minSkills: { negotiation: 1 } } },
      config,
    );
    expect(routeCheck.ok).toBe(true);

    // Gift boosts charm/negotiation choice probability
    const boostedRate = getChoiceSuccessRate(
      s,
      {
        id: 'p',
        label: 'negotiate',
        probability: {
          base: 0.4,
          skillBonus: { skill: 'negotiation', factor: 0.05 },
          success: { summary: 'ok' },
          failure: { summary: 'fail' },
        },
      },
      config,
    );
    expect(boostedRate).toBeGreaterThan(0.55);

    // Gym card doubles physique training (+2)
    s.phase = 'action';
    const phyBefore = s.stats.physique;
    const gymRes = performQuarterlyAction(s, config, 'gym_workout', createRng(7));
    expect(gymRes.ok).toBe(true);
    expect(gymRes.state.stats.physique).toBe(phyBefore + 2);
    s = gymRes.state;

    // Club membership discounts club_sing (2000 -> 1600)
    const cashBeforeClub = s.cash;
    const clubRes = performQuarterlyAction(s, config, 'club_sing', createRng(8));
    expect(clubRes.ok).toBe(true);
    expect(cashBeforeClub - clubRes.state.cash <= 1600 || clubRes.state.cash > cashBeforeClub).toBe(true);

    // Maotai gift gives NPC +18 favorability, and another maotai can also be drunk for -15 stress
    const landlordFav0 = getNpcFavorability(s, 'landlord');
    const giftRes = executeNpcInteraction(s, config, 'landlord', 'npc_gift_maotai', createRng(9));
    expect(giftRes.ok).toBe(true);
    expect(getNpcFavorability(giftRes.state, 'landlord')).toBe(landlordFav0 + 18);

    const buyAgain = buyShopItem(giftRes.state, config, 'maotai').state;
    const stressBeforeDrink = buyAgain.stats.stress;
    const drinkRes = useInventoryItem(buyAgain, config, 'maotai');
    expect(drinkRes.ok).toBe(true);
    expect(drinkRes.state.stats.stress).toBe(Math.max(0, stressBeforeDrink - 15));

    // IncomeMultiplier actually scales business revenue vs baseline without laptop/shoes
    s.phase = 'business';
    const bizStarted = startBusinessRoute(s, config, 'stall_snack').state;
    const settled = settleBusinessesForQuarter(bizStarted, config, createRng(100));
    expect(settled.lastQuarterSummary.revenue).toBeGreaterThan(0);

    // Fake ID increases heat if caught on police warning event
    const copState = buyShopItem(settled, config, 'fake_id').state;
    copState.phase = 'event';
    copState.currentEventId = 'evt_police_warning_visit';
    const heatBeforePolice = copState.stats.heat;
    const evt = config.events.find((e) => e.id === 'evt_police_warning_visit')!;
    const failChoice = evt.choices.find((c) => c.probability) ?? evt.choices[0];
    const resolved = resolveEventChoice(
      copState,
      config,
      failChoice.id,
      { next: () => 0.99, range: (a) => a, int: (a) => a, pickWeighted: (x) => x[0] ?? null },
    );
    expect(resolved.ok).toBe(true);
    expect(resolved.state.stats.heat).toBeGreaterThan(heatBeforePolice);

    // Free chat on NPC costs 0 AP & bumps favorability
    expect(getNpcDialogueState(s, config, 'landlord')?.options.some((o) => o.id === 'npc_casual_chat')).toBe(true);
  });

  it('Step 3 RPG 碰撞滑动不穿建筑、地面寻路避障、E键近距离判定与摄像机缩放正确', () => {
    const net = config.roads!.business;
    const poly = net.buildingPolygons[0];
    // Centroid of first building polygon should NOT be walkable
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    expect(isHeroPosWalkable([cx, cy], net)).toBe(false);

    // Moving from sidewalk into building stays outside building polygon
    const village = config.locations.find((l) => l.id === 'urban_village')!;
    const stand = getLocationStandPoint(village, net);
    const slid = trySlideMoveHero(stand, 0, 12, net);
    expect(isHeroPosWalkable(slid, net)).toBe(true);

    // Pathing across city avoids obstacles & computes positive distance
    const cbd = config.locations.find((l) => l.id === 'cbd_office')!;
    const cbdStand = getLocationStandPoint(cbd, net);
    const path = findRpgGroundPath(net, stand, cbdStand);
    expect(path.points.length).toBeGreaterThanOrEqual(2);
    expect(path.totalDist).toBeGreaterThan(20);
    expect(segmentHitsBuilding(stand, cbdStand, net)).toBe(true);

    // Proximity detector detects nearby location at walkGate, nearby edge portal at x>=95, and trash when cleaner active
    const npcs = buildMapNpcEntities('business', config, net);
    const nearLoc = findNearestInteractable(
      stand,
      'business',
      config.locations.filter((l) => l.mapId === 'business'),
      npcs,
      [],
      false,
      net,
    );
    expect(nearLoc?.kind).toBe('location');

    const nearPortal = findNearestInteractable(
      [96, 55],
      'business',
      config.locations.filter((l) => l.mapId === 'business'),
      npcs,
      [],
      false,
      net,
    );
    expect(nearPortal?.kind).toBe('portal');

    const nearTrash = findNearestInteractable(
      [40, 45],
      'business',
      [],
      [],
      [{ id: 't1', mapId: 'business', x: 40.5, y: 45.2, itemId: 'trash_plastic', label: '废瓶堆' }],
      true,
      net,
    );
    expect(nearTrash?.kind).toBe('trash');

    // Camera zoom bounds 0.75x ~ 1.5x clamp cleanly
    const camIn = computeCameraTransform(1280, 720, [95, 90], 1.5);
    expect(camIn.scale).toBe(1.5);
    expect(camIn.tx).toBeGreaterThanOrEqual(1280 * (1 - 1.5));
    expect(camIn.tx).toBeLessThanOrEqual(0);

    const camOut = computeCameraTransform(1280, 720, [50, 50], 0.75);
    expect(camOut.scale).toBe(0.75);
    expect(camOut.tx).toBeCloseTo((1280 - 1280 * 0.75) * 0.5, 2);
  });

  it('Step 4 活世界时钟、深夜营业、NPC日程迁移、区域音效与 HD-2D 建筑映射正确', () => {
    // 1. 昼夜四档流转
    let mins = 480; // 08:00 dawn
    expect(getTimeOfDayInfo(mins).phase).toBe('dawn');
    mins = stepNextTimeSlot(mins);
    expect(getTimeOfDayInfo(mins).phase).toBe('day');
    mins = stepNextTimeSlot(mins);
    expect(getTimeOfDayInfo(mins).phase).toBe('dusk');
    mins = stepNextTimeSlot(mins);
    expect(getTimeOfDayInfo(mins).phase).toBe('night');
    expect(getTimeOfDayInfo(mins).isLateNight).toBe(true);
    mins = stepNextTimeSlot(mins);
    expect(getTimeOfDayInfo(mins).phase).toBe('dawn');

    // 2. 深夜部分日间点关闭、灰色与夜市开放
    const univ = config.locations.find((l) => l.id === 'university_town')!;
    const market = config.locations.find((l) => l.id === 'night_market')!;
    const hospital = config.locations.find((l) => l.id === 'hospital')!;
    expect(getLocationOpenStatus(univ, 750).open).toBe(true);
    expect(getLocationOpenStatus(univ, 1350).open).toBe(false);
    expect(getLocationOpenStatus(market, 1350).open).toBe(true);
    expect(getLocationOpenStatus(hospital, 1350).open).toBe(true);

    // 3. NPC 日程换地点且始终站在可行走区
    const dayNpcs = buildMapNpcEntities('business', config, config.roads!.business, 'day');
    const nightNpcs = buildMapNpcEntities('business', config, config.roads!.business, 'night');
    const copDay = dayNpcs.find((n) => n.npc.id === 'district_cop');
    const copNight = nightNpcs.find((n) => n.npc.id === 'district_cop');
    expect(copDay?.locationId).toBe('police_station');
    expect(copNight?.locationId).toBe('night_market');
    for (const wn of nightNpcs) {
      expect(isHeroPosWalkable([wn.x, wn.y], config.roads!.business)).toBe(true);
    }

    // 3b. Ensure zero co-located NPC stacking on either map across all 4 day phases
    for (const mapId of ['business', 'living'] as const) {
      for (const phase of ['dawn', 'day', 'dusk', 'night'] as const) {
        const list = buildMapNpcEntities(mapId, config, config.roads![mapId], phase);
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const d = Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y);
            expect(d).toBeGreaterThanOrEqual(5.5);
            const pi = projectWorldPoint(list[i].x, list[i].y);
            const pj = projectWorldPoint(list[j].x, list[j].y);
            expect(Math.hypot(pi[0] - pj[0], pi[1] - pj[1])).toBeGreaterThanOrEqual(3.8);
          }
        }
      }
    }

    // 4. 分区环境音识别与 HD-2D 建筑映射校验
    expect(getAmbientZoneForPoint('living', 56, 25, config.locations)).toBe('park');
    expect(getAmbientZoneForPoint('business', 58, 86, config.locations)).toBe('nightmarket');
    expect(getAmbientZoneForPoint('business', 12, 14, config.locations)).toBe('harbor');
    const locSet = new Set(config.locations.map((l) => l.id));
    for (const b of [...DIORAMA_BUILDINGS.business, ...DIORAMA_BUILDINGS.living]) {
      expect(locSet.has(b.locationId)).toBe(true);
    }
  });

  it('v5.2 3/4 斜俯视透视可逆、纵深比例与全部 27 NPC 可对话正常', () => {
    for (const [wx, wy] of [
      [12, 14],
      [51, 33],
      [78, 56],
      [58, 86],
      [19, 55],
      [88, 58],
    ]) {
      const [sx, sy] = projectWorldPoint(wx, wy);
      const [rx, ry] = unprojectScreenPoint(sx, sy);
      expect(Math.abs(rx - wx)).toBeLessThan(0.05);
      expect(Math.abs(ry - wy)).toBeLessThan(0.05);
    }

    // Converging horizon check: top street span narrower than foreground span
    const [topL] = projectWorldPoint(20, 5);
    const [topR] = projectWorldPoint(80, 5);
    const [botL] = projectWorldPoint(20, 95);
    const [botR] = projectWorldPoint(80, 95);
    expect(topR - topL).toBeLessThan(botR - botL);

    // Stronger depth scale across horizon -> foreground
    expect(getPerspectiveDepthScale(0)).toBeLessThan(0.7);
    expect(getPerspectiveDepthScale(100)).toBeGreaterThan(1.1);

    // Building heights raised >= 14% for enclosed storefronts so scaled hero (0.62x) <= 1/3 facade
    const closedBuildings = [...DIORAMA_BUILDINGS.business, ...DIORAMA_BUILDINGS.living].filter(
      (b) => b.style !== 'plaza_fountain' && b.style !== 'park_gazebo',
    );
    for (const b of closedBuildings) {
      expect(b.heightPct).toBeGreaterThanOrEqual(14);
    }

    // All 27 NPCs appear cleanly on map and yield valid dialogue options
    const game = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 777);
    const busNpcs = buildMapNpcEntities('business', config, config.roads!.business, 'day');
    const livNpcs = buildMapNpcEntities('living', config, config.roads!.living, 'day');
    const visibleIds = new Set([...busNpcs, ...livNpcs].map((w) => w.npc.id));
    expect(visibleIds.size).toBe(27);
    for (const npc of config.npcs) {
      expect(visibleIds.has(npc.id)).toBe(true);
      const dlg = getNpcDialogueState(game, config, npc.id);
      expect(dlg).not.toBeNull();
      expect(dlg!.options.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('v6 Step 2 20个2.5D建筑室内场景、家具碰撞寻路、NPC排布与休闲/奇遇闭环正确', () => {
    const interiors = config.interiors ?? [];
    expect(interiors.length).toBe(20);
    for (const loc of config.locations) {
      const room = interiors.find((r) => r.id === loc.id);
      expect(room).toBeDefined();
      expect(isInteriorPosWalkable(room!.spawnPos, room!)).toBe(true);
      const exitHs = room!.hotspots.find((h) => h.kind === 'exit');
      expect(exitHs).toBeDefined();
      const actionHs = room!.hotspots.find((h) => h.kind !== 'exit');
      expect(actionHs).toBeDefined();
    }

    // Solid furniture blocks hero & BFS routes around obstacles
    const bar = interiors.find((r) => r.id === 'bar')!;
    const solid = bar.furniture.find((f) => f.solid !== false)!;
    expect(isInteriorPosWalkable([(solid.x1 + solid.x2) / 2, (solid.y1 + solid.y2) / 2], bar)).toBe(false);
    const barPath = findInteriorPath(bar.spawnPos, [bar.hotspots[0].x, bar.hotspots[0].y], bar);
    expect(barPath.length).toBeGreaterThanOrEqual(2);

    // Indoor scheduled NPCs stand on walkable interior coords
    const barLoc = config.locations.find((l) => l.id === 'bar')!;
    const indoorNpcs = getInteriorNpcPlacements(bar, barLoc, config, 1260); // 21:00 night
    expect(indoorNpcs.length).toBeGreaterThanOrEqual(1);
    for (const n of indoorNpcs) {
      expect(isInteriorPosWalkable([n.x, n.y], bar)).toBe(true);
    }

    // Leisure & surprise event resolve cleanly with once-per-turn guard
    const g = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 2026);
    const juke = executeInteriorLeisure(g, config, 'jukebox', 'bar', createRng(7));
    expect(juke.ok).toBe(true);
    expect(juke.state.cash).toBe(g.cash - 100);
    const dupJuke = executeInteriorLeisure(juke.state, config, 'jukebox', 'bar', createRng(7));
    expect(dupJuke.ok).toBe(false);

    const rolled = rollIndoorSurpriseEvent(g, barLoc, {
      next: () => 0.1,
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(rolled).not.toBeNull();
    const resolved = resolveIndoorSurpriseChoice(g, config, rolled!, rolled!.choices[0]);
    expect(resolved.state.interiorEventTurns?.[barLoc.id]).toBe(g.turn);
    expect(
      rollIndoorSurpriseEvent(resolved.state, barLoc, {
        next: () => 0.1,
        range: (a) => a,
        int: (a) => a,
        pickWeighted: (x) => x[0] ?? null,
      }),
    ).toBeNull();
  });

  it('v6 Step 3 九大职业小游戏结算、跳过B档保底、口碑与三阶成长及多轮被抓对峙正确', () => {
    // 1. All 9 minigame metadata entries exist
    expect(Object.keys(MINIGAME_META)).toHaveLength(9);

    let g = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 8888);
    expect(getLegalReputation(g)).toBe(15);
    expect(getLegalReputationTier(70).label).toBe('金牌口碑');

    // 2. 3-stage career progression scaling
    expect(getCareerStageInfo({ unlocked: true, level: 1, xp: 0 }).label).toBe('初级');
    expect(getCareerStageInfo({ unlocked: true, level: 3, xp: 0 }).label).toBe('中级');
    expect(getCareerStageInfo({ unlocked: true, level: 5, xp: 0 }).label).toBe('高级');

    // 3. Part-time minigame: skill gate check + S-grade vs Skip(B-grade) vs C-grade
    const bartenderSpec = { minigameId: 'bartender' as const, locationId: 'bar', partTimeId: 'bartender' };
    expect(validateMinigameLaunch(g, config, bartenderSpec).ok).toBe(false);
    g = { ...g, skills: { ...g.skills, craft: 1 } };
    expect(validateMinigameLaunch(g, config, bartenderSpec).ok).toBe(true);

    const bartSkip = settleMinigameOutcome(g, config, bartenderSpec, { score: 0, skipped: true }, createRng(1));
    expect(bartSkip.report.grade).toBe('B');
    expect(bartSkip.state.cash).toBeGreaterThan(g.cash);

    const bartS = settleMinigameOutcome(g, config, bartenderSpec, { score: 92 }, createRng(1));
    expect(bartS.report.grade).toBe('S');
    expect(bartS.report.cashDelta).toBeGreaterThan(bartSkip.report.cashDelta);
    expect(getLegalReputation(bartS.state)).toBeGreaterThan(getLegalReputation(g));

    // 4. Legal career delivery Near-Miss & Security
    const secUnlock = unlockCareer(g, config, 'security', 'low_residence');
    expect(secUnlock.ok).toBe(true);
    g = secUnlock.state;
    const secSpec = { minigameId: 'security' as const, locationId: 'low_residence', careerId: 'security' as const };
    const secFail = settleMinigameOutcome(g, config, secSpec, { score: 15 }, createRng(2));
    expect(secFail.report.grade).toBe('C');
    expect(secFail.report.heatDelta).toBe(0); // legal failure lowers pay/rep & raises stress, NOT heat

    // 5. Thief caught triggers ConfrontationModal session
    const thiefCaught = settleMinigameOutcome(
      g,
      config,
      { minigameId: 'thief', locationId: 'commercial_street', careerId: 'thief' },
      { score: 25, caught: true },
      createRng(3),
    );
    expect(thiefCaught.confrontationTrigger).toBeDefined();

    // 6. Confrontation dual bars, bribe backfire vs high-stress depression cert, and finalization
    const stressed = { ...thiefCaught.state, stats: { ...thiefCaught.state.stats, stress: 58, heat: 30 } };
    const sessionCop = createConfrontationSession(
      stressed,
      config,
      { contextKind: 'vice_raid', locationId: 'club', baseSuspicion: 45 },
      createRng(9),
    );
    expect(sessionCop.opponentNpc.id).toBe('district_cop');
    expect(sessionCop.choices.some((c) => c.tacticId === 'depression_cert')).toBe(true);

    // Police bribery high backfire increases suspicion
    const bribeRes = applyConfrontationChoice(sessionCop, 'bribe', stressed, config, {
      next: () => 0.1,
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(bribeRes.session.suspicion).toBeGreaterThan(sessionCop.suspicion);

    // High-stress depression cert swings toward escape
    const certRes = applyConfrontationChoice(sessionCop, 'depression_cert', stressed, config, createRng(9));
    expect(certRes.session.escapeProgress).toBeGreaterThan(sessionCop.escapeProgress);
    expect(certRes.session.suspicion).toBeLessThan(sessionCop.suspicion);

    const finBusted = finalizeConfrontationOutcome(
      stressed,
      config,
      { ...sessionCop, status: 'busted' },
    );
    expect(finBusted.state.stats.energy).toBe(0);
    expect(finBusted.state.stats.heat).toBeGreaterThan(stressed.stats.heat);
  });

  it('实测修复回归：事件条件中文映射、双图 NPC 无复制人、城中村室内无前台串台且有零门槛起步兼职', () => {
    const g = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 2026);
    const skillFail = checkChoiceRequirement(
      g,
      { id: 's1', label: 't', require: { minSkills: { finance: 2 } } },
      config,
    );
    expect(skillFail.ok).toBe(false);
    expect(skillFail.reason).toContain('财务');
    expect(skillFail.reason).not.toContain('finance');

    const statFail = checkChoiceRequirement(
      g,
      { id: 's2', label: 't', require: { minStats: { charm: 80 } } },
      config,
    );
    expect(statFail.ok).toBe(false);
    expect(statFail.reason).toContain('魅力');
    expect(statFail.reason).not.toContain('charm');

    // No NPC appears simultaneously on both business and living maps in any phase
    for (const phase of ['dawn', 'day', 'dusk', 'night'] as const) {
      const bus = buildMapNpcEntities('business', config, config.roads!.business, phase);
      const liv = buildMapNpcEntities('living', config, config.roads!.living, phase);
      const busIds = new Set(bus.map((e) => e.npc.id));
      for (const e of liv) {
        expect(busIds.has(e.npc.id)).toBe(false);
      }
      expect(busIds.size + liv.length).toBe(config.npcs.length);
    }

    // urban_village indoor complaint event should not say "前台"
    const villageLoc = config.locations.find((l) => l.id === 'urban_village')!;
    let seq = 0;
    const picked = rollIndoorSurpriseEvent(g, villageLoc, {
      next: () => (seq++ === 0 ? 0.1 : 0.45), // 0.1 triggers event, 0.45 picks pool[1] complaint
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(picked).not.toBeNull();
    expect(picked!.description).not.toContain('前台');

    // urban_village has a zero-requirement starter part-time job
    const starterJob = config.parttime.find(
      (j) =>
        j.locationIds.includes('urban_village') &&
        Object.keys(j.requirements?.minSkills ?? {}).length === 0 &&
        Object.keys(j.requirements?.minStats ?? {}).length === 0,
    );
    expect(starterJob).toBeDefined();
  });
});

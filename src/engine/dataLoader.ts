import type { GameConfigBundle } from '../types/game';
import { setActiveClockConfig, type ClockConfig } from './cityClock';

const DATA_FILES = [
  'origins',
  'talents',
  'skills',
  'routes',
  'trends',
  'npcs',
  'events',
  'endings',
  'locations',
  'parttime',
  'stress',
  'items',
  'careers',
  'roads_business',
  'roads_living',
  'interiors',
  'clock',
] as const;

async function fetchJson<T>(name: string): Promise<T> {
  const url = `./data/${name}.json`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`加载配置文件失败: ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export async function loadGameConfig(): Promise<GameConfigBundle> {
  const [
    origins,
    talents,
    skills,
    routes,
    trends,
    npcs,
    events,
    endings,
    locations,
    parttime,
    stress,
    items,
    careers,
    roadsBusiness,
    roadsLiving,
    interiors,
    clock,
  ] = await Promise.all(DATA_FILES.map((name) => fetchJson<unknown>(name)));

  return {
    origins: origins as GameConfigBundle['origins'],
    talents: talents as GameConfigBundle['talents'],
    skills: skills as GameConfigBundle['skills'],
    routes: routes as GameConfigBundle['routes'],
    trends: trends as GameConfigBundle['trends'],
    npcs: npcs as GameConfigBundle['npcs'],
    events: events as GameConfigBundle['events'],
    endings: endings as GameConfigBundle['endings'],
    locations: locations as GameConfigBundle['locations'],
    parttime: parttime as GameConfigBundle['parttime'],
    stress: stress as GameConfigBundle['stress'],
    items: items as GameConfigBundle['items'],
    careers: careers as GameConfigBundle['careers'],
    roads: {
      business: roadsBusiness as NonNullable<GameConfigBundle['roads']>['business'],
      living: roadsLiving as NonNullable<GameConfigBundle['roads']>['living'],
    },
    interiors: interiors as GameConfigBundle['interiors'],
    clock: clock as ClockConfig,
  };
  setActiveClockConfig(clock as ClockConfig);
}

export function validateConfigIntegrity(config: GameConfigBundle): string[] {
  const errors: string[] = [];

  const checkUniqueIds = (label: string, items: Array<{ id: string }>) => {
    const seen = new Set<string>();
    for (const item of items) {
      if (!item.id) {
        errors.push(`[${label}] 存在空 id`);
      } else if (seen.has(item.id)) {
        errors.push(`[${label}] 存在重复 id: ${item.id}`);
      } else {
        seen.add(item.id);
      }
    }
    return seen;
  };

  checkUniqueIds('origins', config.origins);
  checkUniqueIds('talents', config.talents);
  checkUniqueIds('skills', config.skills);
  const routeIds = checkUniqueIds('routes', config.routes);
  checkUniqueIds('trends', config.trends);
  const npcIds = checkUniqueIds('npcs', config.npcs);
  const eventIds = checkUniqueIds('events', config.events);
  const endingIds = checkUniqueIds('endings', config.endings);
  const locationIds = checkUniqueIds('locations', config.locations);
  checkUniqueIds('parttime', config.parttime);
  checkUniqueIds('items', config.items);
  const careerIds = checkUniqueIds('careers', config.careers);

  for (const pt of config.parttime) {
    for (const locId of pt.locationIds) {
      if (!locationIds.has(locId)) {
        errors.push(`[parttime:${pt.id}] locationId 不存在: ${locId}`);
      }
    }
  }

  for (const c of config.careers) {
    for (const locId of c.unlockLocations) {
      if (!locationIds.has(locId)) {
        errors.push(`[careers:${c.id}] unlockLocation 不存在: ${locId}`);
      }
    }
    for (const locId of c.workLocations) {
      if (!locationIds.has(locId)) {
        errors.push(`[careers:${c.id}] workLocation 不存在: ${locId}`);
      }
    }
    for (const ex of c.exclusiveWith ?? []) {
      if (!careerIds.has(ex)) {
        errors.push(`[careers:${c.id}] exclusiveWith 不存在: ${ex}`);
      }
    }
  }

  for (const origin of config.origins) {
    if (!locationIds.has(origin.startLocationId)) {
      errors.push(`[origins:${origin.id}] startLocationId 不存在: ${origin.startLocationId}`);
    }
  }

  for (const loc of config.locations) {
    for (const rId of loc.routeIds) {
      if (!routeIds.has(rId)) {
        errors.push(`[locations:${loc.id}] routeId 不存在: ${rId}`);
      }
    }
    for (const npcId of loc.npcIds) {
      if (!npcIds.has(npcId)) {
        errors.push(`[locations:${loc.id}] npcId 不存在: ${npcId}`);
      }
    }
  }

  for (const route of config.routes) {
    if (route.parentRouteId && !routeIds.has(route.parentRouteId)) {
      errors.push(`[routes:${route.id}] parentRouteId 不存在: ${route.parentRouteId}`);
    }
    for (const upId of route.upgradeToIds ?? []) {
      if (!routeIds.has(upId)) {
        errors.push(`[routes:${route.id}] upgradeToIds 不存在: ${upId}`);
      }
    }
  }

  for (const event of config.events) {
    if (event.npcId && !npcIds.has(event.npcId)) {
      errors.push(`[events:${event.id}] npcId 不存在: ${event.npcId}`);
    }
    if (!event.choices || event.choices.length < 1) {
      errors.push(`[events:${event.id}] 至少需要 1 个选项`);
    }
    for (const choice of event.choices ?? []) {
      if (!choice.outcome && !choice.probability) {
        errors.push(`[events:${event.id}.${choice.id}] 缺少 outcome 或 probability`);
      }
      const outcomes = choice.probability
        ? [choice.probability.success, choice.probability.failure]
        : choice.outcome
          ? [choice.outcome]
          : [];
      for (const out of outcomes) {
        if (out.triggerChainEvent && !eventIds.has(out.triggerChainEvent.eventId)) {
          errors.push(
            `[events:${event.id}.${choice.id}] 连锁事件不存在: ${out.triggerChainEvent.eventId}`,
          );
        }
        if (out.triggerEndingId && !endingIds.has(out.triggerEndingId)) {
          errors.push(
            `[events:${event.id}.${choice.id}] 触发结局不存在: ${out.triggerEndingId}`,
          );
        }
      }
    }
  }

  return errors;
}

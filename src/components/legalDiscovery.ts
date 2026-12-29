import { canStartRoute } from '../engine/businessEngine';
import { formatMoney } from '../engine/formatters';
import { getEffectiveSkills } from '../engine/itemModifiers';
import { getLocationOpenStatus } from '../engine/worldClock';
import type { GameConfigBundle, GameState, LocationDef, RouteDef, SkillKey } from '../types/game';

// The engine alone decides eligibility. Explain simultaneous shortfalls on the card.
export function routeTerms(state: GameState, config: GameConfigBundle, route: RouteDef,
  check = canStartRoute(state, route, config),
) {
  const gaps: string[] = [];
  if (!check.ok) {
    if (state.cash < route.entryCost) gaps.push('资金还差 ' + formatMoney(route.entryCost - state.cash));
    const skills = getEffectiveSkills(state, config);
    for (const [key, required] of Object.entries(route.skillRequirements)) {
      const level = skills[key as SkillKey] ?? 0;
      if (level < required) {
        const name = config.skills.find(s => s.id === key)?.name ?? key;
        gaps.push(`${name} Lv.${level} → Lv.${required}`);
      }
    }
    if (route.minReputation !== undefined && state.stats.reputation < route.minReputation)
      gaps.push(`声望 ${state.stats.reputation} / ${route.minReputation}`);
    if (route.maxHeat !== undefined && state.stats.heat > route.maxHeat)
      gaps.push(`热度 ${state.stats.heat}，需 ≤ ${route.maxHeat}`);
  }
  return {
    ready: state.phase === 'business' && check.ok,
    reason: gaps.join(' · ') || check.reason,
    cost: '每季基础成本 ' + formatMoney(route.quarterlyCostBase),
  };
}

export function starterNotice(state: GameState, config: GameConfigBundle, location: LocationDef) {
  if (state.phase !== 'business' || location.mapId !== 'business' ||
      !getLocationOpenStatus(location, state.clockMinutes).open) return;
  const owned = new Set(state.businesses.map(b => b.routeId));
  const candidates = config.routes.filter(r => r.category === 'legal' && r.tier === 1 &&
    location.routeIds.includes(r.id) && !owned.has(r.id)).sort((a, b) => a.entryCost - b.entryCost);
  const route = candidates.find(r => canStartRoute(state, r, config).ok) ?? candidates[0];
  if (!route) return;
  const terms = routeTerms(state, config, route);
  let alternative: string | undefined;
  if ((route.id === 'stall_snack' || !terms.ready) && !location.routeIds.includes('part_time_job') &&
      !owned.has('part_time_job')) {
    const job = config.routes.find(r => r.id === 'part_time_job' && r.category === 'legal');
    const office = job && config.locations.find(l => l.mapId === location.mapId && l.routeIds.includes(job.id));
    if (job && office && getLocationOpenStatus(office, state.clockMinutes).open && canStartRoute(state, job, config).ok) {
      alternative = `想先打工？收起总台，在小地图点「${office.name}」，到达后打开总台查看「${job.name}」（启动 ${formatMoney(job.entryCost)}，按季结算）。`;
    }
  }
  return { route, ...terms, alternative };
}

import type {
  GameConfigBundle,
  GameState,
  PlayerStats,
  SkillKey,
  StatKey,
} from '../types/game';
import { clamp } from './formatters';

export interface InventoryPassiveModifiers {
  statsBonus: Record<StatKey, number>;
  skillBonus: Partial<Record<SkillKey, number>>;
  incomeMultiplier: number;
  heatGainMultiplier: number;
  giftValue: number;
  bestGiftItemId: string | null;
  hasGymCard: boolean;
  hasClubMembership: boolean;
  hasBusinessLicense: boolean;
  hasMoneyDetector: boolean;
  hasStabVest: boolean;
  hasFakeId: boolean;
  hasSignalJammer: boolean;
}

const PASSIVE_CATEGORIES = new Set([
  'core',
  'career_gear',
  'equipment',
  'tool',
  'document',
]);

/**
 * Pure computation of passive bonuses granted by items held in the player's inventory.
 * Non-consumable gear/tools/documents grant statsDelta, skillBonus, incomeMultiplier, and heat dampening;
 * held gifts contribute giftValue toward social/networking checks.
 */
export function getInventoryPassiveModifiers(
  state: GameState,
  config?: GameConfigBundle,
): InventoryPassiveModifiers {
  const mods: InventoryPassiveModifiers = {
    statsBonus: {
      stamina: 0,
      intelligence: 0,
      charm: 0,
      luck: 0,
      physique: 0,
    },
    skillBonus: {},
    incomeMultiplier: 1,
    heatGainMultiplier: 1,
    giftValue: 0,
    bestGiftItemId: null,
    hasGymCard: false,
    hasClubMembership: false,
    hasBusinessLicense: false,
    hasMoneyDetector: false,
    hasStabVest: false,
    hasFakeId: false,
    hasSignalJammer: false,
  };

  const slots = state.inventoryState?.items ?? [];
  if (!config || slots.length === 0) return mods;

  const itemMap = new Map(config.items.map((item) => [item.id, item]));
  const seenPassive = new Set<string>();
  const seenGifts = new Set<string>();
  let bestGiftScore = 0;
  let incomeBonusSum = 0;
  let heatReductionSum = 0;

  for (const slot of slots) {
    if (slot.quantity <= 0) continue;
    const def = itemMap.get(slot.itemId);
    if (!def) continue;

    if (def.id === 'gym_card') mods.hasGymCard = true;
    if (def.id === 'club_membership') mods.hasClubMembership = true;
    if (def.id === 'business_license') mods.hasBusinessLicense = true;
    if (def.id === 'money_detector') mods.hasMoneyDetector = true;
    if (def.id === 'stab_vest') mods.hasStabVest = true;
    if (def.id === 'fake_id') mods.hasFakeId = true;
    if (def.id === 'signal_jammer') mods.hasSignalJammer = true;

    const eff = def.effects;
    if (!eff) continue;

    if (PASSIVE_CATEGORIES.has(def.category) && !seenPassive.has(def.id)) {
      seenPassive.add(def.id);

      if (eff.statsDelta) {
        for (const [k, val] of Object.entries(eff.statsDelta)) {
          if (typeof val === 'number') {
            mods.statsBonus[k as StatKey] += val;
          }
        }
      }

      if (eff.skillBonus) {
        for (const [k, val] of Object.entries(eff.skillBonus)) {
          if (typeof val === 'number') {
            const sk = k as SkillKey;
            mods.skillBonus[sk] = (mods.skillBonus[sk] ?? 0) + val;
          }
        }
      }

      if (typeof eff.incomeMultiplier === 'number' && eff.incomeMultiplier !== 1) {
        incomeBonusSum += eff.incomeMultiplier - 1;
      }

      if (typeof eff.heatDelta === 'number' && eff.heatDelta < 0) {
        heatReductionSum += Math.abs(eff.heatDelta);
      }
    }

    if (typeof eff.giftValue === 'number' && eff.giftValue > 0 && !seenGifts.has(def.id)) {
      seenGifts.add(def.id);
      mods.giftValue += eff.giftValue;
      if (eff.giftValue > bestGiftScore) {
        bestGiftScore = eff.giftValue;
        mods.bestGiftItemId = def.id;
      }
    }
  }

  mods.incomeMultiplier = Number(clamp(1 + incomeBonusSum, 0.8, 1.8).toFixed(3));
  mods.heatGainMultiplier = Number(
    clamp(1 - heatReductionSum * 0.045 - (mods.hasBusinessLicense ? 0.06 : 0), 0.65, 1).toFixed(3),
  );
  return mods;
}

export function getEffectiveStat(
  state: GameState,
  config: GameConfigBundle | undefined,
  stat: StatKey,
): number {
  const mods = getInventoryPassiveModifiers(state, config);
  const base = state.stats[stat] ?? 0;
  if (stat === 'stamina') {
    return clamp(base + mods.statsBonus.stamina, 0, state.stats.staminaMax);
  }
  return clamp(base + mods.statsBonus[stat], 0, 100);
}

export function getEffectiveStats(
  state: GameState,
  config?: GameConfigBundle,
): PlayerStats {
  const mods = getInventoryPassiveModifiers(state, config);
  return {
    ...state.stats,
    intelligence: clamp(state.stats.intelligence + mods.statsBonus.intelligence, 0, 100),
    charm: clamp(state.stats.charm + mods.statsBonus.charm, 0, 100),
    luck: clamp(state.stats.luck + mods.statsBonus.luck, 0, 100),
    physique: clamp(state.stats.physique + mods.statsBonus.physique, 0, 100),
  };
}

export function getEffectiveSkillLevel(
  state: GameState,
  config: GameConfigBundle | undefined,
  skill: SkillKey,
): number {
  const mods = getInventoryPassiveModifiers(state, config);
  return clamp((state.skills[skill] ?? 0) + (mods.skillBonus[skill] ?? 0), 0, 12);
}

export function getEffectiveSkills(
  state: GameState,
  config?: GameConfigBundle,
): Record<SkillKey, number> {
  const mods = getInventoryPassiveModifiers(state, config);
  const out = { ...state.skills };
  for (const [k, delta] of Object.entries(mods.skillBonus)) {
    const sk = k as SkillKey;
    out[sk] = clamp((out[sk] ?? 0) + (delta ?? 0), 0, 12);
  }
  return out;
}

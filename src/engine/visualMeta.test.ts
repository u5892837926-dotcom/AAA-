import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle } from '../types/game';
import { createNewGame } from './gameLoop';
import {
  evaluateUnlockedMilestones,
  getChoicePreviewBadges,
  getStressExpressionInfo,
  getWealthStage,
  isRainyQuarter,
  resolveEventPortrait,
} from './visualMeta';

function loadBundleFromDisk(): GameConfigBundle {
  const dir = path.resolve(process.cwd(), 'public/data');
  const read = <T,>(name: string): T =>
    JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8')) as T;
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
  };
}

describe('v5 visualMeta helpers', () => {
  const config = loadBundleFromDisk();

  it('resolves non-empty portrait metadata for all 76 events', () => {
    expect(config.events.length).toBeGreaterThanOrEqual(76);
    for (const ev of config.events) {
      const p = resolveEventPortrait(ev, config);
      expect(p.assetKey.startsWith('portraits/')).toBe(true);
      expect(p.label.length).toBeGreaterThan(0);
    }
  });

  it('tracks wealth dress stages and stress mood expressions cleanly', () => {
    const base = createNewGame(config, 'urban_village_youth', ['social_butterfly'], 12345);
    expect(getWealthStage(base).tier).toBe(0);

    const rich = { ...base, cash: 2_000_000 };
    expect(getWealthStage(rich).tier).toBe(3);
    expect(getWealthStage(rich).portraitOverride).toBe('portraits/protagonist/tycoon');

    const calmMood = getStressExpressionInfo(base, config);
    expect(calmMood.moodClass).toBe('mood-relaxed');

    const sadState = { ...base, stats: { ...base.stats, stress: 85 } };
    expect(getStressExpressionInfo(sadState, config).moodClass).toBe('mood-depressed');
  });

  it('extracts choice preview badges and milestone unlocks without crashing', () => {
    const firstEv = config.events[0];
    const badges = getChoicePreviewBadges(firstEv.choices[0]);
    expect(badges.length).toBeGreaterThan(0);

    const st = createNewGame(config, 'rich_second_gen', ['social_butterfly'], 999);
    const unlocked = evaluateUnlockedMilestones(st);
    expect(unlocked.some((m) => m.id === 'hundred_k')).toBe(true);
    expect(typeof isRainyQuarter(st.seed, st.turn)).toBe('boolean');
  });
});

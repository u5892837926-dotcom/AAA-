import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EndingDef, GameState, RouteCategory } from '../types/game';
import { checkMidgameEnding, resolveRetirementEnding } from './endingEngine';

const endings: EndingDef[] = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/endings.json'), 'utf8'),
) as EndingDef[];

const config = { endings } as unknown as Parameters<typeof resolveRetirementEnding>[1];

function makeState(opts: {
  netWorth?: number;
  reputation?: number;
  heat?: number;
  category?: RouteCategory;
  routeIds?: string[];
  flags?: string[];
  endingId?: string | null;
}): GameState {
  const {
    netWorth = 0,
    reputation = 0,
    heat = 0,
    category,
    routeIds = [],
    flags = [],
    endingId = null,
  } = opts;
  return {
    endingId,
    cash: netWorth,
    debt: 0,
    flags,
    businesses: [
      ...(category ? [{ category, valuation: 0 }] : []),
      ...routeIds.map((routeId) => ({
        routeId,
        category: category ?? 'legal',
        valuation: 0,
      })),
    ],
    stats: { reputation, heat },
  } as unknown as GameState;
}

describe('结局配置完整性', () => {
  it('结局 id 唯一', () => {
    const ids = endings.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每条结局都有可读文案与合法 tier', () => {
    const tiers = new Set(['legendary', 'good', 'neutral', 'bad', 'special']);
    for (const e of endings) {
      expect(e.title.length).toBeGreaterThan(0);
      expect(e.subtitle.length).toBeGreaterThan(0);
      expect(e.epilogue.length).toBeGreaterThan(0);
      expect(tiers.has(e.tier)).toBe(true);
      expect(['retirement', 'midgame']).toContain(e.triggerType);
      expect(typeof e.condition.priority).toBe('number');
    }
  });

  it('存在兜底结局（优先级最低且无条件）', () => {
    const retirement = endings
      .filter((e) => e.triggerType === 'retirement')
      .sort((a, b) => b.condition.priority - a.condition.priority);
    const fallback = retirement[retirement.length - 1];
    expect(fallback.id).toBe('ending_ordinary_life');
    expect(Object.keys(fallback.condition).sort()).toEqual(['priority']);
  });

  it('兜底结局在任何状态下都不会落空', () => {
    const ending = resolveRetirementEnding(makeState({ netWorth: 0 }), config);
    expect(ending.id).toBe('ending_ordinary_life');
  });
});

describe('分类专属结局', () => {
  it('合法路线做大了 → 白手起家的商业帝国', () => {
    const s = makeState({ netWorth: 9_000_000, reputation: 40, heat: 10, category: 'legal' });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_legal_empire');
  });

  it('黑产做大了但热度未爆表 → 暗面之王', () => {
    const s = makeState({ netWorth: 12_000_000, heat: 85, category: 'illegal' });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_underworld_king');
  });

  it('灰产做大了且热度压住 → 灰里淘金', () => {
    const s = makeState({ netWorth: 5_000_000, reputation: 20, heat: 40, category: 'gray' });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_gray_tycoon');
  });

  it('黑产没做大也没爆雷 → 见好就收', () => {
    const s = makeState({ netWorth: 1_500_000, heat: 70, category: 'illegal' });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_illegal_exit');
  });

  it('灰产普通收场 → 灰色地带的十年', () => {
    const s = makeState({ netWorth: 1_200_000, heat: 60, category: 'gray' });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_gray_street');
  });

  it('合法小本生意 → 一间小店', () => {
    const s = makeState({ netWorth: 300_000, category: 'legal' });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_small_shop');
  });

  it('分类条件不会串味：类别对得上但门槛没到，就落到兜底', () => {
    const s = makeState({ netWorth: 200_000, category: 'gray' });
    const id = resolveRetirementEnding(s, config).id;
    expect(id).toBe('ending_ordinary_life');
    expect(id).not.toBe('ending_legal_empire');
    expect(id).not.toBe('ending_gray_tycoon');
  });

  it('分类条件不会串味：只有灰产产业，不触发合法分类结局', () => {
    const s = makeState({ netWorth: 300_000, category: 'gray' });
    expect(resolveRetirementEnding(s, config).id).not.toBe('ending_small_shop');
  });
});

describe('flag 驱动结局', () => {
  it('有伞 → 有人罩着，平安落地', () => {
    const s = makeState({ netWorth: 3_200_000, flags: ['has_umbrella'] });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_umbrella_haven');
  });

  it('继承人独立 + 合法产业 → 交到孩子手里', () => {
    const s = makeState({
      netWorth: 2_500_000,
      category: 'legal',
      flags: ['independent_heir'],
    });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_family_legacy');
  });

  it('父母治好 → 赶上了，没留遗憾', () => {
    const s = makeState({ netWorth: 600_000, flags: ['parents_recovered'] });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_parents_reunited');
  });

  it('众叛亲离且有钱 → 有钱但没人', () => {
    const s = makeState({ netWorth: 2_500_000, flags: ['family_estranged'] });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_rich_and_alone');
  });

  it('声望极高 → 街坊嘴里的好人', () => {
    const s = makeState({ netWorth: 2_500_000, reputation: 75 });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_respected_citizen');
  });
});

describe('路线 id 驱动结局（requiredRouteIds）', () => {
  it('在营在线赌场平台且达标 → 盘口庄家', () => {
    const s = makeState({
      netWorth: 3_500_000,
      heat: 50,
      routeIds: ['online_gambling_platform'],
    });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_gambling_kingpin');
  });

  it('同样资产但没有这条路线 → 不触发盘口庄家', () => {
    const s = makeState({ netWorth: 3_500_000, heat: 50, category: 'illegal' });
    const id = resolveRetirementEnding(s, config).id;
    expect(id).not.toBe('ending_gambling_kingpin');
  });

  it('在营 MCN 机构且达标 → 流量教父', () => {
    const s = makeState({
      netWorth: 5_000_000,
      reputation: 15,
      heat: 30,
      routeIds: ['mcn_agency'],
    });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_mcn_mogul');
  });

  it('在营连锁职教集团且达标 → 职教校长', () => {
    const s = makeState({
      netWorth: 3_200_000,
      reputation: 25,
      heat: 10,
      routeIds: ['vocational_edu_group'],
    });
    expect(resolveRetirementEnding(s, config).id).toBe('ending_vocational_edu_tycoon');
  });

  it('多路线任一命中即成立（.some 语义）', () => {
    const synthetic = {
      endings: [
        {
          id: 'ending_multi_route',
          title: '多路线',
          tier: 'good',
          triggerType: 'retirement',
          subtitle: 's',
          epilogue: 'e',
          condition: { requiredRouteIds: ['mcn_agency', 'vocational_edu_group'], priority: 50 },
        },
        {
          id: 'ending_fallback',
          title: '兜底',
          tier: 'neutral',
          triggerType: 'retirement',
          subtitle: 's',
          epilogue: 'e',
          condition: { priority: 1 },
        },
      ],
    } as unknown as Parameters<typeof resolveRetirementEnding>[1];

    const hitSecond = makeState({ routeIds: ['vocational_edu_group'] });
    expect(resolveRetirementEnding(hitSecond, synthetic).id).toBe('ending_multi_route');

    const hitFirst = makeState({ routeIds: ['mcn_agency'] });
    expect(resolveRetirementEnding(hitFirst, synthetic).id).toBe('ending_multi_route');

    const miss = makeState({ routeIds: ['stall_snack'] });
    expect(resolveRetirementEnding(miss, synthetic).id).toBe('ending_fallback');
  });
});

describe('中局结局', () => {
  it('热度爆表触发入狱', () => {
    const s = makeState({ netWorth: 1_000_000, heat: 100 });
    expect(checkMidgameEnding(s, config)?.id).toBe('ending_arrested');
  });

  it('资不抵债触发破产', () => {
    const s = makeState({ netWorth: 0 });
    expect(checkMidgameEnding(s, config)).toBeNull();
    const broke = { ...s, cash: -150_000 } as GameState;
    expect(checkMidgameEnding(broke, config)?.id).toBe('ending_bankrupt');
  });

  it('已有 endingId 时直接沿用，不重算', () => {
    const s = makeState({ netWorth: 20_000_000, reputation: 60, heat: 0, endingId: 'ending_tycoon' });
    expect(checkMidgameEnding(s, config)?.id).toBe('ending_tycoon');
  });
});

describe('陈姐与老周六个小结局', () => {
  const cases = [
    ['chen_ending_keys', 'ending_chen_keys', '钥匙串', '东桥街的灯，后来是你一间间点亮的。'],
    ['chen_ending_lamp', 'ending_chen_lamp', '留灯', '楼道里那盏灯没熄，街口的人也就没散。'],
    ['chen_ending_phone_changed', 'ending_chen_phone_changed', '换号码', '介绍费早花完了，手机里那个名字再也没打通过。'],
    ['zhou_ending_guardian', 'ending_zhou_guardian', '守街人', '老周把街交出去那天没多说话，只是巷口的灯亮到了后半夜。'],
    ['zhou_ending_favor_debt', 'ending_zhou_favor_debt', '人情账', '钱账能一笔笔清，欠老周的那一次，到退休也没还完。'],
    ['zhou_ending_siren', 'ending_zhou_siren', '警灯', '巷口装上摄像头以后，红蓝警灯再没从你窗前移开过。'],
  ] as const;

  it('六个标记分别命中对应退休小结局，且带落点句', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.includes('\n\n'), flag).toBe(true);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
    }
  });

  it('六个小结局均不会在中途提前结束游戏', () => {
    for (const [flag] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
  });

  it('高资产主线与帝国结局优先级仍高于六个角色小结局', () => {
    const allFlags = cases.map(([flag]) => flag);
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 16_000_000, reputation: 50, heat: 10, flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_tycoon');
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 9_000_000, reputation: 40, heat: 10, category: 'legal', flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_legal_empire');
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 3_500_000, reputation: 15, heat: 20, flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_financial_freedom');
  });
});

describe('大宇三个小结局', () => {
  const cases = [
    ['dayu_ending_light', 'ending_dayu_light', '山茶的灯', '招牌上多出的三个字，是你和大宇一起守出来的。'],
    ['dayu_ending_cup', 'ending_dayu_cup', '留一杯', '山茶的吧台永远给你留着那一杯。'],
    ['dayu_ending_ticket', 'ending_dayu_ticket', '风口的车票', '也有人在原地把那杯咖啡重新冲热。'],
  ] as const;

  it('三个标记分别命中对应退休小结局，且带落点句', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.includes('\n\n'), flag).toBe(true);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
    }
  });

  it('三个小结局均不会在中途提前结束游戏', () => {
    for (const [flag] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
  });

  it('高资产主线与帝国结局优先级仍高于大宇三个小结局', () => {
    const allFlags = cases.map(([flag]) => flag);
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 16_000_000, reputation: 50, heat: 10, flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_tycoon');
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 9_000_000, reputation: 40, heat: 10, category: 'legal', flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_legal_empire');
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 3_500_000, reputation: 15, heat: 20, flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_financial_freedom');
  });

  it('没有大宇结局标记时不会命中大宇小结局', () => {
    const s = makeState({ netWorth: 200_000, flags: [] });
    expect(resolveRetirementEnding(s, config).id).not.toMatch(/^ending_dayu_/);
  });
});

describe('东桥街五店店主小结局（段 1：林穗）', () => {
  const cases = [
    ['lin_ending_bloom', 'ending_lin_bloom', '南风常开', '那扇玻璃窗后头的花一直开着。'],
    ['lin_ending_vase', 'ending_lin_vase', '窗台一枝', '窗台那只玻璃瓶就没空过。'],
    ['lin_ending_wither', 'ending_lin_wither', '残花装箱', '留不住的鲜花最后都折进了旧纸箱。'],
  ] as const;

  it('三个标记分别命中对应退休小结局，不提前结束且不抢主线', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
    const allFlags = cases.map(([f]) => f);
    expect(
      resolveRetirementEnding(
        makeState({ netWorth: 16_000_000, reputation: 50, heat: 10, flags: allFlags }),
        config,
      ).id,
    ).toBe('ending_tycoon');
  });
});

describe('东桥街五店店主小结局（段 2：何老师）', () => {
  const cases = [
    ['he_ending_lamp', 'ending_he_lamp', '静读角的灯', '永远留着一张能安静读书的桌子。'],
    ['he_ending_margin', 'ending_he_margin', '页边批注', '写在页边的提醒却一直管用。'],
    ['he_ending_shutters', 'ending_he_shutters', '打包旧书', '再厚的一摞旧书也只能扎进记忆里。'],
  ] as const;

  it('三个标记分别命中对应退休小结局，不提前结束且不抢主线', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
  });
});

describe('东桥街五店店主小结局（段 3：许哲）', () => {
  const cases = [
    ['xu_ending_oven', 'ending_xu_oven', '晨炉常暖', '这条街的清晨就永远有口热面包吃。'],
    ['xu_ending_starter', 'ending_xu_starter', '一罐老面', '有人接着喂，就不会断。'],
    ['xu_ending_flour', 'ending_xu_flour', '冷掉的烤盘', '再好的老面也等不到下一炉火。'],
  ] as const;

  it('三个标记分别命中对应退休小结局，不提前结束且不抢主线', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
  });
});

describe('东桥街五店店主小结局（段 4：阿凯）', () => {
  const cases = [
    ['kai_ending_neon', 'ending_kai_neon', '青禾长明', '晚归的人心里就踏实。'],
    ['kai_ending_ledger', 'ending_kai_ledger', '红蓝账本', '比什么口头承诺都牢靠。'],
    ['kai_ending_clearance', 'ending_kai_clearance', '清仓告示', '最后都会写在清仓告示上。'],
  ] as const;

  it('三个标记分别命中对应退休小结局，不提前结束且不抢主线', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
  });
});

describe('东桥街五店店主小结局（段 5：老海）', () => {
  const cases = [
    ['hai_ending_orchard', 'ending_hai_orchard', '鲜果满筐', '这筐鲜果一年四季都沉甸甸的。'],
    ['hai_ending_scale', 'ending_hai_scale', '准星杆秤', '走哪条街的秤都不会偏。'],
    ['hai_ending_dock', 'ending_hai_dock', '封条空箱', '最后都换成了冷库门口的白封条。'],
  ] as const;

  it('三个标记分别命中对应退休小结局，不提前结束且不抢主线', () => {
    for (const [flag, id, title, tail] of cases) {
      const s = makeState({ netWorth: 200_000, flags: [flag] });
      const resolved = resolveRetirementEnding(s, config);
      expect(resolved.id, flag).toBe(id);
      expect(resolved.title, flag).toBe(title);
      expect(resolved.epilogue.endsWith(tail), flag).toBe(true);
      expect(checkMidgameEnding(s, config), flag).toBeNull();
    }
  });
});

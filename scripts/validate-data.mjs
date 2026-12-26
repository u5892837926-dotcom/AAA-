import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../public/data');

const requiredFiles = [
  'origins.json',
  'talents.json',
  'skills.json',
  'routes.json',
  'trends.json',
  'npcs.json',
  'events.json',
  'endings.json',
  'locations.json',
  'parttime.json',
  'stress.json',
  'items.json',
  'careers.json',
  'roads_business.json',
  'roads_living.json',
  'interiors.json',
  'clock.json',
];

const bundle = {};
const errors = [];

for (const file of requiredFiles) {
  const fullPath = path.join(dataDir, file);
  if (!fs.existsSync(fullPath)) {
    errors.push(`缺少文件: ${fullPath}`);
    continue;
  }
  try {
    const key = file.replace('.json', '');
    bundle[key] = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    if (key !== 'stress' && key !== 'clock' && !key.startsWith('roads_') && !Array.isArray(bundle[key])) {
      errors.push(`[${file}] 顶层必须是 JSON 数组`);
    }
  } catch (err) {
    errors.push(`[${file}] JSON 解析失败: ${err.message}`);
  }
}

if (errors.length === 0 && bundle.clock) {
  const c = bundle.clock;
  if (c.wander?.realMinutesToGameMinutes !== 8) errors.push('[clock.json] 街道闲逛流速必须为 1 现实分钟 = 8 游戏分钟');
  if (!Array.isArray(c.shops) || c.shops.length !== 6) errors.push('[clock.json] 需要 6 家店铺的营业时间');
  if (!Array.isArray(c.pedestrians?.hourlyDensity) || c.pedestrians.hourlyDensity.length !== 24) errors.push('[clock.json] 行人密度需要 24 小时数据');
  const frames = c.sky?.keyframes ?? [];
  if (frames.length < 2 || frames[0].minute !== 0 || frames[frames.length - 1].minute !== 1440) {
    errors.push('[clock.json] 天色关键帧必须覆盖 00:00 到 24:00');
  }
}

if (errors.length === 0) {
  const collectIds = (name) => {
    const set = new Set();
    for (const item of bundle[name]) {
      if (!item.id) errors.push(`[${name}] 存在缺少 id 的条目`);
      else if (set.has(item.id)) errors.push(`[${name}] 重复 id: ${item.id}`);
      else set.add(item.id);
    }
    return set;
  };

  collectIds('origins');
  collectIds('talents');
  const skillIds = collectIds('skills');
  const routeIds = collectIds('routes');
  collectIds('trends');
  const npcIds = collectIds('npcs');
  const eventIds = collectIds('events');
  const endingIds = collectIds('endings');
  const locationIds = collectIds('locations');
  collectIds('parttime');
  collectIds('items');
  const careerIds = collectIds('careers');

  for (const pt of bundle.parttime) {
    for (const locId of pt.locationIds ?? []) {
      if (!locationIds.has(locId)) {
        errors.push(`[parttime:${pt.id}] 无效 locationId: ${locId}`);
      }
    }
  }

  for (const c of bundle.careers) {
    for (const locId of c.unlockLocations ?? []) {
      if (!locationIds.has(locId)) {
        errors.push(`[careers:${c.id}] 无效 unlockLocation: ${locId}`);
      }
    }
    for (const locId of c.workLocations ?? []) {
      if (!locationIds.has(locId)) {
        errors.push(`[careers:${c.id}] 无效 workLocation: ${locId}`);
      }
    }
    for (const ex of c.exclusiveWith ?? []) {
      if (!careerIds.has(ex)) {
        errors.push(`[careers:${c.id}] 无效 exclusiveWith: ${ex}`);
      }
    }
  }

  for (const orig of bundle.origins) {
    if (!locationIds.has(orig.startLocationId)) {
      errors.push(`[origins:${orig.id}] 无效 startLocationId: ${orig.startLocationId}`);
    }
  }

  for (const loc of bundle.locations) {
    for (const rId of loc.routeIds ?? []) {
      if (!routeIds.has(rId)) {
        errors.push(`[locations:${loc.id}] 无效 routeId: ${rId}`);
      }
    }
    for (const nId of loc.npcIds ?? []) {
      if (!npcIds.has(nId)) {
        errors.push(`[locations:${loc.id}] 无效 npcId: ${nId}`);
      }
    }
  }

  for (const r of bundle.routes) {
    if (r.parentRouteId && !routeIds.has(r.parentRouteId)) {
      errors.push(`[routes:${r.id}] 无效 parentRouteId: ${r.parentRouteId}`);
    }
    for (const up of r.upgradeToIds ?? []) {
      if (!routeIds.has(up)) {
        errors.push(`[routes:${r.id}] 无效 upgradeToIds: ${up}`);
      }
    }
    for (const sk of Object.keys(r.skillRequirements ?? {})) {
      if (!skillIds.has(sk)) {
        errors.push(`[routes:${r.id}] 未知技能要求: ${sk}`);
      }
    }
  }

  for (const ending of bundle.endings) {
    for (const rId of ending.condition?.requiredRouteIds ?? []) {
      if (!routeIds.has(rId)) {
        errors.push(`[endings:${ending.id}] 无效 requiredRouteIds: ${rId}`);
      }
    }
  }

  for (const ev of bundle.events) {
    if (ev.npcId && !npcIds.has(ev.npcId)) {
      errors.push(`[events:${ev.id}] 无效 npcId: ${ev.npcId}`);
    }
    if (!Array.isArray(ev.choices) || ev.choices.length === 0) {
      errors.push(`[events:${ev.id}] 至少需要 1 个选项`);
      continue;
    }
    for (const ch of ev.choices) {
      if (!ch.outcome && !ch.probability) {
        errors.push(`[events:${ev.id}.${ch.id}] 缺少 outcome 或 probability`);
      }
      const outs = ch.probability
        ? [ch.probability.success, ch.probability.failure]
        : ch.outcome
          ? [ch.outcome]
          : [];
      for (const out of outs) {
        if (!out?.summary) {
          errors.push(`[events:${ev.id}.${ch.id}] 缺少结果 summary 文案`);
        }
        if (out?.triggerChainEvent && !eventIds.has(out.triggerChainEvent.eventId)) {
          errors.push(`[events:${ev.id}.${ch.id}] 无效连锁事件 ID: ${out.triggerChainEvent.eventId}`);
        }
        if (out?.triggerEndingId && !endingIds.has(out.triggerEndingId)) {
          errors.push(`[events:${ev.id}.${ch.id}] 无效结局 ID: ${out.triggerEndingId}`);
        }
      }
    }
  }

  collectIds('interiors');
  for (const locId of locationIds) {
    if (!bundle.interiors.some((r) => r.id === locId)) {
      errors.push(`[interiors] 缺少地点室内配置: ${locId}`);
    }
  }
}

console.log('=== 《东桥街》JSON 配置校验报告 ===');
for (const file of requiredFiles) {
  const key = file.replace('.json', '');
  const count = Array.isArray(bundle[key]) ? bundle[key].length : bundle[key] ? 1 : 0;
  console.log(`- ${file}: ${count} 条`);
}

if (errors.length > 0) {
  console.error('\n发现以下配置错误：');
  for (const e of errors) console.error('  ✗', e);
  process.exit(1);
} else {
  console.log('\n✓ 全部配置校验通过（0 错误）');
}

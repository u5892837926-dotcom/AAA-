# 东桥街 · 混合时间系统验收

行动驱动为主、自然流逝为辅；季度回合、结算、经济、职业、音频与任务逻辑保持不变。城市时钟只负责昼夜、光照、店铺营业与行人作息。

所有可调数值集中放在 [`public/data/clock.json`](../../../public/data/clock.json)，引擎读取入口为 `src/engine/cityClock.ts`，构建前由 `npm run validate:data` 校验。

## 规则与配置对照

| 规则 | 配置项（`clock.json`） | 说明 |
|---|---|---|
| 街道闲逛：现实 1 分钟 = 游戏 8 分钟 | `wander.realMinutesToGameMinutes: 8` | `advanceWander(minute, dt)` 连续推进；到 1440 回绕，不改 `turn` / `phase` / 现金，不触发季度结算 |
| 工作 / 送外卖一班推进 2~4 小时 | `actions.byActionId`（如 `cafe_parttime: 180`、`florist_delivery_run: 240`、`delivery_ride: 240`） | 动作成功才推进，失败不推进；未列出的动作按 `actions.fallbackMinutesByKind` 兜底 |
| 休息 / 睡觉推进指定时长 | `cafe_rest: 40`、`liu_station_rest: 60`、`sleep: 480` | 菜单抽屉「回屋睡一觉 · 推进 8 小时（不跨季度）」，只动城市时钟 |
| 季度结算玩家主动确认后推进 | `quarterConfirm.resumeAtMinutes: 510` | 在结算面板点确认后才把时钟拨到新季度 07:00 清晨 |
| 暂停：背包 / 设置 / 长对话 / 重大剧情选择 | `pausedBy: ["bag","settings","longTalk","majorChoice"]` | `pauseReasonFor(...)` 纯函数；暂停期间 `tick` 不推进分钟、状态变更也不回写时钟 |
| 太阳高度角驱动天色 / 光影 / 灯光池 | `solar: { sunriseMinutes: 360, sunsetMinutes: 1110, maxElevationDeg: 78 }` | `skyAt(minutes)` 每帧按太阳高度角连续插值 `tint` / `ambient` / `night` / `interior` |
| 夕阳影子拉长、清晨反向 | 由 `skyAt` 的 `shadowDx / shadowDy / shadowReach / shadowAlpha` 输出 | 影子方向随太阳过中天翻转，低角度时拉长；屋檐投影同步连续变化 |
| 店铺灯逐盏亮起 / 清晨反向 | `lights: { shopStartDarkness, shopStaggerPerShop: 0.085, shopFadeWidth }` | `shopLightLevel(i, sky)` 按店铺序号错峰；打烊后该店灯光熄灭（`shopOpenFactor` 乘到 0） |
| 店铺营业开关（打烊变暗、柜台 NPC 下班） | `shops`：六店各自的 `open` / `close` / `fadeMinutes` | 打烊后不能进店（门前提示「已打烊（xx:xx 开门）」），室内光线变暗且柜台不绘制店员 |
| 行人密度随时间变化 | `pedestrians: { minActive, maxActive, hourlyDensity[24] }` | 清晨少（0.04~0.12）、正午多（0.92~1.0）、深夜稀（0.1 以下） |

营业时间表：

| 店铺 | 营业时间 |
|---|---|
| 南风花房 | 07:30–20:30 |
| 东桥书局 | 09:00–21:00 |
| 山茶咖啡 | 08:00–22:00 |
| 日和面包 | 06:30–20:00 |
| 青禾商店 | 07:00–22:30 |
| 东桥果行 | 07:00–19:30 |

## 验收截图（同一机位，`?perf` 固定镜头，仅时钟不同）

- [清晨 06:15](dawn.png)：太阳高度角 4.9°，偏冷天色、长影、灯光尚未点亮、六店均未开门（`walkersActive: 4`）
- [正午 12:00](noon.png)：太阳高度角 77.8°，无环境压暗、无灯光、六店全开（`walkersActive: 8`）
- [夕阳 18:20](sunset.png)：太阳高度角 3.3°，金色时段（`golden: 1`），长影反向，六店灯全亮
- [夜晚 21:30](night.png)：太阳高度角 −57°，环境压暗，仅山茶咖啡（至 22:00）与青禾商店（至 22:30）亮灯，日和面包等已打烊变暗（`walkersActive: 4`）

数值快照与测试记录保存在 [record.json](record.json)。

## 时间推进测试记录

构建后运行 `python scripts/check-time-system.py`（Playwright + Chrome，50 ms 步长，独立浏览器上下文，不读写玩家真实存档）。最近一次运行结果：

| 用例 | 实测 |
|---|---|
| 街道闲逛流速 | 10:00 起现实 30 秒，时钟 10:00 → 10:04，游戏分钟 +4.0，折合 8.0 游戏分钟 / 现实分钟 |
| 背包暂停 | 打开背包（时钟暂停）现实 30 秒，游戏分钟 +0.0；关闭背包后恢复流逝 |
| 打工推进 | 山茶咖啡「吧台打零工」：10:00 → 13:00（+179.26 分钟，含操作期间的自然流逝，配置为 180 分钟），HUD 由 `10:00 · 正午` 变为 `13:00 · 正午` |
| 夜间营业开关 | 21:30：日和面包已打烊且灯光为 0，青禾商店仍在营业且灯光为 1 |

单元测试 `src/engine/cityClock.test.ts`（16 项）另外覆盖：流速与跨天不改回合、各类动作 2~4 小时推进与失败不推进、`executeStreetShopAction` 集成、睡觉推进、季度确认推进、暂停原因判定、太阳高度角、逐分钟连续性（相邻分钟天色/亮度无跳变）、四时段特征、影子方向与拉长、店铺灯逐盏亮起与清晨反向、营业时间开关、行人密度曲线、旧存档迁移（缺 `clockMinutes` 补 510，已有值保留）。

## 旧存档与回归

- 旧存档：`storage.migrateSaveState` 对缺少 `clockMinutes` 的存档补 510（08:30），其余字段保持不变；有 `clockMinutes` 的旧档原样读取。旧四段式存档的数值与结算结构未变。
- 回归：`npm test` 25 个测试文件 / 213 项全部通过（本轮开工基线 24 个文件 / 197 项，新增 16 项）；`npm run build` 通过；`npm run validate:data` 0 错误。
- 浏览器回归：`python scripts/check-sandbox.py`、`python scripts/check-whole-street.py`、`python scripts/check-side-view.py` 通过。`scripts/check-street-ui.py` 的 `吧台` 提示断言在更早的提交 `6ef595c` 把提示改为「与XX交谈」后即已失效（非本次改动引入），未修改该旧脚本。

# 3D 试玩竖切片（v0.3）

入口：`render3d.html`（dev 下 `http://localhost:5173/render3d.html`；构建产物在 `dist/render3d.html`）

## 操作

- `WASD` / 方向键：走动；镜头跟随
- `E`：靠近交互点打开面板；弹窗打开时 `E` 不再触发
- `Esc`：关闭弹窗
- 面板内按钮：进货、开始摆摊、调价（±¥1）、收摊结算、确认交租

## 第一晚流程

出租屋出门 → 批发部进货 → 巷口（免费/低客流）或夜市口（¥15/高客流）摆摊 →
调价 → 收摊结算 → 单独确认交租 ¥60 → 第一晚结束。

- 初始现金 ¥100，房租 ¥60；第一晚不做摊车升级。
- 货卖完或余额不足也允许结束；交租不足时展示缺口。
- 剩货在结算里单列，不算成已赚到的钱。

## 规则与接口（`src/trial/`）

- `types.ts`：Gpt 定的 `TrialState`（六字段 HUD 快照）与四种 `TrialAction`。
- `ledger.ts`：唯一账本实现。
  - `dispatch(action)`：`purchase` / `startSelling` / `setPrice` / `closeStall`
  - `advance(gameMinutes)`：推进时间与客流成交，返回本次顾客反馈
  - `getState()`：只读快照（改了不影响账本）
  - `getSettlement()`：收摊后的经营结算
  - `confirmRent()`：单独的交租确认
- 夜市口 ¥15 在 `startSelling` 成功时只扣一次；重复点击幂等。
- 数值集中在 `TRIAL_RULES` / `GOODS` / `STALLS`，Gpt 可直接校验和调整。
- 初始数值：饮料进价 ¥3 / 默认售价 ¥6 / 顾客心理上限 ¥9±1；
  小吃进价 ¥5 / 默认售价 ¥10 / 心理上限 ¥15±1。
- 客流期望（每游戏分钟）：巷口 0.55 人、夜市口 1.1 人；渲染层每秒喂 0.5 游戏分钟。

## 渲染与视觉

- 现金/时间/库存/目标/交互提示用 `public/assets/tex3d/ui/` 的 24×24 图标。
- 摆摊时显示摊位条：售价、库存、最近一位顾客的文字反馈（如“太贵了”“价格合适”）。
- 正式贴图走 `dropIn()` 固定槽位；Batch 2 的 NPC 序列帧、街景道具、出租屋内饰
  已接入（见 `docs/3d-assets-batch2.md`）。
- 灯杆已挪到门店间隙，招牌不再被遮挡。
- 前景一排低多边形树已换成 `props/plant_fg.png` 像素树篱立牌（4m×2m，沿街交错排开、绕 Y 轴对准相机）；贴图缺失时仍回退为低多边形树。

## 测试

- `npm test -- src/trial/ledger.test.ts`（10 条账本单测）
- `npx tsc -b`
- `npx vite build`（index.html 与 render3d.html 两个入口都会进 dist）

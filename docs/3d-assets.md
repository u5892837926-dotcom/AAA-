# 3D 竖切片（v1）贴图槽位表

渲染层：`render3d.html` → `src/render3d/main.ts` / `textures.ts`

## 总口径

- 1 世界单位 = 1 米，**1 米 = 32 像素**（`PX_PER_M = 32`）。
- 全部 PNG，sRGB；要透出的地方用透明底。
- 采样由 `src/render3d/textures.ts` 的 `dropIn()` 统一设置，美术只交图：
  `magFilter = NearestFilter`、`minFilter = NearestMipmapLinearFilter`、开 mipmap、`anisotropy = 4`、`SRGBColorSpace`。
- 贴图根目录：`public/assets/tex3d/…`，运行时 URL 是 `/assets/tex3d/…`。
- **放进去就生效**：`dropIn()` 按下面的路径去 fetch，文件存在就顶掉程序生成的占位贴图，404 就继续用占位。
  不需要改代码，也不需要重启逻辑；Vite dev 下刷新页面即可。
- 发光部件请额外交一张同尺寸 `_emissive.png`：**黑底 + 只留发光区**（窗户、招牌灯、灯箱），我挂到
  `material.emissiveMap` 上，不再叠假光片。

## 场景贴图（可平铺）

| 槽位 | 路径 | 尺寸 | 对应世界尺寸 | 备注 |
| --- | --- | --- | --- | --- |
| 柏油路 | `/assets/tex3d/ground/asphalt.png` | 64×64 | 2m×2m | 无缝 | 
| 人行道 | `/assets/tex3d/ground/sidewalk.png` | 64×64 | 2m×2m | 无缝，含砖缝 |
| 出租屋木地板 | `/assets/tex3d/ground/wood_floor.png` | 64×64 | 2m×2m | 无缝 |
| 外墙灰泥 | `/assets/tex3d/walls/plaster.png` | 64×64 | 2m×2m | 用在楼体侧面 + 出租屋内墙 |
| 屋顶 | `/assets/tex3d/walls/roof.png` | 64×64 | 2m×2m | 无缝 |
| 墙顶切断面 | `/assets/tex3d/walls/wall_cut.png` | 64×64 | 横向 2m 一铺，纵向压满 0.2m 墙厚 | U 方向重复、V 方向钳住，所以**纵向 64px = 墙厚断面**（砖/混凝土切口） |

## 楼体整面立面（不平铺）

每栋一张整面图，尺寸 = 米宽×32 × 米高×32。首层门面、卷帘、亮窗都画在同一张里。
不放正面重复贴图；窗户位置由整张图决定。

| 槽位 | 路径 | 立面尺寸(px) | 米宽×高 | 底商 |
| --- | --- | --- | --- | --- |
| 1 | `walls/facade_b1.png` | 224×320 | 7×10 | 无 |
| 2 | `walls/facade_pifa.png` | 128×224 | 4×7 | 批发部（进货点） |
| 3 | `walls/facade_bianli.png` | 192×352 | 6×11 | 深夜便利店 |
| 4 | `walls/facade_chaofen.png` | 224×256 | 7×8 | 阿强炒粉 |
| 5 | `walls/facade_yanjiu.png` | 224×384 | 7×12 | 烟酒百货 |
| 6 | `walls/facade_wujin.png` | 320×288 | 10×9 | 老张五金 |

- 同尺寸发光图：`walls/facade_<key>_emissive.png`。它一到位，我就撤掉代码里叠的亮窗光片。
- 顺序优先级：`pifa` / `bianli` / `chaofen` → 其余三栋；没交的继续用占位立面（不返工）。

## 招牌（整张，含字）

招牌是独立平面，尺寸 = 米宽×32 × 米高×32。**字已经画在图里**，换店名只需换图。

| 槽位 | 路径 | 尺寸(px) | 平面尺寸 |
| --- | --- | --- | --- |
| 批发部 | `signs/sign_pifa.png` | 141×20 | 4.4m×0.62m |
| 深夜便利店 | `signs/sign_bianli.png` | 141×20 | 4.4m×0.62m |
| 阿强炒粉 | `signs/sign_chaofen.png` | 141×20 | 4.4m×0.62m |
| 烟酒百货 | `signs/sign_yanjiu.png` | 141×20 | 4.4m×0.62m |
| 老张五金 | `signs/sign_wujin.png` | 141×20 | 4.4m×0.62m |
| 巷口摊 | `signs/stall_alley.png` | 48×13 | 1.5m×0.42m |
| 夜市摊 | `signs/stall_market.png` | 48×13 | 1.5m×0.42m |

## 摊位道具

| 槽位 | 路径 | 尺寸 | 备注 |
| --- | --- | --- | --- |
| 摊车木料 | `props/stall_wood.png` | 64×64 可平铺 | 贴在摊车车身；柜台 1.9m×0.82m×0.95m |
| 巷口雨棚 | `props/stall_awning_alley.png` | 64×64 可平铺 | 冷暗色（旧布、褪色），棚面约 2.25m×1.5m |
| 夜市雨棚 | `props/stall_awning_market.png` | 64×64 可平铺 | 暖亮色，可带招引色条 |

两处摊位已经挪到人行道外沿、并拉开冷暖：巷口 = 冷暗墙 + 单盏冷灯（低客流），
夜市口 = 暖光招牌 + 暖灯（¥15、高客流）。行走区域和碰撞未动。

## 人物

| 槽位 | 路径 | 尺寸 | 备注 |
| --- | --- | --- | --- |
| 主角走路 | `sprites/hero_walk.png` | 128×64 | 横排 4 帧，每帧 32×64，**朝右**、透明底；朝左我水平镜像 |

- 世界单位高度 1.8m，镜头下约 60–70px 高。
- 放了 strip 就自动逐帧播，没放继续用现在仓库里 `urban_village_youth.png` 压 32×64 的单张立绘。
- 背面/侧面以后再加，先用 4 帧正面左右。

## 还留着的槽位（等接口接上再挂）

HUD 现在还是纯文字面板，接独立账本时一起挂图标，先给尺寸方便你先画：

| 槽位 | 路径 | 尺寸 |
| --- | --- | --- |
| 现金 | `ui/cash.png` | 24×24，透明底 |
| 时间 | `ui/clock.png` | 24×24 |
| 饮料 | `ui/goods_drink.png` | 24×24 |
| 小吃 | `ui/goods_snack.png` | 24×24 |
| 交互提示 | `ui/prompt_e.png` | 24×24 |
| 顾客气泡框 | `ui/bubble.png` | 48×20，九宫格拉伸用，高对比细框 |

前景那排树已改为像素立牌：`props/plant_fg.png`（128×64 = 4m×2m，透明底，一丛树篱），
沿 x 每 3.8m 排一张、z 轻微交错，每帧绕 Y 轴对准相机（与人物立牌同一套）。贴图 404 时退回原来的低多边形树。

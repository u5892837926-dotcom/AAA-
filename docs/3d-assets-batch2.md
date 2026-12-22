# 3D 竖切片（v1）补充美术资产清单（Batch 2）

全部遵循 `docs/3d-assets.md` 总口径：**1m = 32px**、PNG sRGB、透明底（立牌/图标）、`NearestFilter` 放大、`NearestMipmapLinearFilter` 缩小、`anisotropy = 4`。
本批次共 **16 张**，全部放在 `public/assets/tex3d/`，与主清单零冲突，DeepSeek 可按需接入 `main.ts`。

## 1. NPC 像素序列帧（6 张，对齐 `sprites/hero_walk.png` 风格）

| 角色 | 路径 | 尺寸(px) | 帧数 | 建议挂接点 |
| --- | --- | --- | --- | --- |
| 打工人顾客 | `sprites/npc_commuter_walk.png` | 128×64 | 4 帧走路（朝右） | 替换 `main.ts` 里的 `commuter.png` 静态立牌 |
| 夜宵学生顾客 | `sprites/npc_student_walk.png` | 128×64 | 4 帧走路（朝右） | 替换 `student_amber.png` |
| 城中村阿姨顾客 | `sprites/npc_auntie_walk.png` | 128×64 | 4 帧走路（朝右） | 替换 `auntie.png` |
| 加班白领顾客 | `sprites/npc_office_lady_walk.png` | 128×64 | 4 帧走路（朝右） | 替换 `office_lady.png` |
| 批发部老板 | `sprites/npc_pifa_boss.png` | 64×64 | 2 帧呼吸/招手 | 站立于批发部进货点门口（`x ≈ -15`） |
| 收租房东 | `sprites/npc_landlord.png` | 64×64 | 2 帧晃钥匙待机 | 交租阶段/出租屋门口立牌 |

- 走路帧均按每帧 `32×64`、人物朝右排列；朝左行走时同主角一样对 `mesh.scale.x` 水平镜像即可。

## 2. 城中村街景与出租屋道具（8 张）

| 道具 | 路径 | 尺寸(px) | 类型 / 建议世界尺寸 | 用途 |
| --- | --- | --- | --- | --- |
| 停放电动车 | `props/ebike_parked.png` | 64×48 | 透明立牌 `2.0m×1.5m` | 人行道/店门口城中村氛围 |
| 饮料货箱 | `props/crate_drink.png` | 32×32 | 透明立牌 `1.0m×1.0m` | 批发部进货点 / 摊位旁补货堆头 |
| 小吃保温箱堆 | `props/crate_snack.png` | 32×32 | 透明立牌 `1.0m×1.0m` | 批发部 / 夜市摊旁 |
| 折叠桌+红塑料凳 | `props/stool_set.png` | 48×32 | 透明立牌 `1.5m×1.0m` | 炒粉店/夜市摊旁烟火感 |
| 双分类垃圾桶 | `props/trash_bin.png` | 32×48 | 透明立牌 `1.0m×1.5m` | 路灯旁街景细节 |
| 出租屋旧地毯 | `props/room_rug.png` | 64×48 | 平面贴图 `2.3m×1.35m` | 直接贴在 `main.ts` `rug` 网格上（注意材质 `color` 改 `0xffffff`） |
| 出租屋格纹棉被 | `props/bed_sheet.png` | 64×64 | 平面贴图 `1.4m×2.0m` | 贴在出租屋床被面上（材质 `color` 改 `0xffffff`） |
| 摊车拼板台面 | `props/stall_counter_top.png` | 64×32 | 平面贴图 `2.05m×1.08m` | 贴在摊位台面板上（材质 `color` 改 `0xffffff`） |

## 3. HUD 补充图标（2 张，24×24 透明底）

| 图标 | 路径 | 尺寸(px) | 用途 |
| --- | --- | --- | --- |
| 交租钥匙 | `ui/rent_key.png` | 24×24 | 目标栏「凑够 ¥60 房租」与交租确认弹窗 |
| 摆摊小推车 | `ui/stall_icon.png` | 24×24 | 选址/摆摊阶段 HUD 标识 |

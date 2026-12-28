# 东桥街住宅验收

从 266d239 经 feat/residential-home-neighbors 的 f0ef97b 继续，独立分支 feat/residential-acceptance。未合并 main。原分支复核 379 项，修正租房后 379 项，网购与摆放后 382 项，接娃与欠租修复后 384 项，各轮 validate:data 0 错误，npm run build 通过。

## 浏览器复现

安装 Python Playwright，设置 CHROMIUM 为 Chromium 可执行文件，先 npm ci 和 npm run build。两个脚本均使用全新浏览器上下文和本地 dist。未测试 Windows EXE。

- python scripts/walk-residential.py 使用普通 street.html 新游戏入口，选择城中村少年，跳过片头，按键步行，未注入现金或坐标。起始 ¥2500，2号楼签约扣 ¥900，第一天住处完成，3号楼进屋。walk-in.jpg 来自这条路线。
- 另在 266d239 隔离副本构建，把 BASE_DIST 设为该副本的 dist 路径，运行 python scripts/check-residential.py。它在浏览器内生成基线存档并用新构建读取。其余截图来自独立 perf 场景，用测试资金、定位与调时检查未租门禁、昼夜、街坊、租房、洗澡、做饭、三类家具逐级网购及摆放、退租锁门。
- 周姨在 16 点至 17 点半去巷口接女儿，其他出场时段在楼下择菜。欠租一期提醒，两期锁门。重复欠租结清和跨季家具配送由引擎测试覆盖。

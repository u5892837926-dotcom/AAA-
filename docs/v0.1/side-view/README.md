# 东桥街 · 侧视版验收

打开 `street.html` 进入标题画面。用 `street.html?classic` 可直接进入原俯视街，两种渲染共用同一自动档和面板。已有自动档时选「继续游戏」，确认重新开始会重建自动档。

- A / D 或左右键沿街走，E 进店、离店或交谈。店内左侧出口，中间柜台，右侧店员。
- 空格或 E 推进气泡，L 查看本次游玩最近 80 条对话。气泡使用现有地点和人物文本。
- 1 手机，2 任务，3 地图，4 背包，5 职业，6 季度与存档，7 记录。地图只开放已到访地点，单次扣 10 元并记入钱包，不额外消耗时间。
- 主菜单使用现有城市底图、动态行人车辆及合成环境音。背景音乐与环境声沿用主分支三路音频系统。`street.html?classic&menu` 可查看原俯视版菜单。浏览器退出后显示结束页，桌面端请求关闭窗口。

## 实机画面

Chrome，1440 × 900。日夜使用测试时段键，任务进度来自一次柜台行动。季度事件由脚本显式点选。

[主菜单](menu.png) · [日间与四角 HUD](day.png) · [夜间](night.png) · [进店](inside.png) · [对话](talk.png)

[任务](progress.png) · [联系人](contacts.png) · [季度结算](report.png) · [快速移动](travel.png)

## 复查

执行 `npm run validate:data`、`npm test`、`npm run build`。安装 Python Playwright 和 Chrome 后执行 `python scripts/check-side-view.py` 及 `python scripts/check-street-ui.py`。前者使用隔离浏览器和本地 dist，截图写入 node_modules/s-*.png。

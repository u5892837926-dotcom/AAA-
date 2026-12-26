@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   正在启动《东桥街》本地服务器...
echo   修改 public\data\*.json 后刷新浏览器即刻生效
echo ==========================================
start "" http://localhost:5173/
npm run dev -- --port 5173
pause

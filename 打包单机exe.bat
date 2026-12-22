@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   正在构建并打包《搞钱人生》Windows 单机版 (.exe)...
echo ==========================================
call npm run dist:win
echo.
echo 打包输出位于 release\ 目录：
echo - release\win-unpacked\搞钱人生.exe （绿色免安装目录版，存档保存在同级 saves\）
echo - release\搞钱人生 0.4.0.exe        （单文件便携版）
pause

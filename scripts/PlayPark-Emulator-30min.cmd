@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title PlayPark - Emulator connection - 30 min
set "NODE_OPTIONS="
set "NODE_PATH="
set "RUNTIME=%ProgramFiles%\nodejs\node.exe"
if defined ProgramW6432 if exist "%ProgramW6432%\nodejs\node.exe" set "RUNTIME=%ProgramW6432%\nodejs\node.exe"
if not exist "%~dp0scripts\admin-emulator.mjs" goto :extract
if not exist "%~dp0scripts\admin-device.mjs" goto :extract
if not exist "%RUNTIME%" goto :node
"%RUNTIME%" -e "process.exit(Number(process.versions.node.split('.')[0])>=22 ? 0 : 1)"
if errorlevel 1 goto :node
"%RUNTIME%" "%~dp0scripts\admin-emulator.mjs"
if errorlevel 1 goto :failed
exit /b 0

:extract
echo 압축 파일에서 직접 실행할 수 없습니다. ZIP의 압축을 모두 풀고 폴더 안에서 다시 실행해 주세요.
goto :failed

:node
echo 먼저 공식 사이트에서 Node.js 22 이상의 LTS Windows 설치 파일을 받아 기본 경로에 설치해 주세요.
echo https://nodejs.org/ko/download
echo 설치가 끝나면 이 파일을 다시 실행해 주세요.

:failed
echo 자세한 설치 순서는 같은 폴더의 README.txt에 있습니다.
pause
exit /b 1

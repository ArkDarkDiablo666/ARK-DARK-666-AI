@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 ark_upgrade_onefile_v29.py --serve
) else (
  python ark_upgrade_onefile_v29.py --serve
)
if errorlevel 1 (
  echo.
  echo ARK AI companion khong khoi dong duoc. Kiem tra Python va file v29.
  pause
)

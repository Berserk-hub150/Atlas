@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python start.py --world
) else (
  py -3 start.py --world
)
if errorlevel 1 (
  echo Per avviare Atlas serve Python 3.
  pause
)

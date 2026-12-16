@echo off
setlocal
cd /d "%~dp0"
where py.exe >nul 2>nul
if not errorlevel 1 (
  py -3 -B airpilot.py --demo
) else (
  python -B airpilot.py --demo
)
if errorlevel 1 pause

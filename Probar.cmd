@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0AirPilot-Demo.html" (
  start "" "%~dp0AirPilot-Demo.html"
  exit /b
)
echo Falta AirPilot-Demo.html. Extrae el ZIP completo y vuelve a intentarlo.
echo AirPilot-Demo.html is missing. Extract the whole ZIP and try again.
pause

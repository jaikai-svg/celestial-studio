@echo off
setlocal
cd /d "%~dp0"
title Celestial Studio
if not exist "Celestial_Studio.html" goto missing
if not exist "ai\server.py" goto missing
if not exist "Setup_Celestial_AI.bat" goto missing
:launch
if not exist ".venv\Scripts\python.exe" (
  echo AI environment is missing in this folder.
  goto repair
)
".venv\Scripts\python.exe" ai\server.py --check
if errorlevel 1 goto repair
".venv\Scripts\python.exe" ai\server.py
if errorlevel 1 (
  echo AI engine did not start. Read the message above.
  pause
  exit /b 1
)
exit /b 0
:repair
echo.
echo Current folder: "%CD%"
echo If this is an upgrade, keep the original .venv and ai\models folders.
echo R = install or repair local AI   M = manual editing only   Q = quit
choice /c RMQ /n /m "Select R, M or Q: "
if errorlevel 3 exit /b 0
if errorlevel 2 goto manual
if errorlevel 1 (
  call "%~dp0Setup_Celestial_AI.bat" --launch
  if errorlevel 1 exit /b 1
  goto launch
)
exit /b 1
:manual
start "" "%~dp0Celestial_Studio.html"
exit /b 0
:missing
echo The complete Celestial_Studio folder is required.
echo Launch this file inside the extracted folder, not from the ZIP or a copied BAT.
pause
exit /b 1

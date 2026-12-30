@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run Setup_Celestial_AI.bat first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" ai\server.py
if errorlevel 1 (
  echo AI engine stopped. Close any other AI engine window and try again.
  pause
)

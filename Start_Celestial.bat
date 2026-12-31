@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" if exist "ai\models\whisper-small\model.bin" if exist "ai\models\whisper-small\tokenizer.json" if exist "ai\models\whisper-small\config.json" (
  ".venv\Scripts\python.exe" ai\server.py
  if errorlevel 1 (
    echo Local AI engine stopped. Close other AI engine windows or open Celestial_Studio.html for manual mode.
    pause
  )
  exit /b
)
start "" "%~dp0Celestial_Studio.html"

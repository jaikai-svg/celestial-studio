@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" if exist "ai\models\whisper-small\model.bin" if exist "ai\models\whisper-small\tokenizer.json" if exist "ai\models\whisper-small\config.json" (
  call "%~dp0Start_Celestial_AI.bat"
  exit /b
)
start "" "%~dp0Celestial_Studio.html"

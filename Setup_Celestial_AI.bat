@echo off
cd /d "%~dp0"
echo Celestial Studio - optional local AI setup
echo This installs Python dependencies and downloads the Whisper small model.
echo Internet and approximately 2 GB free disk space are required.
echo Your songs and lyrics are not uploaded.
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv
  if errorlevel 1 (
    echo Install 64-bit Python 3.12 from python.org, then run this setup again.
    pause
    exit /b 1
  )
)
".venv\Scripts\python.exe" -m pip install -r ai\requirements.txt
if errorlevel 1 goto fail
set HF_HUB_DISABLE_XET=1
".venv\Scripts\python.exe" ai\align.py --setup
if errorlevel 1 goto fail
echo Setup complete. Run Start_Celestial_AI.bat.
pause
exit /b 0
:fail
echo AI setup failed; the regular Start_Celestial.bat still works.
pause
exit /b 1

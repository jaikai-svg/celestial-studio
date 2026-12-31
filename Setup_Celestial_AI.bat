@echo off
cd /d "%~dp0"
echo Celestial Studio - optional local AI setup
echo This installs Python dependencies and downloads the Whisper small model.
echo Internet and approximately 2 GB free disk space are required.
echo Your songs and lyrics are not uploaded.
if not exist ".venv\Scripts\python.exe" goto create
".venv\Scripts\python.exe" -c "import sys; assert sys.version_info[:2] == (3,12)" >nul 2>&1
if not errorlevel 1 goto install
:create
(
  py -3.12 -m venv .venv
  if errorlevel 1 (
    echo Install 64-bit Python 3.12 from python.org, then run this setup again.
    pause
    exit /b 1
  )
)

:install
".venv\Scripts\python.exe" -m pip install -r ai\requirements.txt
if errorlevel 1 goto fail
set HF_HUB_DISABLE_XET=1
".venv\Scripts\python.exe" -c "import sys; sys.path.insert(0, 'ai'); import align; sys.exit(0 if align.model_ready() else 1)"
if errorlevel 1 (
  ".venv\Scripts\python.exe" ai\align.py --setup
  if errorlevel 1 goto fail
)
".venv\Scripts\python.exe" ai\server.py --check
if errorlevel 1 goto fail
echo Setup complete. Run Start_Celestial.bat.
if /i "%~1"=="--launch" exit /b 0
pause
exit /b 0
:fail
echo AI setup failed; the regular Start_Celestial.bat still works.
pause
exit /b 1

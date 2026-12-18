@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set PYTHONUTF8=1
echo.
echo  Mega Catalog Studio - Update
echo  ----------------------------
echo  From an installed studio (3.8+): drag the new version's ZIP onto update.bat.
echo  First update from 3.7 or older: unzip the new version anywhere, then drag your OLD install folder onto the NEW update.bat.
echo  Your data folder, .venv and .env are kept. A full backup is made first. Models are not downloaded again.
echo.
if "%~1"=="" (echo [!] No ZIP file or folder given. & pause & exit /b 1)
set VPY=
if exist ".venv\Scripts\python.exe" set VPY=".venv\Scripts\python.exe"
if not defined VPY if exist "%~1\.venv\Scripts\python.exe" set VPY="%~1\.venv\Scripts\python.exe"
if not defined VPY (where py >nul 2>nul && set VPY=py -3)
if not defined VPY (echo [!] Python not found. Run install.bat first. & pause & exit /b 1)
%VPY% -m studio update "%~1" || (echo [!] Update failed. Nothing in your data folder was changed. & pause & exit /b 1)
echo.
echo  Done. Start the studio with run.bat; data migration runs automatically after a backup.
pause

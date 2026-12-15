@echo off
rem اجرای استودیو در حالت توسعه روی ویندوز (بارگذاری دوباره‌ی خودکار کد)
cd /d "%~dp0"
chcp 65001 >nul
if not exist ".venv\Scripts\python.exe" (echo Run install.bat first. & pause & exit /b 1)
set PYTHONUTF8=1
set CATALOG_STUDIO_MODE=dev
".venv\Scripts\python.exe" -m studio
pause

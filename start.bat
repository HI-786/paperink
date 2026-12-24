@echo off
cd /d "%~dp0"
if not exist .env.local (echo Run install.bat first. & pause & exit /b 1)
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3000"
call npm run dev
pause

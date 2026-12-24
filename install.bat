@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing. Install the LTS version from https://nodejs.org then run this again. & pause & exit /b 1)
call npm install || (echo Install failed. Copy the message above to Claude. & pause & exit /b 1)
call npm run setup
echo.
echo Installed. Now open start.bat
pause

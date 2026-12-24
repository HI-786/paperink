@echo off
rem Plays on a free practice blockchain that lives on this computer. No real or test coins needed.
cd /d "%~dp0"
if not exist .env.local (echo Run install.bat first. & pause & exit /b 1)
set /p WALLET=Paste your PUBLIC MetaMask address to receive practice coins, then press Enter: 
start "PaperInk practice chain" cmd /k npm run local -- %WALLET%
timeout /t 20 >nul
set NEXT_PUBLIC_CHAIN_ID=31337
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3000"
call npm run dev
pause

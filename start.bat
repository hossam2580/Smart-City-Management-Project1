@echo off
cd /d "%~dp0"
title CITY OS Server
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Download it from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
if "%ANTHROPIC_API_KEY%"=="" echo [note] ANTHROPIC_API_KEY is not set - local rule-based triage will be used.
if "%ADMIN_PIN%"=="" echo [note] ADMIN_PIN is not set - anyone on the network can change report status.
echo.
echo Opening the city in your browser... (visitors scan the QR code shown on screen)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000/dubai.html?expo=1"
node server.js
pause

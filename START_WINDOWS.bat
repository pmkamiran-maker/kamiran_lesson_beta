@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
echo [KAMIRAN v67] Starting Node.js server. Sign in at http://localhost:3000/login
node server.js
pause

@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [KAMIRAN v67] Running syntax, routes, photos and isolated account/role verification...
call npm run verify
if errorlevel 1 goto :fail
echo [KAMIRAN v67] All checks passed.
pause
exit /b 0
:fail
echo [KAMIRAN v67] Verification failed.
pause
exit /b 1

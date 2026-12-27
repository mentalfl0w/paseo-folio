@echo off
setlocal
where node >nul 2>&1 || (echo Install Node.js 22.16.0+ first. & pause & exit /b 1)
node "%~dp0install.mjs" install
set "rc=%errorlevel%"
pause
exit /b %rc%

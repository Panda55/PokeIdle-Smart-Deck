@echo off
cd /d "%~dp0"
if not exist node_modules\electron\dist\electron.exe (
 call npm.cmd install
 if errorlevel 1 goto end
 set "ELECTRON_SKIP_BINARY_DOWNLOAD="
 set "ELECTRON_OVERRIDE_DIST_PATH="
 node node_modules\electron\install.js
 if errorlevel 1 goto end
)
call npm.cmd start
:end
pause

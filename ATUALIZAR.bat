@echo off
cd /d "%~dp0"
if not exist node_modules\electron\dist\electron.exe (
 echo Copie os arquivos desta versao para a pasta funcional antes de compilar.
 pause
 exit /b 1
)
call npm.cmd test
if errorlevel 1 goto end
call npm.cmd run build
if errorlevel 1 goto end
explorer "%~dp0dist"
:end
pause

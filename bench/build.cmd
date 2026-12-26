@echo off
cd /d "%~dp0"
for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSROOT=%%i"
call "%VSROOT%\Common7\Tools\VsDevCmd.bat" -arch=x64 || exit /b 1
nuget install Microsoft.Web.WebView2 -Version 1.0.2903.40 -ExcludeVersion -OutputDirectory sdk -NonInteractive || exit /b 1
set "WV=sdk\Microsoft.Web.WebView2\build\native"
cl /nologo /EHsc /std:c++17 /O2 /MT /DUNICODE /D_UNICODE /I"%WV%\include" host.cpp "%WV%\x64\WebView2LoaderStatic.lib" user32.lib ole32.lib shlwapi.lib version.lib advapi32.lib shell32.lib /link /SUBSYSTEM:WINDOWS

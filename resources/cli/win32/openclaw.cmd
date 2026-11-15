@echo off
setlocal

if /i "%1"=="update" (
    echo openclaw is managed by MatchaClaw ^(bundled version^).
    echo.
    echo To update openclaw, update MatchaClaw:
    echo   Open MatchaClaw ^> Settings ^> Check for Updates
    echo   Or download the latest version from https://matchaclaw-x.com
    exit /b 0
)

rem Switch console to UTF-8 so Unicode box-drawing and CJK text render correctly
rem on non-English Windows (e.g. Chinese CP936). Save the previous codepage to restore later.
for /f "tokens=2 delims=:." %%a in ('chcp') do set /a "_CP=%%a" 2>nul
chcp 65001 >nul 2>&1

set OPENCLAW_EMBEDDED_IN=MatchaClaw
set ELECTRON_RUN_AS_NODE=1
set "OPENCLAW_ENTRY=%~dp0..\openclaw\openclaw.mjs"
set "STORAGE_CLI=%~dp0..\storage\openclaw-cli.cjs"

"%~dp0..\..\MatchaClaw.exe" "%STORAGE_CLI%" "%OPENCLAW_ENTRY%" %*
set _EXIT=%ERRORLEVEL%

if defined _CP chcp %_CP% >nul 2>&1

endlocal & exit /b %_EXIT%

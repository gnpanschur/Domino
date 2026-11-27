@echo off
title Domino Multiplayer Server
cd /d "%~dp0"

echo ====================================================
echo   Domino Multiplayer wird gestartet...
echo ====================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [FEHLER] Node.js wurde nicht gefunden!
    echo Bitte installiere Node.js von: https://nodejs.org/
    echo.
    pause
    exit /b 1
)

if not exist node_modules (
    echo [INFO] Installiere Node-Abhaengigkeiten...
    call npm install
    if %errorlevel% neq 0 (
        echo [FEHLER] npm install ist fehlgeschlagen!
        pause
        exit /b 1
    )
)

echo [INFO] Oeffne http://localhost:3000 im Browser...
start "" "http://localhost:3000"

echo [INFO] Starte Server (Druecke Strg+C zum Beenden)...
echo ----------------------------------------------------
node backend/server.js

echo.
pause

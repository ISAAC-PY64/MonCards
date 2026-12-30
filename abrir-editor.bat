@echo off
title Editor do MonCards
cd /d "%~dp0"
node scripts\editor\servidor.mjs --abrir
echo.
pause

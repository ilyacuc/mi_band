@echo off
cd /d "%~dp0"
node editor\server.mjs --open
if errorlevel 1 pause

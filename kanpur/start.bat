@echo off
start "" http://localhost:5190/
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"

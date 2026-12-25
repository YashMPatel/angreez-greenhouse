@echo off
title ANGREEZ GREENHOUSE - Stock & Sticker ERP
cd /d "%~dp0"
echo Starting ANGREEZ GREENHOUSE Stock, Workflow & A4 Sticker ERP...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5050"
python server.py
pause

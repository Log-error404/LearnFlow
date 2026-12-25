@echo off
setlocal
title LearnFlow - Personal AI Learning Workspace
cd /d "%~dp0backend"

if not exist ".venv\Scripts\python.exe" (
    echo [LearnFlow] Creating Python virtual environment...
    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r requirements.txt
)

echo [LearnFlow] Applying database migrations...
.venv\Scripts\alembic.exe upgrade head

echo [LearnFlow] Starting server at http://127.0.0.1:8000 ...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:8000"
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000

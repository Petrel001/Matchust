@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
if exist "runtime\python.exe" (
    "runtime\python.exe" -X utf8 src\backend\serve.py --open
    goto done
)
py -3.11 -V >nul 2>&1
if errorlevel 1 (
    python -V >nul 2>&1 || goto missing
    python src\start.py
) else (
    py -3.11 src\start.py
)
:done
if errorlevel 1 goto failed
popd
exit /b 0
:missing
echo Install Python 3.11 and Node.js 22.12 or newer, then try again.
:failed
popd
pause
exit /b 1

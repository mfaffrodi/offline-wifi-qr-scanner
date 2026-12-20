@echo off
setlocal
cd /d "%~dp0"

where python >nul 2>nul
if %ERRORLEVEL%==0 (
  start "" cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:8765/"
  echo Wi-Fi QR join is running offline at http://127.0.0.1:8765/
  echo Keep this window open while you scan. Close it to stop.
  python -m http.server 8765 --bind 127.0.0.1
  goto :eof
)

where py >nul 2>nul
if %ERRORLEVEL%==0 (
  start "" cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:8765/"
  echo Wi-Fi QR join is running offline at http://127.0.0.1:8765/
  echo Keep this window open while you scan. Close it to stop.
  py -3 -m http.server 8765 --bind 127.0.0.1
  goto :eof
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"

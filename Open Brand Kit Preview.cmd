@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title Brand Kit preview - leave this window open
set "KIT_PATH=/kit/TIG?preview=logos#across-gyms"
set "KIT_URL=http://127.0.0.1:5284%KIT_PATH%"

curl.exe --silent --fail --noproxy "*" --max-time 3 "%KIT_URL%" | findstr.exe /i /c:"Gym Brand Kits" >nul
if not errorlevel 1 (
  echo Brand Kit preview already running at %KIT_URL%
  if /i not "%~1"=="--no-open" start "" "%KIT_URL%"
  exit /b 0
)

echo Brand Kit preview at %KIT_URL%
echo You can minimize this window. Closing it stops the preview.
set "OPEN_PAGE=--open %KIT_PATH%"
if /i "%~1"=="--no-open" set "OPEN_PAGE="
node node_modules\vite\bin\vite.js --host 127.0.0.1 --port 5284 --strictPort %OPEN_PAGE%
if errorlevel 1 (
  echo The preview could not start. See the message above.
  pause
  exit /b 1
)

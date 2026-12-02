@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install the current LTS release from https://nodejs.org/
  echo Then close and reopen this folder, and run this file again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 (
  echo Please update Node.js to version 22 or newer from https://nodejs.org/
  pause
  exit /b 1
)
if not exist ".env" (
  if not exist ".env.example" (
    echo The configuration template is missing. Extract the complete ZIP again.
    pause
    exit /b 1
  )
  copy /y ".env.example" ".env" >nul
  if errorlevel 1 (
    echo Could not create .env. Move this folder to a writable location and try again.
    pause
    exit /b 1
  )
  echo First run: enter your LongCat API key in the .env file, then save and close it.
  echo Never upload .env or a real API key to GitHub.
  echo After saving, run Start MindGuard.cmd again. See README.md for instructions.
  notepad.exe ".env"
  exit /b 0
)
if not exist "server.mjs" (
  echo server.mjs is missing. Extract the complete ZIP again.
  pause
  exit /b 1
)
echo Starting MindGuard. Keep this window open while using the local server.
echo Default address: http://127.0.0.1:3000
echo If PORT is changed in .env, use the address printed by the server below.
echo Press Ctrl+C to stop. Read README.md for GitHub and phone installation.
node --env-file=.env server.mjs
if errorlevel 1 (
  echo MindGuard could not start. Check .env, Node.js and whether the port is in use.
  pause
  exit /b 1
)
endlocal

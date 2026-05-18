@echo off
setlocal
set NODE_EXE=C:\Users\1427857\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe
"%NODE_EXE%" "%~dp0server\local-server.mjs"
if errorlevel 1 (
  echo.
  echo Local service exited with an error.
  pause
)

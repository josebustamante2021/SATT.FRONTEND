@echo off
setlocal

set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not exist "%NODE_EXE%" (
  echo No se encontro Node.js en "%NODE_EXE%".
  exit /b 1
)

pushd "%~dp0"
"%NODE_EXE%" "node_modules\@angular\cli\bin\ng.js" serve --host 127.0.0.1 --port 4200 %*
set "NG_EXIT=%ERRORLEVEL%"
popd
exit /b %NG_EXIT%

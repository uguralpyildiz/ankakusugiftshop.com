@echo off
rem Magazayi bu bilgisayarda acar. Python varsa yerel sunucuyla, yoksa dogrudan dosyadan.
title Anka Kusu Gift Shop
cd /d "%~dp0"

py -3 --version >nul 2>nul
if not errorlevel 1 (
  py -3 tools\serve.py --ac
  goto :eof
)

python --version >nul 2>nul
if not errorlevel 1 (
  python tools\serve.py --ac
  goto :eof
)

start "" "%~dp0index.html"

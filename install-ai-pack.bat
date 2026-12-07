@echo off
:: One-time download of Stellura's offline AI pack (open-source model, about 2.5 GB). Needs internet this one time.
:: Run it again to carry on if it was cut off; it resumes where it stopped.
chcp 65001 >nul 2>&1
cd /d "%~dp0"
title Stellura - AI pack
echo.
echo  Stellura AI pack - one-time download (about 2.5 GB). Keep this window open until it says "ready".
echo  Stellura AI पैक - एक बार का डाउनलोड (लगभग 2.5 GB)। "ready" आने तक यह विंडो खुली रखें।
echo.
"runtime\python\python.exe" ai_pack.py install
echo.
pause

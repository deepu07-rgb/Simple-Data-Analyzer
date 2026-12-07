@echo off
:: Starts Stellura from the Start Menu / Desktop icon. Checks first that the program's libraries load, so a problem is
:: explained on screen instead of the icon doing nothing. (The window closes by itself when all is well.)
chcp 65001 >nul 2>&1
cd /d "%~dp0"
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
if not exist "runtime\python\pythonw.exe" goto :broken
"runtime\python\python.exe" -c "import flask, pandas, numpy, duckdb, pyarrow, openpyxl, PIL" >nul 2>&1
if errorlevel 1 goto :broken
start "" "runtime\python\pythonw.exe" app.py
exit /b 0

:broken
echo.
echo  Stellura could not start: a required Windows library is missing or a program file is damaged.
echo  Stellura शुरू नहीं हो सका: कोई ज़रूरी Windows लाइब्रेरी नहीं मिली या प्रोग्राम फ़ाइल ख़राब है।
echo.
echo  What to do / क्या करें:
echo   1. Connect to the internet and run the Stellura setup again - it installs what is missing (one time).
echo      इंटरनेट जोड़कर Stellura का सेटअप दोबारा चलाएँ - जो कुछ कम है वह अपने-आप लग जाएगा (एक बार)।
echo   2. Still stuck? Write to purohitneeraj87@gmail.com
echo.
start "" "static\guide\troubleshooting.html"
pause
exit /b 1

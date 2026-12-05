@echo off
:: Puts a Stellura icon on your Desktop (for the portable folder, when you did not use the installer).
:: Double-click this file once. It does not need administrator rights.
chcp 65001 >nul 2>&1
cd /d "%~dp0"
if not exist "start.bat" (
  echo Please keep this file in the same folder as start.bat
  pause
  exit /b 1
)
set "ICON=%~dp0static\brand\stellura.ico"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Stellura.lnk');" ^
  "$s.TargetPath='%~dp0start.bat'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%ICON%'; $s.WindowStyle=7; $s.Description='Stellura - data analysis, English and Hindi'; $s.Save()"
if errorlevel 1 (
  echo Could not create the shortcut. Right-click start.bat ^> Send to ^> Desktop ^(create shortcut^) instead.
  pause
  exit /b 1
)
echo.
echo  Done. "Stellura" icon is now on your Desktop.
echo.
pause

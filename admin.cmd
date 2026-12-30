@echo off
title win16 admin - close this window to disconnect
set "PLINK=plink"
where plink >nul 2>nul || set "PLINK=%ProgramFiles%\PuTTY\plink.exe"
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:5001"
echo Opening the admin page at http://localhost:5001
echo Keep this window open while you use it. Close it to disconnect.
"%PLINK%" -batch -N -load muni -L 127.0.0.1:5001:127.0.0.1:5001
echo.
echo Disconnected.
pause

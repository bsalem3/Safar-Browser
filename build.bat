@echo off
chcp 65001 >nul
title Safar - Build
set "SRC=%~dp0"
set "WORK=C:\SafarBuild"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js غير مثبت. ثبّته من https://nodejs.org ثم شغّل الملف مرة أخرى.
  start https://nodejs.org
  pause
  exit /b 1
)

echo [1/3] نسخ المشروع إلى %WORK% (خارج OneDrive لتجنب أخطاء القفل)...
if exist "%WORK%\dist" rmdir /s /q "%WORK%\dist"
robocopy "%SRC%." "%WORK%" /MIR /XD node_modules dist .git release /XF *.zip /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto fail

cd /d "%WORK%"
echo [2/3] تثبيت المكتبات...
call npm install
if errorlevel 1 goto fail

echo [3/3] بناء المثبّت والنسخة المحمولة...
call npm run dist
if errorlevel 1 goto fail

if not exist "%SRC%release" mkdir "%SRC%release"
copy /y "%WORK%\dist\*.exe" "%SRC%release\" >nul
echo.
echo تم! الملفات في المجلد: %SRC%release
start "" "%SRC%release"
pause
exit /b 0

:fail
echo.
echo حدث خطأ أثناء البناء. أرسل لي نص الخطأ كاملًا.
pause
exit /b 1

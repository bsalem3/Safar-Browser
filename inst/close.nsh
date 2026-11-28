; إغلاق سفر وكل ما يعمل من مجلد التثبيت قبل نسخ الملفات أو حذفها
!macro CloseSafar
  DetailPrint "Closing Safar / إغلاق سفر…"
  ; أولًا إغلاق عادي (يحفظ الجلسة والتبويبات)، ثم إنهاء ما تبقّى بالقوة
  nsExec::Exec 'taskkill /IM Safar.exe /T'
  Sleep 1500
  nsExec::Exec 'taskkill /F /IM Safar.exe /T'
  ; أدوات تنزيل الفيديو التي تعمل من مجلد التثبيت فقط (لا نمس نسخًا أخرى على الجهاز)
  nsExec::Exec `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name yt-dlp,ffmpeg -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '$INSTDIR\*' } | Stop-Process -Force"`
  ; انتظار تحرّر الملفات (حتى 15 ثانية)
  StrCpy $R0 0
  close_wait:
    IfFileExists "$INSTDIR\Safar.exe" 0 close_done
    ClearErrors
    FileOpen $R1 "$INSTDIR\Safar.exe" a
    IfErrors 0 close_free
    IntOp $R0 $R0 + 1
    IntCmp $R0 30 close_done
    Sleep 500
    nsExec::Exec 'taskkill /F /IM Safar.exe /T'
    Goto close_wait
  close_free:
    FileClose $R1
  close_done:
    Sleep 300
!macroend

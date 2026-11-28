!include "common.nsh"
!include "close.nsh"
OutFile "uninstall.exe"
Caption "Uninstall Safar / إزالة سفر"
!define MUI_PAGE_CUSTOMFUNCTION_PRE skipwelcome
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"
Function skipwelcome
FunctionEnd
Function .onInit
  ; run from TEMP so the install folder (and this file) can be deleted
  StrCpy $0 "$TEMP\safar_uninst.exe"
  StrCmp $EXEPATH $0 go
  CopyFiles /SILENT "$EXEPATH" "$0"
  ReadRegStr $1 HKCU "Software\Safar" "InstallDir"
  StrCmp $1 "" 0 +2
  StrCpy $1 "$EXEDIR"
  Exec '"$0" /D=$1'
  Quit
  go:
FunctionEnd
Section
  MessageBox MB_YESNO|MB_ICONQUESTION "Remove Safar from this computer?$\n(Your browsing data in %APPDATA% is kept.)$\n$\nهل تريد إزالة سفر من هذا الجهاز؟ (بياناتك تبقى محفوظة)" IDYES +2
  Abort
  !insertmacro CloseSafar
  Delete "$DESKTOP\Safar.lnk"
  Delete "$SMPROGRAMS\Safar.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Safar"
  DeleteRegKey HKCU "Software\DownloadManager\IDMBI\Safar"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Safar"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Safar"
  DeleteRegKey HKCU "Software\Classes\SafarURL"
  DeleteRegKey HKCU "Software\Classes\SafarHTML"
  DeleteRegValue HKCU "Software\Classes\.htm\OpenWithProgids" "SafarHTML"
  DeleteRegValue HKCU "Software\Classes\.html\OpenWithProgids" "SafarHTML"
  DeleteRegValue HKCU "Software\Classes\.xhtml\OpenWithProgids" "SafarHTML"
  DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "SafarHTML"
  DeleteRegValue HKCU "Software\Classes\.svg\OpenWithProgids" "SafarHTML"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

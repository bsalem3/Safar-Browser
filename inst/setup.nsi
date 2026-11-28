!include "common.nsh"
!include "close.nsh"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Safar.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Safar / سفر"
OutFile "/home/claude/inst/Safar-Setup-1.0.0.exe"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"
Section "Install"
  !insertmacro CloseSafar
  SetOutPath "$INSTDIR"
  File /r "/home/claude/safar/dist/Safar/*.*"
  File "/home/claude/inst/uninstall.exe"
  CreateShortcut "$DESKTOP\Safar.lnk" "$INSTDIR\Safar.exe"
  CreateShortcut "$SMPROGRAMS\Safar.lnk" "$INSTDIR\Safar.exe"
  ; امسح اسم التطبيق المحفوظ في ذاكرة ويندوز (كان "Electron") ليُقرأ Safar من جديد
  DeleteRegValue HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\Safar.exe.FriendlyAppName"
  DeleteRegValue HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\Safar.exe.ApplicationCompany"
  WriteRegStr HKCU "Software\Safar" "InstallDir" "$INSTDIR"
  ; تسجيل سفر كمتصفح لدى ويندوز (يظهر في «التطبيقات الافتراضية»؛ الاختيار نفسه يبقى للمستخدم كما في Chrome)
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar" "" "Safar"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\DefaultIcon" "" "$INSTDIR\Safar.exe,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\shell\open\command" "" '"$INSTDIR\Safar.exe"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities" "ApplicationName" "Safar"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities" "ApplicationDescription" "Safar browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities" "ApplicationIcon" "$INSTDIR\Safar.exe,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\StartMenu" "StartMenuInternet" "Safar"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\URLAssociations" "http" "SafarURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\URLAssociations" "https" "SafarURL"
  WriteRegStr HKCU "Software\RegisteredApplications" "Safar" "Software\Clients\StartMenuInternet\Safar\Capabilities"
  WriteRegStr HKCU "Software\Classes\SafarURL" "" "Safar URL"
  WriteRegStr HKCU "Software\Classes\SafarURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\SafarURL" "FriendlyTypeName" "Safar URL"
  WriteRegStr HKCU "Software\Classes\SafarURL\Application" "ApplicationName" "Safar"
  WriteRegStr HKCU "Software\Classes\SafarURL\Application" "ApplicationIcon" "$INSTDIR\Safar.exe,0"
  WriteRegStr HKCU "Software\Classes\SafarURL\DefaultIcon" "" "$INSTDIR\Safar.exe,0"
  WriteRegStr HKCU "Software\Classes\SafarURL\shell\open\command" "" '"$INSTDIR\Safar.exe" --single-argument %1'
  WriteRegStr HKCU "Software\Classes\SafarHTML" "" "Safar HTML Document"
  WriteRegStr HKCU "Software\Classes\SafarHTML" "FriendlyTypeName" "Safar HTML Document"
  WriteRegStr HKCU "Software\Classes\SafarHTML\Application" "ApplicationName" "Safar"
  WriteRegStr HKCU "Software\Classes\SafarHTML\Application" "ApplicationIcon" "$INSTDIR\Safar.exe,0"
  WriteRegStr HKCU "Software\Classes\SafarHTML\DefaultIcon" "" "$INSTDIR\Safar.exe,0"
  WriteRegStr HKCU "Software\Classes\SafarHTML\shell\open\command" "" '"$INSTDIR\Safar.exe" --single-argument %1'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\FileAssociations" ".htm" "SafarHTML"
  WriteRegStr HKCU "Software\Classes\.htm\OpenWithProgids" "SafarHTML" ""
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\FileAssociations" ".html" "SafarHTML"
  WriteRegStr HKCU "Software\Classes\.html\OpenWithProgids" "SafarHTML" ""
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\FileAssociations" ".xhtml" "SafarHTML"
  WriteRegStr HKCU "Software\Classes\.xhtml\OpenWithProgids" "SafarHTML" ""
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\FileAssociations" ".pdf" "SafarHTML"
  WriteRegStr HKCU "Software\Classes\.pdf\OpenWithProgids" "SafarHTML" ""
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Safar\Capabilities\FileAssociations" ".svg" "SafarHTML"
  WriteRegStr HKCU "Software\Classes\.svg\OpenWithProgids" "SafarHTML" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; IDM: تسجيل سفر في قائمة متصفحاته (فقط إن كان IDM مثبّتًا ولم يكن سفر مسجّلًا، فلا نُلغي اختيار المستخدم)
  ClearErrors
  EnumRegKey $0 HKCU "Software\DownloadManager" 0
  IfErrors idm_done
  ClearErrors
  ReadRegDWORD $0 HKCU "Software\DownloadManager\IDMBI\Safar" "int"
  IfErrors 0 idm_name
  DetailPrint "IDM: adding Safar to browser integration"
  WriteRegDWORD HKCU "Software\DownloadManager\IDMBI\Safar" "int" 1
  idm_name:
  ReadRegStr $1 HKCU "Software\DownloadManager\IDMBI\Safar" "name"
  StrCmp $1 "" idm_setname
  StrCmp $1 "Electron" idm_setname idm_done
  idm_setname:
  WriteRegStr HKCU "Software\DownloadManager\IDMBI\Safar" "name" "Safar"
  idm_done:
  WriteRegStr HKCU "${KEY}" "DisplayName" "Safar - سفر"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Safar"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Safar.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

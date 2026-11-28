!define APP "Safar"
!define APPAR "سفر"
!define VER "1.0.0"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Safar"
Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
InstallDir "$LOCALAPPDATA\Programs\Safar"
InstallDirRegKey HKCU "Software\Safar" "InstallDir"
Name "${APP}"
!include MUI2.nsh
!define MUI_ICON "/home/claude/safar/build/icon.ico"
!define MUI_UNICON "/home/claude/safar/build/icon.ico"

!ifndef APP_VERSION
  !define APP_VERSION "0.1.0"
!endif

Unicode True
Name "Bloom Slint ${APP_VERSION}"
OutFile "${OUTPUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Bloom Slint"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUnInstDetails show
BrandingText "Bloom Slint"

!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BloomSlint"

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "Bloom Slint"
VIAddVersionKey "FileDescription" "Bloom Windows desktop shell built with Slint"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "GPL-3.0-only"

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Bloom Slint" SEC_MAIN
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "${APP_EXE}"
  File /oname=icon.ico "${APP_ICON}"

  CreateDirectory "$SMPROGRAMS\Bloom Slint"
  CreateShortcut "$SMPROGRAMS\Bloom Slint\Bloom.lnk" "$INSTDIR\ethra-app.exe" "--notch" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Bloom Slint\Bloom Dock.lnk" "$INSTDIR\ethra-app.exe" "--dock" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Bloom Slint\Bloom Settings.lnk" "$INSTDIR\ethra-app.exe" "--settings" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Bloom Slint\Uninstall Bloom Slint.lnk" "$INSTDIR\uninstall.exe"

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "Bloom Slint"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "Bloom"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\Bloom Slint\Bloom.lnk"
  Delete "$SMPROGRAMS\Bloom Slint\Bloom Dock.lnk"
  Delete "$SMPROGRAMS\Bloom Slint\Bloom Settings.lnk"
  Delete "$SMPROGRAMS\Bloom Slint\Uninstall Bloom Slint.lnk"
  RMDir "$SMPROGRAMS\Bloom Slint"
  Delete "$INSTDIR\ethra-app.exe"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd

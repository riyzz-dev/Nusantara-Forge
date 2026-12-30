Unicode True
!include "MUI2.nsh"
Name "Nusantara Forge 0.5.0 Alpha"
OutFile "../Nusantara-Forge-Setup-0.5.0-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Nusantara Forge"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "src-tauri/icons/icon.ico"
!define MUI_UNICON "src-tauri/icons/icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "src-tauri/installer/sidebar.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "src-tauri/installer/header.bmp"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Nusantara-Forge.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Indonesian"
!insertmacro MUI_LANGUAGE "English"
Function .onInit
 !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd
Section
 SetOutPath "$INSTDIR"
 File "../portable/Nusantara-Forge.exe"
 File "../portable/WebView2Loader.dll"
 File "README.md"
 File "LICENSE"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\Nusantara Forge.lnk" "$INSTDIR\Nusantara-Forge.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NusantaraForge" "DisplayName" "Nusantara Forge"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NusantaraForge" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
 Delete "$SMPROGRAMS\Nusantara Forge.lnk"
 Delete "$INSTDIR\Nusantara-Forge.exe"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\Uninstall.exe"
 Delete "$INSTDIR\README.md"
 Delete "$INSTDIR\LICENSE"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NusantaraForge"
 RMDir "$INSTDIR"
SectionEnd

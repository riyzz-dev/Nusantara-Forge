Unicode True
Name "Nusantara Forge 0.3.0 Alpha"
OutFile "../Nusantara-Forge-Setup-0.3.0-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Nusantara Forge"
RequestExecutionLevel user
Icon "src-tauri/icons/icon.ico"
SetCompressor zlib
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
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

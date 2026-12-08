; Stellura Windows installer  (NSIS 3, Unicode)  --  Developed by Neeraj Purohit, purohitneeraj87@gmail.com
;
; Build (on Linux, macOS or Windows; needs NSIS 3 -- "makensis"):
;   python3 tools/prepare_runtime.py        # once: the Windows Python packages go into runtime\python (about 300 MB)
;   python3 tools/build.py                  # the app page  (dist\Stellura.html)
;   python3 tools/make_license_txt.py       # Terms of Use + EULA text for the "I accept" page
;   python3 tools/make_installer_art.py     # the two pictures of the wizard
;   makensis installer/Stellura.nsi         # -> installer/Output/Stellura-Setup-<version>.exe
; or all in one:  python3 tools/make_installer.py
;
; The installer needs no administrator rights: it installs for the current user (many government PCs do not give
; administrator rights). It shows the Terms of Use / EULA (English + Hindi) and asks for acceptance, installs the program
; with its own Python, makes the Start Menu and Desktop icons, and registers an uninstaller in Settings > Apps.

Unicode true

; stop early, with a clear message, if the bundled Python has no packages yet
!if /FileExists "..\runtime\python\Lib\site-packages\flask\__init__.py"
!else
  !error "The bundled Python has no packages. Run  python3 tools/prepare_runtime.py  first (see the first lines of this file)."
!endif
SetCompressor /SOLID lzma
SetCompressorDictSize 64

!define APP        "Stellura"
!define VERSION    "2.3.0"
!define PUBLISHER  "Neeraj Purohit"
!define EMAIL      "purohitneeraj87@gmail.com"
!define UNKEY      "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP}"

Name "${APP} ${VERSION}"
OutFile "Output\Stellura-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "Software\${APP}" "InstallDir"
RequestExecutionLevel user
BrandingText "${APP} ${VERSION}  |  ${PUBLISHER}"
ShowInstDetails show
ShowUninstDetails nevershow

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName"      "${APP}"
VIAddVersionKey "CompanyName"      "${PUBLISHER}"
VIAddVersionKey "LegalCopyright"   "Copyright (C) ${PUBLISHER}. Free for non-commercial use."
VIAddVersionKey "FileDescription"  "${APP} Setup"
VIAddVersionKey "FileVersion"      "${VERSION}"
VIAddVersionKey "ProductVersion"   "${VERSION}"
VIAddVersionKey "Comments"         "Contact: ${EMAIL}"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!insertmacro GetSize

!define MUI_ICON   "..\branding\active\stellura-setup.ico"
!define MUI_UNICON "..\branding\active\stellura-setup.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEFINISHPAGE_BITMAP   "wizard-welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "wizard-welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "wizard-header.bmp"
!define MUI_HEADERIMAGE_RIGHT

!define MUI_WELCOMEPAGE_TITLE "Welcome to ${APP} ${VERSION}$\r$\nStellura में आपका स्वागत है"
!define MUI_WELCOMEPAGE_TEXT "This will install ${APP}, a free data-analysis program for offices, in English and Hindi. Your data stays on this computer.$\r$\n$\r$\nयह सेटअप ${APP} को आपके कंप्यूटर पर लगाएगा। आपका डेटा इसी कंप्यूटर पर रहता है।$\r$\n$\r$\nDeveloped by ${PUBLISHER}  (${EMAIL})$\r$\n$\r$\nClick Next to continue. / आगे बढ़ने के लिए Next दबाएँ।"

!define MUI_LICENSEPAGE_CHECKBOX
!define MUI_LICENSEPAGE_CHECKBOX_TEXT "I have read and I accept the Terms of Use and License Agreement / मैंने शर्तें पढ़ लीं और मैं स्वीकार करता/करती हूँ"
!define MUI_PAGE_HEADER_TEXT "Terms of Use and End-User License Agreement"
!define MUI_PAGE_HEADER_SUBTEXT "Please read these terms. You must accept them to install ${APP}."

!define MUI_FINISHPAGE_TITLE "${APP} is installed$\r$\nStellura लग गया है"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Start ${APP} now / अभी शुरू करें"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchApp
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\Stellura-QuickStart.pdf"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Open the Quick-start card / क्विक-स्टार्ट कार्ड खोलें"
!define MUI_FINISHPAGE_LINK "Questions or feedback: ${EMAIL}"
!define MUI_FINISHPAGE_LINK_LOCATION "mailto:${EMAIL}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "license.txt"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "English"

LangString DESC_Main    ${LANG_ENGLISH} "The ${APP} program with its own Python (needed). / प्रोग्राम (ज़रूरी)"
LangString DESC_Start   ${LANG_ENGLISH} "Icons in the Start menu: ${APP}, Stop, Quick-start card, Troubleshooting, Terms of Use, Uninstall."
LangString DESC_Desktop ${LANG_ENGLISH} "A ${APP} icon on the Desktop. / डेस्कटॉप पर आइकन"
LangString DESC_AI      ${LANG_ENGLISH} "Recommended: an open-source AI model (Qwen3-4B, Apache-2.0) that runs on this PC and understands harder Hindi / Hinglish / English questions. Downloads about 2.5 GB once, needs internet and 6 GB or more of memory. Your data never leaves the PC. You can skip it and add it later from the Start menu."

; --------------------------------------------------------------------------------------------------------------------
Function .onInit
  ; one copy at a time
  System::Call 'kernel32::CreateMutex(p 0, i 0, t "StelluraSetupMutex") p .r1 ?e'
  Pop $0
  ${If} $0 = 183
    MessageBox MB_OK|MB_ICONEXCLAMATION "The ${APP} setup is already running.$\r$\nStellura का सेटअप पहले से चल रहा है।" /SD IDOK
    Abort
  ${EndIf}

  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "${APP} needs a 64-bit Windows (8.1, 10 or 11).$\r$\nStellura के लिए 64-bit Windows (8.1, 10 या 11) चाहिए।" /SD IDOK
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin8.1}
    MessageBox MB_OK|MB_ICONSTOP "${APP} needs Windows 8.1, 10 or 11.$\r$\nStellura के लिए Windows 8.1, 10 या 11 चाहिए।" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

; Microsoft's Visual C++ 2015-2022 runtime (x64) and the Windows core runtime. Windows 10/11 usually have them; a bare or old
; PC may not. If missing, download Microsoft's own installer once (internet needed this one time), check that it is signed by
; Microsoft, and install it silently. If there is no internet the setup goes on and tells the user what to do.
Function EnsureRuntime
  SetRegView 64
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64" "Installed"
  SetRegView 32
  ${If} $0 = 1
  ${AndIf} ${FileExists} "$SYSDIR\ucrtbase.dll"
    DetailPrint "Microsoft Visual C++ runtime: already installed"
    Return
  ${EndIf}
  DetailPrint "Downloading the Microsoft Visual C++ runtime (one time, about 25 MB) ..."
  InitPluginsDir
  nsExec::ExecToStack `powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri 'https://aka.ms/vs/17/release/vc_redist.x64.exe' -OutFile '$PLUGINSDIR\vc_redist.x64.exe'"`
  Pop $0
  Pop $1
  ${If} $0 != 0
  ${OrIfNot} ${FileExists} "$PLUGINSDIR\vc_redist.x64.exe"
    Goto rt_fail
  ${EndIf}
  DetailPrint "Checking that the download is signed by Microsoft ..."
  nsExec::ExecToStack `powershell -NoProfile -ExecutionPolicy Bypass -Command "$$s=Get-AuthenticodeSignature '$PLUGINSDIR\vc_redist.x64.exe'; if($$s.Status -eq 'Valid' -and $$s.SignerCertificate.Subject -like '*Microsoft Corporation*'){exit 0}else{exit 1}"`
  Pop $0
  Pop $1
  ${If} $0 != 0
    DetailPrint "The downloaded file is not signed by Microsoft - not installed."
    Goto rt_fail
  ${EndIf}
  DetailPrint "Installing the Microsoft Visual C++ runtime (Windows may ask for permission) ..."
  ExecWait '"$PLUGINSDIR\vc_redist.x64.exe" /install /quiet /norestart' $0
  ; 0 = done, 3010 = done (restart advised), 1638 = a newer one is already there
  ${If} $0 = 0
  ${OrIf} $0 = 3010
  ${OrIf} $0 = 1638
    DetailPrint "Microsoft Visual C++ runtime: installed"
    Return
  ${EndIf}
  rt_fail:
  MessageBox MB_OK|MB_ICONEXCLAMATION "${APP} is installed, but a Microsoft component (Visual C++ runtime) could not be installed automatically. It needs the internet once.$\r$\n$\r$\nIf ${APP} does not start: connect to the internet and run this setup again, or install 'Microsoft Visual C++ Redistributable (x64)' from microsoft.com.$\r$\n$\r$\nअगर Stellura शुरू न हो: इंटरनेट जोड़कर यह सेटअप दोबारा चलाएँ।" /SD IDOK
FunctionEnd

; stop a running Stellura server (only ours: app.py writes its own process id) so its files can be replaced or removed
!macro StopStellura
  IfFileExists "$INSTDIR\runtime\stellura.pid" 0 +4
    nsExec::Exec 'cmd /c for /f "usebackq" %p in ("$INSTDIR\runtime\stellura.pid") do taskkill /F /PID %p /T'
    Pop $R2
    Delete "$INSTDIR\runtime\stellura.pid"
!macroend

Function LaunchApp
  SetOutPath "$INSTDIR"
  Exec '"$INSTDIR\launch.bat"'
FunctionEnd

; --------------------------------------------------------------------------------------------------------------------
Section "${APP} (required) / प्रोग्राम" SecMain
  SectionIn RO
  !insertmacro StopStellura
  Call EnsureRuntime

  SetOutPath "$INSTDIR"
  SetOverwrite on
  File "..\app.py"
  File "..\ai_api.py"
  File "..\ai_narrate.py"
  File "..\engine.py"
  File "..\engine_api.py"
  File "..\lexicon.py"
  File "..\office_api.py"
  File "..\projects.py"
  File "..\selfcheck.py"
  File "..\requirements.txt"
  File "..\launch.bat"
  File "..\ai_pack.py"
  File "..\install-ai-pack.bat"
  File "..\start.bat"
  File "..\stop.bat"
  File "..\EULA.md"
  File "..\EULA.hi.md"
  File /oname=Terms-of-Use.txt "license.txt"
  File "..\docs\Stellura-QuickStart.pdf"
  File "..\docs\Stellura-User-Guide.docx"

  ; the app page, built from web\ (the installed copy needs no source files)
  SetOutPath "$INSTDIR\dist"
  File "..\dist\Stellura.html"

  SetOutPath "$INSTDIR\static"
  File /r /x "__pycache__" "..\static\*.*"

  ; the bundled Python and its packages
  SetOutPath "$INSTDIR\runtime\python"
  File /r /x "__pycache__" /x "*.pyc" "..\runtime\python\*.*"
  CreateDirectory "$INSTDIR\runtime\ollama"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Settings > Apps entry
  WriteRegStr HKCU "Software\${APP}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName"     "${APP}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion"  "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher"       "${PUBLISHER}"
  WriteRegStr HKCU "${UNKEY}" "Contact"         "${EMAIL}"
  WriteRegStr HKCU "${UNKEY}" "HelpLink"        "mailto:${EMAIL}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon"     "$INSTDIR\static\brand\stellura.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" "$0"
SectionEnd

Section "Start menu icons / स्टार्ट मेन्यू आइकन" SecStart
  SetOutPath "$INSTDIR"
  CreateDirectory "$SMPROGRAMS\${APP}"
  ; the program starts without a console window; the browser opens by itself
  CreateShortCut "$SMPROGRAMS\${APP}\${APP}.lnk" "$INSTDIR\launch.bat" "" "$INSTDIR\static\brand\stellura.ico" 0 SW_SHOWMINIMIZED "" "Stellura - data analysis, English and Hindi"
  CreateShortCut "$SMPROGRAMS\${APP}\Stop ${APP}.lnk" "$INSTDIR\stop.bat" "" "$INSTDIR\static\brand\stellura.ico" 0 SW_SHOWMINIMIZED
  CreateShortCut "$SMPROGRAMS\${APP}\Quick-start card (print).lnk" "$INSTDIR\Stellura-QuickStart.pdf"
  CreateShortCut "$SMPROGRAMS\${APP}\User Guide.lnk" "$INSTDIR\Stellura-User-Guide.docx"
  CreateShortCut "$SMPROGRAMS\${APP}\Troubleshooting (Hindi + English).lnk" "$INSTDIR\static\guide\troubleshooting.html"
  CreateShortCut "$SMPROGRAMS\${APP}\Install AI pack (one-time download).lnk" "$INSTDIR\install-ai-pack.bat" "" "$INSTDIR\static\brand\stellura.ico" 0 SW_SHOWNORMAL
  CreateShortCut "$SMPROGRAMS\${APP}\Terms of Use.lnk" "$INSTDIR\Terms-of-Use.txt"
  CreateShortCut "$SMPROGRAMS\${APP}\Uninstall ${APP}.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Desktop icon / डेस्कटॉप आइकन" SecDesktop
  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\launch.bat" "" "$INSTDIR\static\brand\stellura.ico" 0 SW_SHOWMINIMIZED "" "Stellura - data analysis, English and Hindi"
SectionEnd

Section "AI pack: offline AI assistant (one-time download, about 2.5 GB) / AI पैक" SecAI
  SetOutPath "$INSTDIR"
  IfSilent ai_skip
  DetailPrint "AI pack: downloading the open-source AI model and its engine (one time; needs internet; keep this window open) ..."
  nsExec::ExecToLog '"$INSTDIR\runtime\python\python.exe" "$INSTDIR\ai_pack.py" install'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "The AI pack could not be downloaded now (it needs the internet, about 2.5 GB, once).$\r$\n${APP} works without it. To get it later: Start menu > ${APP} > Install AI pack. It carries on where it stopped.$\r$\n$\r$\nAI पैक अभी नहीं उतर सका। Stellura इसके बिना भी चलता है। बाद में: Start menu > Stellura > Install AI pack।" /SD IDOK
  ${EndIf}
  ai_skip:
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain}    $(DESC_Main)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStart}   $(DESC_Start)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_Desktop)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecAI}      $(DESC_AI)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; --------------------------------------------------------------------------------------------------------------------
Function un.onInit
  MessageBox MB_YESNO|MB_ICONQUESTION "Remove ${APP} from this computer?$\r$\n(Your own Excel/CSV files are not touched.)$\r$\n$\r$\nक्या Stellura को हटाएँ? आपकी अपनी फ़ाइलें नहीं हटेंगी।" /SD IDYES IDYES +2
  Abort
FunctionEnd

Section "Uninstall"
  !insertmacro StopStellura
  Delete "$DESKTOP\${APP}.lnk"
  RMDir /r "$SMPROGRAMS\${APP}"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\models"
  RMDir /r "$INSTDIR\static"
  RMDir /r "$INSTDIR\dist"
  RMDir /r "$INSTDIR\__pycache__"
  Delete "$INSTDIR\*.py"
  Delete "$INSTDIR\*.bat"
  Delete "$INSTDIR\*.md"
  Delete "$INSTDIR\*.pdf"
  Delete "$INSTDIR\*.docx"
  Delete "$INSTDIR\requirements.txt"
  Delete "$INSTDIR\Terms-of-Use.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"       ; only if empty: anything the user saved inside is left in place
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\${APP}"
SectionEnd

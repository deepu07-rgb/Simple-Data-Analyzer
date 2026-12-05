; Stellura installer (Inno Setup 6, https://jrsoftware.org/isinfo.php — free).
; Build on Windows:  1) python tools\prepare_runtime.py   2) python tools\build.py   3) python tools\make_license_txt.py   4) open this file in Inno Setup and press Compile.
;   Step 1 puts the Windows packages (Flask, pandas, DuckDB ...) into runtime\python; the bundled Python has no pip, so without it the installed app cannot start.
; Output: installer\Output\Stellura-Setup-2.3.0.exe
; Needs Inno Setup 6.3 or newer (for ArchitecturesInstallIn64BitMode=x64compatible).
; NOTE: written and checked for syntax by hand; it could not be compiled in the build environment (no Windows / Inno Setup there).
;       Please compile it once and install on a clean PC before sharing.

#define AppName      "Stellura"
#define AppVersion   "2.3.0"
#define AppPublisher "Neeraj Purohit"
#define AppEmail     "purohitneeraj87@gmail.com"

; stop early, with a clear message, if the bundled Python has no packages yet
#if !DirExists("..\runtime\python\Lib\site-packages\flask")
  #error The bundled Python has no packages. Run  python tools\prepare_runtime.py  first (see the first lines of this file).
#endif

[Setup]
AppId={{6F3B8E52-5A7C-4D0B-9C1E-7A21D5B4E9A1}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppContact={#AppEmail}
AppSupportURL=mailto:{#AppEmail}
AppCopyright=Copyright (C) Neeraj Purohit. Free for non-commercial use.
VersionInfoVersion={#AppVersion}
VersionInfoCompany={#AppPublisher}
VersionInfoDescription={#AppName} Setup
; no administrator rights needed (many government PCs do not give them): installs for the current user
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
; the "I accept" page: the Terms of Use / EULA (non-commercial freeware)
LicenseFile=license.txt
; installer icon (the .exe) and the icon shown in Settings > Apps
SetupIconFile=..\branding\active\stellura-setup.ico
UninstallDisplayIcon={app}\static\brand\stellura.ico
OutputDir=Output
OutputBaseFilename=Stellura-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop icon / डेस्कटॉप आइकन बनाएँ"; GroupDescription: "Shortcuts:"; Flags: checkedonce

[Files]
; the program and everything it needs (the Python runtime in runtime\ is included when you have put it in the folder)
Source: "..\*"; DestDir: "{app}"; Excludes: ".git\*,.github\*,node_modules\*,tests\*,docs\*,installer\*,branding\*,tools\*,__pycache__\*,*.pyc,*.log,runtime\stellura.pid"; Flags: recursesubdirs createallsubdirs ignoreversion
; the licence and the author's contact travel with the program
Source: "..\EULA.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\docs\Stellura-QuickStart.pdf"; DestDir: "{app}"; Flags: ignoreversion
Source: "license.txt"; DestDir: "{app}"; DestName: "Terms-of-Use.txt"; Flags: ignoreversion

[Icons]
; start.bat opens a console window; start it minimised so only the browser is seen
Name: "{autoprograms}\{#AppName}\{#AppName}"; Filename: "{app}\start.bat"; WorkingDir: "{app}"; IconFilename: "{app}\static\brand\stellura.ico"; Flags: runminimized; Comment: "Stellura - data analysis, English and Hindi"
Name: "{autoprograms}\{#AppName}\Stop {#AppName}"; Filename: "{app}\stop.bat"; WorkingDir: "{app}"; IconFilename: "{app}\static\brand\stellura.ico"
Name: "{autoprograms}\{#AppName}\Quick-start card (print)"; Filename: "{app}\Stellura-QuickStart.pdf"
Name: "{autoprograms}\{#AppName}\Troubleshooting (Hindi + English)"; Filename: "{app}\static\guide\troubleshooting.html"
Name: "{autoprograms}\{#AppName}\Terms of Use"; Filename: "{app}\Terms-of-Use.txt"
Name: "{autoprograms}\{#AppName}\Uninstall {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\start.bat"; WorkingDir: "{app}"; IconFilename: "{app}\static\brand\stellura.ico"; Flags: runminimized; Tasks: desktopicon

[Run]
Filename: "{app}\start.bat"; Description: "Start {#AppName} now / अभी शुरू करें"; WorkingDir: "{app}"; Flags: postinstall nowait skipifsilent unchecked

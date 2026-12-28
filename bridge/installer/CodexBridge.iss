; Codex Bridge installer (Inno Setup 6), after LectureWeave+'s.
; Built by .github/workflows/bridge-exe.yml:  ISCC /DMyAppVersion=2.0.0 installer\CodexBridge.iss
; For this Windows user only (no admin prompt). The updater runs it with
; /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /RELAUNCH=1.

#ifndef MyAppVersion
#define MyAppVersion "0.0.0"
#endif
#define MyAppName "Codex Bridge"
#define MyAppExeName "CodexBridge.exe"
#define MyAppURL "https://github.com/lexstorey/TTRPG-Codex"

[Setup]
AppId={{CDBB0474-89E2-4FBB-86E2-575C3B064706}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher=Codex+
AppPublisherURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={localappdata}\Programs\CodexBridge
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=..\release
OutputBaseFilename=CodexBridge-Setup
SetupIconFile=..\sparkle.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "startup"; Description: "Start Codex Bridge when I sign in to Windows"; GroupDescription: "When to run:"

[Files]
Source: "..\dist\CodexBridge.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD_PARTY_NOTICES.txt"; DestDir: "{app}"; Flags: ignoreversion
; 2.6.2: the shortcut's picture from its own file, so Windows' cache of the exe's old book picture isn't used.
Source: "..\sparkle.ico"; DestDir: "{app}"; Flags: ignoreversion

[INI]
; The bridge reads this to know it was installed (and so may update itself).
Filename: "{app}\install.ini"; Section: "install"; Key: "version"; String: "{#MyAppVersion}"

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\sparkle.ico"; AppUserModelID: "CodexBridge.Bridge"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "CodexBridge"; ValueData: """{app}\{#MyAppExeName}"" --hidden"; Flags: uninsdeletevalue; Tasks: startup

[Run]
; Installed by hand: offer to open it on the last page.
Filename: "{app}\{#MyAppExeName}"; Description: "Open {#MyAppName}"; Flags: nowait postinstall skipifsilent
; A silent update: start it again in the tray (/RELAUNCH=1, the updater's default).
Filename: "{app}\{#MyAppExeName}"; Parameters: "--hidden"; Flags: nowait; Check: ShouldRelaunch

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/IM {#MyAppExeName} /F"; Flags: runhidden; RunOnceId: "StopBridge"

[UninstallDelete]
Type: files; Name: "{app}\install.ini"

[Code]
function ShouldRelaunch: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:RELAUNCH|1}') = '1');
end;

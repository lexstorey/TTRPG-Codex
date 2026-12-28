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
; 2.8.4: force. Asked by Windows to close, the copy's outer half (PyInstaller's) answers and then never goes.
CloseApplications=force
RestartApplications=no
; 2.8.4: "Setup Log <date> #001.txt" in the temporary folder, for finding out why an update stopped.
SetupLogging=yes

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
; A silent update: start it again (/RELAUNCH=1, the updater's default), in the tray unless the
; update was asked for in the window (/SHOW=1).
Filename: "{app}\{#MyAppExeName}"; Parameters: "{code:StartParams}"; Flags: nowait; Check: ShouldRelaunch

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/IM {#MyAppExeName} /F"; Flags: runhidden; RunOnceId: "StopBridge"

[UninstallDelete]
Type: files; Name: "{app}\install.ini"

[Code]
function SetEnvironmentVariable(lpName, lpValue: String): Boolean;
  external 'SetEnvironmentVariableW@kernel32.dll stdcall';

// 2.8.4: the copy that started this update hands on where it was unpacked, a folder that is gone by
// the time the new copy starts ("Failed to load Python DLL"). This has the new copy unpack its own.
// The updater does the same since 2.8.4; here, so that an update from an older copy works too.
function InitializeSetup: Boolean;
begin
  // SetEnvironmentVariable('PYINSTALLER_RESET_ENVIRONMENT', '1');
  Result := True;
end;

function ShouldRelaunch: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:RELAUNCH|1}') = '1');
end;

function StillOpen(Exe: String): Boolean;
var
  F: TFileStream;
begin
  Result := False;
  if FileExists(Exe) then
    try
      F := TFileStream.Create(Exe, fmOpenReadWrite or fmShareExclusive);
      F.Free;
    except
      Result := True;   // Windows won't open a running exe for writing
    end;
end;

// 2.8.4: an update starts while the old copy is still closing. Setup's own way of closing it catches it
// halfway and gives up after 30 seconds, leaving no bridge at all. So wait for it to go, and end what is left.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  I, Code: Integer;
  Exe: String;
begin
  Result := '';
  if ShouldRelaunch then begin
    Exe := ExpandConstant('{app}\{#MyAppExeName}');
    for I := 1 to 80 do begin
      if not StillOpen(Exe) then begin
        Log(Format('The old copy had closed after %d ms', [(I - 1) * 250]));
        Exit;
      end;
      Sleep(250);
    end;
    Log('The old copy was still there after 20 seconds: ending it');
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM {#MyAppExeName} /F', '', SW_HIDE, ewWaitUntilTerminated, Code);
    Sleep(500);
  end;
end;

function StartParams(Param: String): String;
begin
  if ExpandConstant('{param:SHOW|0}') = '1' then
    Result := '--show'
  else
    Result := '--hidden';
end;

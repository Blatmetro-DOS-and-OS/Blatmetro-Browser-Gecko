#define MyAppName "Blatmetro Browser Gecko"
#define MyAppVersion "0.2.2"
#define MyAppPublisher "Blatmetro"
#define MyAppExeName "Blatmetro.exe"
#define MyAppURL "https://github.com/Blatmetro-DOS-and-OS/Blatmetro-Browser-Gecko"

[Setup]
AppId={{A573FB82-736B-4EAF-B724-88E9B107C321}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion} Alpha
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases

DefaultDirName={localappdata}\Programs\Blatmetro Browser Gecko
DefaultGroupName={#MyAppName}

OutputDir=Output
OutputBaseFilename=Blatmetro-Browser-Gecko-Setup-0.2.2-Alpha-x64

SetupIconFile=Source\Blatmetro.ico
UninstallDisplayIcon={app}\Blatmetro.ico
UninstallDisplayName={#MyAppName} {#MyAppVersion} Alpha

VersionInfoVersion=0.2.2.0
VersionInfoCompany=Blatmetro
VersionInfoDescription=Установщик Blatmetro Browser Gecko
VersionInfoProductName={#MyAppName}
VersionInfoProductVersion=0.2.2.0
VersionInfoCopyright=Copyright (C) 2026 Blatmetro

ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

PrivilegesRequired=lowest

WizardStyle=modern
WizardSizePercent=110
WizardResizable=yes

Compression=lzma2/normal
SolidCompression=yes

DisableWelcomePage=no
DisableFinishedPage=no
DisableProgramGroupPage=yes

UsePreviousAppDir=yes
UsePreviousTasks=yes

CloseApplications=yes
RestartApplications=no

SetupLogging=yes
ShowLanguageDialog=no

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"

[Messages]
russian.WelcomeLabel1=Установка Blatmetro Browser Gecko
russian.WelcomeLabel2=Вас приветствует мастер установки Blatmetro Browser Gecko 0.2.2 Alpha.%n%nБраузер на движке Mozilla Gecko с фирменным интерфейсом Blatmetro.%n%nПеред установкой рекомендуется закрыть все окна браузера.%n%nНажмите «Далее», чтобы продолжить.
russian.FinishedHeadingLabel=Установка завершена
russian.FinishedLabel=Blatmetro Browser Gecko успешно установлен на ваш компьютер.
russian.ConfirmUninstall=Вы действительно хотите удалить Blatmetro Browser Gecko?%n%nВаши закладки, история и настройки будут сохранены.
russian.UninstalledAll=Blatmetro Browser Gecko успешно удалён с вашего компьютера.

[Tasks]
Name: "desktopicon"; Description: "Создать ярлык на рабочем столе"; GroupDescription: "Дополнительные ярлыки:"
Name: "startmenu"; Description: "Создать ярлыки в меню «Пуск»"; GroupDescription: "Дополнительные ярлыки:"

[Files]
Source: "Blatmetro.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "Get-Gecko.cmd"; DestDir: "{app}"; Flags: ignoreversion
Source: "START.txt"; DestDir: "{app}"; Flags: ignoreversion

Source: "Source\Blatmetro.ico"; DestDir: "{app}"; Flags: ignoreversion

Source: "Source\MPL-2.0.txt"; DestDir: "{app}\Licenses"; Flags: ignoreversion
Source: "Source\NOTICE-ICONS.md"; DestDir: "{app}\Licenses"; Flags: ignoreversion

#if FileExists(SourcePath + "\runtime\firefox.exe")
Source: "runtime\*"; DestDir: "{app}\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs
#endif

[Icons]
Name: "{autodesktop}\Blatmetro Browser Gecko"; Filename: "{app}\Blatmetro.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Blatmetro.ico"; AppUserModelID: "Blatmetro.Browser.Gecko"; Tasks: desktopicon

Name: "{autoprograms}\Blatmetro Browser Gecko\Blatmetro Browser Gecko"; Filename: "{app}\Blatmetro.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Blatmetro.ico"; AppUserModelID: "Blatmetro.Browser.Gecko"; Tasks: startmenu

Name: "{autoprograms}\Blatmetro Browser Gecko\Удалить Blatmetro Browser Gecko"; Filename: "{uninstallexe}"; Tasks: startmenu

Name: "{autoprograms}\Blatmetro Browser Gecko\Инструкция"; Filename: "{app}\START.txt"; Tasks: startmenu

[Run]
Filename: "{app}\Blatmetro.exe"; WorkingDir: "{app}"; Description: "Запустить Blatmetro Browser Gecko"; Flags: nowait postinstall skipifsilent; Check: GeckoInstalled

Filename: "{cmd}"; Parameters: "/D /C Get-Gecko.cmd"; WorkingDir: "{app}"; Description: "Загрузить движок Gecko (требуется 7-Zip)"; Flags: postinstall skipifsilent unchecked; Check: GeckoMissing

Filename: "{app}\START.txt"; Description: "Открыть инструкцию"; Flags: postinstall shellexec skipifsilent unchecked

[UninstallRun]
Filename: "{app}\Blatmetro.exe"; Parameters: "--unregister"; Flags: runhidden waituntilterminated skipifdoesntexist; Check: IsRegisteredHere

[Code]

function HasGecko(const Dir: String): Boolean;
begin
  Result :=
    FileExists(Dir + '\firefox.exe') and
    FileExists(Dir + '\application.ini') and
    FileExists(Dir + '\browser\omni.ja') and
    FileExists(Dir + '\xul.dll');
end;

function HasFirefoxIn(const Dir: String): Boolean;
begin
  Result :=
    HasGecko(Dir + '\Mozilla Firefox') or
    HasGecko(Dir + '\Mozilla Firefox ESR') or
    HasGecko(Dir + '\Programs\Mozilla Firefox');
end;

function GeckoInstalled: Boolean;
begin
  Result :=
    HasGecko(ExpandConstant('{app}\runtime')) or
    HasFirefoxIn(ExpandConstant('{commonpf64}')) or
    HasFirefoxIn(ExpandConstant('{commonpf32}')) or
    HasFirefoxIn(ExpandConstant('{localappdata}'));
end;

function GeckoMissing: Boolean;
begin
  Result := not GeckoInstalled;
end;

function IsRegisteredHere: Boolean;
var
  RegisteredIcon: String;
  ExpectedIcon: String;
begin
  Result := False;

  ExpectedIcon :=
    '"' + ExpandConstant('{app}\Blatmetro.exe') + '",0';

  if RegQueryStringValue(
    HKCU,
    'Software\Blatmetro\Gecko\Capabilities',
    'ApplicationIcon',
    RegisteredIcon
  ) then
  begin
    Result := CompareText(RegisteredIcon, ExpectedIcon) = 0;
  end;
end;
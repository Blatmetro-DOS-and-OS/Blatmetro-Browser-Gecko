@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
title Blatmetro Browser - Gecko
echo.
echo  Blatmetro Browser 0.2.2 Alpha
echo  Этот шаг нужен только для отдельной копии Gecko.
echo  Будет загружен официальный Firefox для Windows x64 на русском языке.
echo  Установщик будет проверен и распакован без запуска.
echo  Папка runtime рядом с программой имеет приоритет над установленным Firefox.
echo.
set "unzip=%ProgramFiles%\7-Zip\7z.exe"
if not exist "%unzip%" set "unzip=%ProgramFiles(x86)%\7-Zip\7z.exe"
if not exist "%unzip%" (
  echo Не найден 7-Zip. Установи 7-Zip с https://www.7-zip.org/ или используй установленный Firefox.
  goto fail
)
if exist "runtime" if not exist "runtime\.blatmetro-runtime" (
  echo Папка runtime уже занята. Файлы оставлены на месте.
  goto fail
)
echo  Перед обновлением закрой все окна Blatmetro.
choice /C YN /M "Скачать Gecko с download.mozilla.org? Y - да, N - отмена"
if errorlevel 2 goto cancel
if not errorlevel 1 goto cancel
set "stage=runtime-new-%RANDOM%-%RANDOM%"
if exist "%stage%" goto fail
mkdir "%stage%" || goto fail
set "BM_TEMP_INSTALLER=%CD%\%stage%\FirefoxSetup.exe"
"%SystemRoot%\System32\curl.exe" --fail --location --proto "=https" --proto-redir "=https" --retry 2 -o "%BM_TEMP_INSTALLER%" "https://download.mozilla.org/?product=firefox-latest&os=win64&lang=ru"
if errorlevel 1 goto fail
echo Проверка цифровой подписи Mozilla...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $s=Get-AuthenticodeSignature -LiteralPath $env:BM_TEMP_INSTALLER; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.GetNameInfo('SimpleName',$false) -ne 'Mozilla Corporation') { exit 1 }; exit 0"
if errorlevel 1 (
  echo Windows не подтвердила подпись Mozilla. Распаковка отменена.
  goto fail
)
"%unzip%" x -y "-o%stage%" "%BM_TEMP_INSTALLER%" "core\*"
if errorlevel 1 goto fail
if not exist "%stage%\core\firefox.exe" goto fail
if not exist "%stage%\core\application.ini" goto fail
if not exist "%stage%\core\browser\omni.ja" goto fail
if not exist "%stage%\core\xul.dll" goto fail
echo Blatmetro>"%stage%\core\.blatmetro-runtime"
set "old=runtime-backup-%RANDOM%-%RANDOM%"
if exist "%old%" goto fail
if exist "runtime" (
  ren "runtime" "%old%" || goto fail
  echo Предыдущая версия сохранена в %old%.
)
move "%stage%\core" "runtime" >nul
if errorlevel 1 (
  if exist "%old%" if not exist "runtime" ren "%old%" "runtime"
  goto fail
)
del "%BM_TEMP_INSTALLER%"
rmdir "%stage%"
echo Готово. Запусти Blatmetro.exe.
pause
:cancel
popd
exit /b 0
:fail
echo Подготовить Gecko не удалось. Проверь подключение, место на диске и права записи.
if defined stage echo Временная папка для проверки: %stage%
pause
popd
exit /b 1

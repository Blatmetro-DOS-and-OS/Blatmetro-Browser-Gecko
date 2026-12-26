@echo off
setlocal EnableExtensions
pushd "%~dp0" || exit /b 1
set "GOOS=windows"
set "GOARCH=amd64"
set "CGO_ENABLED=0"
go test -buildvcs=false -count=1 . || goto fail
go build -buildvcs=false -trimpath -ldflags="-s -w -H windowsgui" -o "..\Blatmetro.exe" . || goto fail
echo Blatmetro.exe built.
popd
exit /b 0
:fail
popd
exit /b 1

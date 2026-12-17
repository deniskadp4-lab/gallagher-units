@echo off
rem Gallagher Kitchen Planner - installer. Double-click it on any office PC.
rem It puts a "Gallagher Kitchen Planner" icon on the desktop and in the Start menu,
rem then opens the planner in its own window. Nothing else is changed on the PC.
title Gallagher Kitchen Planner - install
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -LiteralPath '%~f0' -Raw; $i = $s.IndexOf('#' + 'PS-START'); Invoke-Expression $s.Substring($i)"
exit /b

#PS-START
$ErrorActionPreference = 'Stop'
$name = 'Gallagher Kitchen Planner'
$url  = 'https://deniskadp4-lab.github.io/gallagher-units/app/index.html'
$ico  = 'https://deniskadp4-lab.github.io/gallagher-units/app/icons/app.ico'
Add-Type -AssemblyName System.Windows.Forms
function Show-Msg($text, $icon){ [void][System.Windows.Forms.MessageBox]::Show($text, $name, 'OK', $icon) }
try {
  # 1. the browser that runs the planner: Chrome, else Edge (Edge is on every Windows PC)
  $browsers = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
  $exe = $browsers | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) { Show-Msg 'Chrome or Edge was not found on this computer. Install Google Chrome first, then run this again.' 'Error'; exit 1 }

  # 2. the icon (from the planner's site; if there is no internet, the browser's icon is used)
  $dir = Join-Path $env:LOCALAPPDATA 'GallagherPlanner'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $icoFile = Join-Path $dir 'gallagher.ico'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $ico -OutFile $icoFile -UseBasicParsing
  } catch { $icoFile = $exe }

  # 3. shortcuts: desktop + Start menu
  $sh = New-Object -ComObject WScript.Shell
  $places = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('Programs')) ''))
  foreach ($p in $places) {
    $lnk = $sh.CreateShortcut((Join-Path $p "$name.lnk"))
    $lnk.TargetPath = $exe
    $lnk.Arguments = "--app=$url"
    $lnk.IconLocation = "$icoFile,0"
    $lnk.Description = 'Gallagher Kitchens - units catalogue and 3D room planner'
    $lnk.WorkingDirectory = Split-Path $exe
    $lnk.Save()
  }

  # 4. open it once (it saves itself for offline use and updates itself on the next starts)
  Start-Process -FilePath $exe -ArgumentList "--app=$url"
  Show-Msg "Installed.`n`nThe '$name' icon is on the desktop and in the Start menu." 'Information'
} catch {
  Show-Msg ("Sorry, the install did not work:`n" + $_.Exception.Message) 'Error'
  exit 1
}

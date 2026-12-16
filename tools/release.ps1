# Publish a new version of the Gallagher Kitchen Planner to GitHub Pages.
# Every PC with the app installed picks it up by itself the next time the app starts.
#   powershell -ExecutionPolicy Bypass -File tools\release.ps1 "what changed"
param([string]$Message = "Update")
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

# 1. new version number in the service worker (v1.0.7 -> v1.0.8)
$sw = 'app\sw.js'
$text = [IO.File]::ReadAllText((Resolve-Path $sw))
if ($text -notmatch "const VERSION = 'v(\d+)\.(\d+)\.(\d+)';") { throw "VERSION not found in $sw" }
$new = "v$($Matches[1]).$($Matches[2]).$([int]$Matches[3] + 1)"
$text = $text -replace "const VERSION = 'v\d+\.\d+\.\d+';", "const VERSION = '$new';"
[IO.File]::WriteAllText((Resolve-Path $sw), $text)

# 2. commit and push
git add -A
git commit -m "$new - $Message"
git push
Write-Host "Published $new"

# RA: Install beside official Orca and reopen only the RA installation.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($env:OS -ne 'Windows_NT') {
    throw 'This installer requires Windows.'
}
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    throw 'GitHub CLI (gh) must be installed and authenticated.'
}

$tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ('orca-ra-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempDir | Out-Null
# RA: Download only this fork's versioned installer.
gh release download ra-latest -R rudrakshagrwal-maker/orca -p 'Orca-RA-Setup-*.exe' -D $tempDir
if ($LASTEXITCODE -ne 0) {
    throw "Installer download failed with exit code $LASTEXITCODE."
}
$installers = @(Get-ChildItem -LiteralPath $tempDir -Filter 'Orca-RA-Setup-*.exe' -File)
if ($installers.Count -ne 1 -or $installers[0].Length -eq 0) {
    throw 'Expected one non-empty Orca installer in the release.'
}

# RA: Stop only this fork and install beside official Orca.
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\Orca-RA'
$appPath = Join-Path $installDir 'Orca.exe'
Get-Process -Name Orca -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $appPath } |
    Stop-Process -Force -ErrorAction Stop
$installer = Start-Process -FilePath $installers[0].FullName -ArgumentList "/S /currentuser /D=$installDir" -WindowStyle Hidden -Wait -PassThru
if ($installer.ExitCode -ne 0) {
    throw "Orca installer failed with exit code $($installer.ExitCode)."
}
if (-not (Test-Path -LiteralPath $appPath -PathType Leaf)) {
    throw "Orca executable was not installed at $appPath."
}

$shell = New-Object -ComObject WScript.Shell
# RA: expose the native CLI and Git Bash shim for this user, with no admin or agent-config edits.
$binDir = Join-Path $installDir 'resources\bin'
if (-not (Test-Path -LiteralPath (Join-Path $binDir 'orca.exe') -PathType Leaf)) {
    throw "Orca CLI was not installed in $binDir."
}
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$pathEntries = @($userPath -split ';' | Where-Object { $_ })
if (-not ($pathEntries | Where-Object { [Environment]::ExpandEnvironmentVariables($_).Trim().Trim('"').TrimEnd('\') -ieq $binDir.TrimEnd('\') })) {
    [Environment]::SetEnvironmentVariable('Path', (($pathEntries + $binDir) -join ';'), 'User')
}
# RA: the app reopened below must also inherit the new CLI path immediately.
if (-not (($env:Path -split ';') | Where-Object { $_.Trim().Trim('"').TrimEnd('\') -ieq $binDir.TrimEnd('\') })) {
    $env:Path = $env:Path.TrimEnd(';') + ';' + $binDir
}

$shortcutFolders = @(
    [Environment]::GetFolderPath('Programs'),
    [Environment]::GetFolderPath('DesktopDirectory')
)
foreach ($folder in $shortcutFolders) {
    $shortcutPath = Join-Path $folder 'Orca RA.lnk'
    $shortcut = $shell.CreateShortcut($shortcutPath)
    if ($shortcut.TargetPath -and $shortcut.TargetPath -ne $appPath) {
        throw "Refusing to overwrite another installation's shortcut: $shortcutPath"
    }
    $shortcut.TargetPath = $appPath
    $shortcut.WorkingDirectory = $installDir
    $shortcut.IconLocation = "$appPath,0"
    $shortcut.Save()
}

Write-Host "Orca RA installed at $appPath"
Start-Process -FilePath $appPath

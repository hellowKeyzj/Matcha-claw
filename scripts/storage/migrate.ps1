# Run as the same Windows user who uses MatchaClaw; no elevation or process termination.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$DataRoot,

    [ValidateNotNullOrEmpty()]
    [string]$InstallDirectory,

    [ValidateNotNullOrEmpty()]
    [string]$BootstrapDirectory
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

try {
    if (-not $PSBoundParameters.ContainsKey('InstallDirectory')) {
        $InstallDirectory = Join-Path $PSScriptRoot '..\..'
    }
    if (-not $PSBoundParameters.ContainsKey('BootstrapDirectory')) {
        $BootstrapDirectory = Join-Path $env:APPDATA 'matchaclaw'
    }
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        throw 'Windows is required.'
    }
    foreach ($path in @($DataRoot, $InstallDirectory, $BootstrapDirectory)) {
        if ($path -notmatch '^[A-Za-z]:[\\/]') {
            throw 'All paths must be absolute local Windows paths.'
        }
    }
    $install = [IO.Path]::GetFullPath($InstallDirectory)
    $resources = Join-Path $install 'resources'
    $bun = Join-Path $resources 'bin\bun.exe'
    $entry = Join-Path $resources 'storage\relocate.cjs'
    foreach ($file in @($bun, $entry)) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
            throw 'Use the newly installed MatchaClaw version containing the offline relocation command.'
        }
        if (((Get-Item -LiteralPath $file -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw 'The installed relocation command must not be redirected.'
        }
    }
    # Never inherit an untrusted working directory or let Bun load a neighbouring project config.
    Push-Location -LiteralPath $resources
    try {
        & $bun --no-env-file $entry --root ([IO.Path]::GetFullPath($DataRoot)) --bootstrap ([IO.Path]::GetFullPath($BootstrapDirectory)) --resources $resources
        $result = $LASTEXITCODE
    }
    finally {
        Pop-Location
    }
    exit $result
}
catch {
    [Console]::Error.WriteLine('Storage relocation could not start. Check the installation, absolute paths, and same-user permissions. No source data was removed.')
    exit 1
}

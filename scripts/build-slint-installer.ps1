param(
    [string]$OutputDirectory = "artifacts",
    [string]$SigningThumbprint = $env:ETHRA_SIGNING_THUMBPRINT
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$workspaceManifest = Get-Content -LiteralPath (Join-Path $repoRoot "Cargo.toml") -Raw
$versionMatch = [regex]::Match($workspaceManifest, '(?ms)^\[workspace\.package\]\s*.*?^version\s*=\s*"(?<version>\d+\.\d+\.\d+)"')
if (-not $versionMatch.Success) {
    throw "Could not read the Rust workspace package version from Cargo.toml."
}
$Version = $versionMatch.Groups["version"].Value
$exe = Join-Path $repoRoot "target\release\ethra-app.exe"
$overlay = Join-Path $repoRoot "target\release\ethra-overlay.exe"
$icon = Join-Path $repoRoot "installer\assets\bloom.ico"
$script = Join-Path $repoRoot "installer\bloom-slint.nsi"
$outputRoot = Join-Path $repoRoot $OutputDirectory
$outputFile = Join-Path $outputRoot "Ethra_$($Version)_x64-setup.exe"

if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {
    throw "Missing release binary: $exe. Build ethra-app with --release first."
}
if (-not (Test-Path -LiteralPath $overlay -PathType Leaf)) {
    throw "Missing release binary: $overlay. Build ethra-overlay with --release first."
}
if (-not (Test-Path -LiteralPath $icon -PathType Leaf)) {
    throw "Missing installer icon: $icon"
}
$makensis = Get-Command makensis -ErrorAction SilentlyContinue
$makensisPath = if ($makensis) { $makensis.Source } else { $null }
if (-not $makensis) {
    $candidatePaths = @(
        "${env:ProgramFiles(x86)}\NSIS\makensis.exe",
        "$env:ProgramFiles\NSIS\makensis.exe",
        "$env:LOCALAPPDATA\Programs\NSIS\makensis.exe"
    )
    $candidate = $candidatePaths | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
    if ($candidate) {
        $makensisPath = $candidate
    }
}
if (-not $makensisPath) {
    throw "makensis was not found. Install NSIS and ensure makensis.exe is on PATH."
}

New-Item -ItemType Directory -Path $outputRoot -Force | Out-Null
$identityArgs = @()
if ($SigningThumbprint) {
    $package = & (Join-Path $PSScriptRoot "build-ethra-identity.ps1") -Version $Version -SigningThumbprint $SigningThumbprint
    $identityArgs += "/DIDENTITY_PACKAGE=$package"
} else {
    Write-Warning "Building without a signed identity package. Windows notification access will be unavailable."
}
& $makensisPath "/DAPP_VERSION=$Version" "/DAPP_EXE=$exe" "/DOVERLAY_EXE=$overlay" "/DAPP_ICON=$icon" "/DOUTPUT_FILE=$outputFile" @identityArgs $script
if ($LASTEXITCODE -ne 0) {
    throw "NSIS failed with exit code $LASTEXITCODE"
}

$hash = Get-FileHash -LiteralPath $outputFile -Algorithm SHA256
$hashPath = "$outputFile.sha256"
"$($hash.Hash.ToLowerInvariant()) *$(Split-Path -Leaf $outputFile)" | Set-Content -LiteralPath $hashPath -Encoding ascii
Write-Output "Installer: $outputFile"
Write-Output "SHA-256: $hashPath"

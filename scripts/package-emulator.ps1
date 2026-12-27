# Run locally from this repository. This script never starts the helper or deploys a file.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root 'assets/downloads/PlayPark-Emulator-Windows.zip'
$files = [ordered]@{
    'PlayPark-Emulator-30min.cmd' = 'scripts/PlayPark-Emulator-30min.cmd'
    'README.txt'                 = 'docs/emulator-windows.txt'
    'scripts/admin-emulator.mjs' = 'scripts/admin-emulator.mjs'
    'scripts/admin-device.mjs'   = 'scripts/admin-device.mjs'
}
$utf8 = [System.Text.UTF8Encoding]::new($false,$true)
function Get-ContentHash([byte[]]$Bytes) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { return [System.BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
$forbidden = '(?i)(?:[a-z]:[\\/](?:dev|users|projects|work)[\\/]|-----BEGIN [A-Z ]*PRIVATE KEY|@(?:gmail|playpark)[.]|AIza[A-Za-z0-9_-]{30,}|gh[pousr]_[0-9a-zA-Z]{30,}|ya29[.]|Bearer\s+\S+|https?://[^\s"''/]+:[^\s"''/]+@|(?:access_token|refresh_token|api_key|private_key|client_secret)\s*[:=])'
$digests = @{}
$payload = [System.IO.MemoryStream]::new()
$zip = [System.IO.Compression.ZipArchive]::new($payload,[System.IO.Compression.ZipArchiveMode]::Create,$true)
try {
    foreach ($name in $files.Keys) {
        $source = Get-Item -LiteralPath (Join-Path $root $files[$name])
        if ($source.Length -gt 32768 -or ($source.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) { throw "Unexpected file $name" }
        $bytes = [System.IO.File]::ReadAllBytes($source.FullName)
        $text = $utf8.GetString($bytes)
        if ($text -match $forbidden) { throw "Sensitive value suspected in $name" }
        if ($name.EndsWith('.cmd') -or $name.EndsWith('.txt')) {
            $bytes = $utf8.GetBytes(($text -replace "\r?\n", [Environment]::NewLine))
        }
        $digests[$name] = Get-ContentHash $bytes
        $entry = $zip.CreateEntry($name)
        $entry.LastWriteTime = [DateTimeOffset]::new(2026,12,26,0,0,0,[TimeSpan]::Zero)
        $dest = $entry.Open()
        try { $dest.Write($bytes,0,$bytes.Length) } finally { $dest.Dispose() }
    }
} finally { $zip.Dispose() }
$payload.Position = 0
$archive = [System.IO.Compression.ZipArchive]::new($payload,[System.IO.Compression.ZipArchiveMode]::Read,$true)
try {
    if ($archive.Entries.Count -ne $files.Count) { throw 'Unexpected ZIP entries' }
    foreach ($name in $files.Keys) {
        $entry = $archive.GetEntry($name)
        if (!$entry) { throw "Missing file $name" }
        $stream = $entry.Open()
        $copy = [System.IO.MemoryStream]::new()
        try {
            $stream.CopyTo($copy)
            if ((Get-ContentHash $copy.ToArray()) -ne $digests[$name]) { throw "ZIP content mismatch $name" }
        } finally { $stream.Dispose(); $copy.Dispose() }
    }
} finally { $archive.Dispose() }
$bytes = $payload.ToArray()
$payload.Dispose()
$hash = Get-ContentHash $bytes
[System.IO.Directory]::CreateDirectory((Split-Path -Parent $target)) | Out-Null
if (Test-Path -LiteralPath $target) {
    if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $hash) {
        throw 'A different release exists. Preserve that archive before creating a new release.'
    }
} else {
    $out = [System.IO.File]::Open($target,[System.IO.FileMode]::CreateNew)
    try { $out.Write($bytes,0,$bytes.Length) } finally { $out.Dispose() }
}
if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $hash) { throw 'Saved ZIP did not match the verified archive' }
[pscustomobject]@{ File = Split-Path -Leaf $target; Bytes = $bytes.Length; Entries = $files.Count; SHA256 = $hash } | Format-List

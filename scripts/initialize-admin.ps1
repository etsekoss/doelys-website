# Initialize local administrator encryption without printing the key or overwriting a file.
$ErrorActionPreference = 'Stop'
$keyPath = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../backend/.env.admin'))
if (Test-Path -LiteralPath $keyPath) {
    throw 'The administrator environment already exists. It has not been changed.'
}
$keyBytes = New-Object byte[] 32
$generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $generator.GetBytes($keyBytes) } finally { $generator.Dispose() }
$encodedKey = [Convert]::ToBase64String($keyBytes).Replace('+', '-').Replace('/', '_')
$fileBytes = [System.Text.Encoding]::UTF8.GetBytes("ADMIN_ENCRYPTION_KEY=$encodedKey`n")
$stream = [System.IO.File]::Open($keyPath, [System.IO.FileMode]::CreateNew)
try { $stream.Write($fileBytes, 0, $fileBytes.Length) } finally { $stream.Dispose() }
Write-Output 'Local administrator encryption initialized. Keep backend/.env.admin private and backed up.'

# Run local browser tests with temporary accounts; no fixture credentials are printed.
param([string[]]$PlaywrightArgs = @(), [switch]$CleanupOnly)
$ErrorActionPreference = 'Stop'
$workspacePath = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$fixtureDirectory = Join-Path $workspacePath '.cache/admin-tests'
[System.IO.Directory]::CreateDirectory($fixtureDirectory) | Out-Null
$fixtureFile = Join-Path $fixtureDirectory 'accounts.json'
if ((Test-Path -LiteralPath $fixtureFile) -and -not $CleanupOnly) {
    throw 'A previous private fixture manifest exists. Run this script with -CleanupOnly first.'
}
$screenshotDirectory = Join-Path $fixtureDirectory 'screenshots'
[System.IO.Directory]::CreateDirectory($screenshotDirectory) | Out-Null
$resultDirectory = Join-Path $fixtureDirectory 'results'
[System.IO.Directory]::CreateDirectory($resultDirectory) | Out-Null
$testSupport = Join-Path $workspacePath 'backend/tests'
$testExitCode = 1
try {
    if ($CleanupOnly) {
        $testExitCode = 0
    } else {
        $fixtureJson = & docker compose run --rm --no-deps -e DOELYS_ALLOW_LOCAL_TEST_ACCOUNTS=1 -e PYTHONPATH=/app --volume "${testSupport}:/test-support:ro" --entrypoint python api /test-support/admin_browser_accounts.py
        if ($LASTEXITCODE -ne 0) { throw 'Could not create temporary browser accounts.' }
        [System.IO.File]::WriteAllText($fixtureFile, ($fixtureJson -join "`n"), [System.Text.UTF8Encoding]::new($false))
        & docker compose run --rm --no-deps --build -e ADMIN_E2E_CREDENTIALS=/test-fixtures/accounts.json -e ADMIN_REVIEW_DIRECTORY=/review --volume "${fixtureDirectory}:/test-fixtures:ro" --volume "${screenshotDirectory}:/review" --volume "${resultDirectory}:/test-results" e2e --workers=3 --output=/test-results @PlaywrightArgs
        $testExitCode = $LASTEXITCODE
    }
} finally {
    if (Test-Path -LiteralPath $fixtureFile) {
        # The cleanup also removes the captured test emails: "doelys" is the project name set in compose.yaml.
        & docker compose run --rm --no-deps -e DOELYS_ALLOW_LOCAL_TEST_ACCOUNTS=1 -e PYTHONPATH=/app -e MAIL_CAPTURE_DIR=/mail-capture --volume "${testSupport}:/test-support:ro" --volume "${fixtureDirectory}:/test-fixtures:ro" --volume "doelys_mail-capture:/mail-capture" --entrypoint python api /test-support/admin_browser_accounts.py /test-fixtures/accounts.json
        if ($LASTEXITCODE -ne 0) {
            throw 'Temporary account cleanup failed. Keep the private fixture manifest for cleanup.'
        }
        Remove-Item -LiteralPath $fixtureFile
    }
}
exit $testExitCode

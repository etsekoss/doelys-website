# Run the browser tests on a disposable stack (compose.test.yaml), separate from development: its own
# database, files, captured emails and networks without Internet access. No fixture credentials are
# printed, and the stack is removed after each run, whatever the result.
param([string[]]$PlaywrightArgs = @(), [switch]$CleanupOnly)
$ErrorActionPreference = 'Stop'
$workspacePath = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
# Fixed on purpose: the development project, with its data, is "doelys".
$testProject = 'doelys-test'
$composeArguments = @(
    '--project-name', $testProject,
    '--file', (Join-Path $workspacePath 'compose.yaml'),
    '--file', (Join-Path $workspacePath 'compose.test.yaml')
)
$fixtureDirectory = Join-Path $workspacePath '.cache/admin-tests'
$fixtureFile = Join-Path $fixtureDirectory 'accounts.json'
$screenshotDirectory = Join-Path $fixtureDirectory 'screenshots'
$resultDirectory = Join-Path $fixtureDirectory 'results'
$testSupport = Join-Path $workspacePath 'backend/tests'

function Invoke-TestCompose {
    & docker compose @composeArguments @args
}

# Refuses before any removal unless the project is the test stack, on this machine's Docker engine,
# and every volume it would delete carries the test label of compose.test.yaml.
function Assert-DisposableStack([string]$Project) {
    $engine = if ($env:DOCKER_HOST) { $env:DOCKER_HOST } else { & docker context inspect --format '{{.Endpoints.docker.Host}}' }
    if ($engine -notmatch '^(npipe|unix)://') {
        throw "Refusing to remove containers or volumes on a Docker engine that is not local: $engine"
    }
    $unmarked = @(& docker volume ls --quiet --filter "label=com.docker.compose.project=$Project" | Where-Object {
        (& docker volume inspect --format '{{ index .Labels "org.doelys.environment" }}' $_) -cne 'test'
    })
    if ($Project -cne 'doelys-test' -or $unmarked.Count -gt 0) {
        throw "Refusing to remove project '$Project': only the test stack is removed. Unmarked volumes: $($unmarked -join ', ')"
    }
}

function Remove-TestStack {
    Assert-DisposableStack $testProject
    Invoke-TestCompose --profile test down --volumes --remove-orphans --timeout 5
    if ($LASTEXITCODE -ne 0) { throw 'Could not remove the test stack. Run this script again with -CleanupOnly.' }
}

# A new administrator encryption key for each run: the development key is never used.
$keyBytes = [byte[]]::new(32)
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($keyBytes)
$env:DOELYS_TEST_ADMIN_KEY = [Convert]::ToBase64String($keyBytes).Replace('+', '-').Replace('/', '_')
foreach ($directory in $fixtureDirectory, $screenshotDirectory, $resultDirectory) {
    [System.IO.Directory]::CreateDirectory($directory) | Out-Null
}
$testExitCode = 1
try {
    # Also the recovery after an interrupted run: whatever a previous run left goes first.
    Remove-TestStack
    if (Test-Path -LiteralPath $fixtureFile) { Remove-Item -LiteralPath $fixtureFile }
    if ($CleanupOnly) {
        $testExitCode = 0
    } else {
        if (-not (& docker volume ls --quiet --filter 'name=^doelys_clamav-signatures$')) {
            throw 'Scanner signatures are missing: run "docker compose up -d clamav" once, then wait until it is healthy.'
        }
        Invoke-TestCompose up --detach --build --wait --wait-timeout 600
        if ($LASTEXITCODE -ne 0) { throw 'The test stack did not start.' }
        $fixtureJson = Invoke-TestCompose run --rm --no-deps -e DOELYS_ALLOW_LOCAL_TEST_ACCOUNTS=1 -e PYTHONPATH=/app --volume "${testSupport}:/test-support:ro" --entrypoint python api /test-support/admin_browser_accounts.py
        if ($LASTEXITCODE -ne 0) { throw 'Could not create temporary browser accounts.' }
        [System.IO.File]::WriteAllText($fixtureFile, ($fixtureJson -join "`n"), [System.Text.UTF8Encoding]::new($false))
        Invoke-TestCompose run --rm --no-deps --build -e ADMIN_E2E_CREDENTIALS=/test-fixtures/accounts.json -e ADMIN_REVIEW_DIRECTORY=/review --volume "${fixtureDirectory}:/test-fixtures:ro" --volume "${screenshotDirectory}:/review" --volume "${resultDirectory}:/test-results" e2e --workers=3 --output=/test-results @PlaywrightArgs
        $testExitCode = $LASTEXITCODE
    }
} finally {
    if (Test-Path -LiteralPath $fixtureFile) { Remove-Item -LiteralPath $fixtureFile }
    if (-not $CleanupOnly) { Remove-TestStack }
    Remove-Item Env:DOELYS_TEST_ADMIN_KEY -ErrorAction SilentlyContinue
}
exit $testExitCode

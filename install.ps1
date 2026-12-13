# Installs the orch CLI on Windows (PowerShell).
#
#   .\install.ps1                                         from a checkout of the Orch Studio repository
#   $env:ORCH_KIT_INDEX="<registry>"; $env:ORCH_KIT_PIP="orch-studio==1.0.0"; .\install.ps1   from the GitLab registry
#
# Uses pipx when available (isolated, the recommended way); otherwise pip --user.
$ErrorActionPreference = "Stop"

$spec = if ($env:ORCH_KIT_PIP) { $env:ORCH_KIT_PIP } else { $PSScriptRoot }
$indexArgs = if ($env:ORCH_KIT_INDEX) { @("--index-url", $env:ORCH_KIT_INDEX) } else { @() }

# The first Python 3.10+ found: python, py -3 or python3. Override with ORCH_PYTHON.
$candidates = @()
if ($env:ORCH_PYTHON) { $candidates += ,@($env:ORCH_PYTHON -split " ") }
$candidates += ,@("python"); $candidates += ,@("py", "-3"); $candidates += ,@("python3")
$py = $null
foreach ($c in $candidates) {
    if (-not (Get-Command $c[0] -ErrorAction SilentlyContinue)) { continue }
    $rest = @($c | Select-Object -Skip 1)
    & $c[0] @rest -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
    if ($LASTEXITCODE -eq 0) { $py = $c; break }
}
if (-not $py) { throw "Python 3.10+ is required (tried python, py -3 and python3; set ORCH_PYTHON to choose)" }
$pyArgs = @($py | Select-Object -Skip 1)
Write-Host "using $(& $py[0] @pyArgs --version) ($($py -join ' '))"

# A build folder left by an earlier install keeps old files in the package (setuptools skips files it thinks are fresh).
if (-not $env:ORCH_KIT_PIP) {
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $PSScriptRoot "build")
    Get-ChildItem -Directory (Join-Path $PSScriptRoot "scripts") -Filter "*.egg-info" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
}

# 2.0.0: sdd-kit became Orch Studio. The old package (and its sdd command) goes first.
if (Get-Command pipx -ErrorAction SilentlyContinue) { pipx uninstall sdd-kit 2>$null | Out-Null }
& $py[0] @pyArgs -m pip uninstall -y sdd-kit 2>$null | Out-Null

if (Get-Command pipx -ErrorAction SilentlyContinue) {
    pipx install --force @indexArgs $spec
    pipx ensurepath | Out-Null
} else {
    & $py[0] @pyArgs -m pip install --user --upgrade --force-reinstall --no-deps --no-warn-script-location @indexArgs $spec
    if ($LASTEXITCODE -ne 0) { throw "pip install failed" }
    $scripts = & $py[0] @pyArgs -c "import sysconfig; print(sysconfig.get_path('scripts', 'nt_user'))"
    # Put the folder of orch.exe on the user PATH (no admin needed) and on this session's PATH.
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if (-not (($userPath -split ";") -contains $scripts)) {
        $newPath = if ($userPath) { "$userPath;$scripts" } else { $scripts }
        [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
        Write-Host "added $scripts to your user PATH; reopen other terminals, your editor and Claude Code"
    }
    if (-not (($env:Path -split ";") -contains $scripts)) { $env:Path = "$env:Path;$scripts" }
}

$orch = Get-Command orch -ErrorAction SilentlyContinue
if (-not $orch) { throw "orch was installed but is not on PATH; open a new terminal and run: orch --version" }
# The orch-studio mod of Claude Code (the flow inside the terminal session). Skip with ORCH_NO_MOD=1.
if (-not $env:ORCH_NO_MOD -and (Get-Command claude -ErrorAction SilentlyContinue)) {
    & $orch.Source mod install
    if ($LASTEXITCODE -ne 0) { Write-Host "orch-studio mod not installed; try later: orch mod install" }
}
# The person and this terminal: every record orch writes is attributed to them (orch whoami shows them).
Push-Location $HOME   # inside the Orch Studio checkout it would join its .orch/team.json as if it were a project
& $orch.Source whoami --setup
if ($LASTEXITCODE -ne 0) { Write-Host "person not recorded; run later: orch whoami --setup" }
Pop-Location

Write-Host "done: $(& $orch.Source --version)"
# orch doctor, once, before anything else: until it passes, orch runs no command (this machine here; each
# repository is checked by orch init).
Push-Location $HOME
& $orch.Source doctor --fix
if ($LASTEXITCODE -ne 0) { Write-Host "orch doctor has pending items: fix them and run orch doctor" }
Pop-Location
Write-Host "next: inside a repository, orch init --claude (or orch init --update-files)"

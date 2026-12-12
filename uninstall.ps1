# Removes the orch CLI from this machine (Windows PowerShell): the package (pipx or pip --user) and, when the folder
# of orch.exe holds no other program, its entry on the user PATH that install.ps1 added.
# Repositories keep their own .orch/, .claude/, tasks/, AGENTS.md and CLAUDE.md: they belong to each project.
#
#   powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
$ErrorActionPreference = "Stop"

if (Get-Command orch -ErrorAction SilentlyContinue) { try { orch mod uninstall } catch { } }

if ((Get-Command pipx -ErrorAction SilentlyContinue) -and ((pipx list --short) -match "^orch-studio ")) {
    pipx uninstall orch-studio
    Write-Host "done: orch-studio removed (pipx)"
    exit 0
}

# The first Python where orch-studio is installed: ORCH_PYTHON, python, py -3 or python3.
$candidates = @()
if ($env:ORCH_PYTHON) { $candidates += ,@($env:ORCH_PYTHON -split " ") }
$candidates += ,@("python"); $candidates += ,@("py", "-3"); $candidates += ,@("python3")
foreach ($c in $candidates) {
    if (-not (Get-Command $c[0] -ErrorAction SilentlyContinue)) { continue }
    $rest = @($c | Select-Object -Skip 1)
    & $c[0] @rest -m pip show orch-studio *> $null
    if ($LASTEXITCODE -ne 0) { continue }

    $scripts = & $c[0] @rest -c "import sysconfig; print(sysconfig.get_path('scripts', 'nt_user'))"
    & $c[0] @rest -m pip uninstall -y orch-studio
    if ($LASTEXITCODE -ne 0) { throw "pip uninstall failed" }

    # Take the folder off the user PATH only when nothing else lives there.
    $others = @(Get-ChildItem -Path $scripts -Filter *.exe -ErrorAction SilentlyContinue)
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($others.Count -eq 0 -and (($userPath -split ";") -contains $scripts)) {
        $kept = ($userPath -split ";" | Where-Object { $_ -and $_ -ne $scripts }) -join ";"
        [Environment]::SetEnvironmentVariable("Path", $kept, "User")
        Write-Host "removed $scripts from your user PATH"
    }
    Write-Host "done: orch-studio removed (pip, $($c -join ' '))"
    exit 0
}

throw "orch-studio is not installed"

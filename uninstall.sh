#!/usr/bin/env sh
# Removes the orch CLI from this machine: shell completion first, then the package (pipx or pip --user).
# Repositories keep their own .orch/, .claude/, tasks/, AGENTS.md and CLAUDE.md: they belong to each project.
set -eu

if command -v orch >/dev/null 2>&1; then
  for shell in bash zsh fish; do orch completion "$shell" --uninstall || true; done
  [ "$(uname -s)" = "Darwin" ] && { orch app uninstall || true; }
  orch mod uninstall || true
fi

if command -v pipx >/dev/null 2>&1 && pipx list --short 2>/dev/null | grep -q '^orch-studio '; then
  pipx uninstall orch-studio
  echo "done: orch-studio removed (pipx)"
  exit 0
fi

# The first Python 3.10+ found: python3, python or the Windows launcher (py -3). Override with ORCH_PYTHON.
for candidate in ${ORCH_PYTHON:-} python3 python "py -3"; do
  # shellcheck disable=SC2086
  if command -v ${candidate%% *} >/dev/null 2>&1 && $candidate -m pip show orch-studio >/dev/null 2>&1; then
    $candidate -m pip uninstall -y orch-studio
    echo "done: orch-studio removed (pip, $candidate)"
    exit 0
  fi
done

echo "orch-studio is not installed" >&2
exit 1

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

# When ORCH_PYTHON is set (install.sh tests, or the user pinned an interpreter), only that Python counts.
if [ -n "${ORCH_PYTHON:-}" ]; then
  # shellcheck disable=SC2086
  if $ORCH_PYTHON -m pip show orch-studio >/dev/null 2>&1; then
    $ORCH_PYTHON -m pip uninstall -y orch-studio
    echo "done: orch-studio removed (pip, $ORCH_PYTHON)"
    exit 0
  fi
  echo "orch-studio is not installed" >&2
  exit 1
fi

# The first Python 3.11+ found: python3, python or the Windows launcher (py -3).
for candidate in python3 python "py -3"; do
  # shellcheck disable=SC2086
  if command -v ${candidate%% *} >/dev/null 2>&1 && $candidate -m pip show orch-studio >/dev/null 2>&1; then
    $candidate -m pip uninstall -y orch-studio
    echo "done: orch-studio removed (pip, $candidate)"
    exit 0
  fi
done

echo "orch-studio is not installed" >&2
exit 1

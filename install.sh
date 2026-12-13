#!/usr/bin/env sh
# Installs the orch CLI, enables shell completion and, on macOS, installs the Orch Studio app.
#
#   ./install.sh                     from a checkout of the Orch Studio repository
#   ORCH_KIT_INDEX=<registry> ORCH_KIT_PIP=orch-studio==1.0.0 ./install.sh     from the GitLab package registry
#
# Uses pipx when available (isolated, the recommended way); otherwise pip --user.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
SPEC=${ORCH_KIT_PIP:-$HERE}
INDEX_ARGS=""
[ -n "${ORCH_KIT_INDEX:-}" ] && INDEX_ARGS="--index-url $ORCH_KIT_INDEX"

# The first Python 3.11+ found: python3, python or the Windows launcher (py -3). Override with ORCH_PYTHON.
PY=""
for candidate in ${ORCH_PYTHON:-} python3 python "py -3"; do
  # shellcheck disable=SC2086
  if command -v ${candidate%% *} >/dev/null 2>&1 \
     && $candidate -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
    PY=$candidate
    break
  fi
done
[ -n "$PY" ] || { echo "Python 3.11+ is required (tried python3, python and py -3; set ORCH_PYTHON to choose)" >&2; exit 1; }
echo "using $($PY --version) ($PY)"

# Orch Studio is the source of every project's skills: a skill changed here without a release would reach no project
# (orch init --update-files refuses it). Release them all at once, as one decision, before the package is built.
if [ -z "${ORCH_KIT_PIP:-}" ] && [ -f "$HERE/.orch/skills.lock.json" ] \
   && ! (cd "$HERE" && ORCH_NO_INDEX=1 $PY scripts/orch.py skills check >/dev/null 2>&1); then
  if [ -t 0 ]; then
    (cd "$HERE" && ORCH_NO_INDEX=1 $PY scripts/orch.py skills release) \
      || echo "skills not released: projects keep their current skills until you run 'orch skills release' here" >&2
  else
    echo "Orch Studio has skills changed without a release: run 'orch skills release' in $HERE" >&2
  fi
fi

# 2.0.0: sdd-kit became Orch Studio. The old package (and its sdd command) goes; the app, the mod and the
# completion of sdd go with orch app install, orch mod install and orch completion below.
if command -v pipx >/dev/null 2>&1 && pipx list --short 2>/dev/null | grep -q '^sdd-kit '; then pipx uninstall sdd-kit || true; fi
$PY -m pip uninstall -y sdd-kit >/dev/null 2>&1 || true

# A build/ left by an earlier install keeps old files in the package (setuptools skips files it thinks are fresh).
[ -z "${ORCH_KIT_PIP:-}" ] && rm -rf "$HERE/build" "$HERE"/scripts/*.egg-info

if command -v pipx >/dev/null; then
  # shellcheck disable=SC2086
  pipx install --force $INDEX_ARGS "$SPEC"
else
  # shellcheck disable=SC2086
  $PY -m pip install --user --upgrade --force-reinstall $INDEX_ARGS "$SPEC"
  case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) echo "add ~/.local/bin to your PATH" >&2 ;;
  esac
fi

SHELL_NAME=$(basename "${SHELL:-bash}")
case "$SHELL_NAME" in
  bash|zsh|fish) "${HOME}/.local/bin/orch" completion "$SHELL_NAME" --install 2>/dev/null \
                   || orch completion "$SHELL_NAME" --install ;;
  *) echo "completion: run 'orch completion bash|zsh|fish' and load it in your shell" ;;
esac

# Where updates come from, for Orch Studio's update button: this checkout, or the package registry.
ORCH_BIN="${HOME}/.local/bin/orch"; [ -x "$ORCH_BIN" ] || ORCH_BIN=orch
if [ -n "${ORCH_KIT_PIP:-}" ] && [ -n "${ORCH_KIT_INDEX:-}" ]; then
  "$ORCH_BIN" update --record index --index "$ORCH_KIT_INDEX" --spec "$ORCH_KIT_PIP" || true
else
  "$ORCH_BIN" update --record checkout --path "$HERE" || true
fi

# macOS: the Orch Studio app (Applications folder of the user) around orch serve. Skip with ORCH_NO_APP=1.
if [ "$(uname -s)" = "Darwin" ] && [ -z "${ORCH_NO_APP:-}" ]; then
  "${HOME}/.local/bin/orch" app install 2>/dev/null || orch app install \
    || echo "Orch Studio app not installed; try later: orch app install" >&2
fi

# The orch-studio mod of Claude Code (the flow inside the terminal session). Skip with ORCH_NO_MOD=1.
if [ -z "${ORCH_NO_MOD:-}" ] && command -v claude >/dev/null 2>&1; then
  "$ORCH_BIN" mod install || echo "orch-studio mod not installed; try later: orch mod install" >&2
fi

# The developer and this terminal: every record orch writes is attributed to them (orch whoami shows them).
# From $HOME: inside the Orch Studio checkout it would join its .orch/team.json as if it were a project.
(cd "$HOME" && "$ORCH_BIN" whoami --setup) || echo "developer not recorded; run later: orch whoami --setup" >&2

# orch doctor, once, before anything else: until it passes, orch runs no command. Here it checks this machine
# (Python, git and its user, Claude Code, the mod) and fixes what it can; each repository is checked by orch init.
(cd "$HOME" && "$ORCH_BIN" doctor --fix) || echo "orch doctor has pending items: fix them and run orch doctor" >&2

echo "done: $(orch --version 2>/dev/null || "${HOME}/.local/bin/orch" --version)"

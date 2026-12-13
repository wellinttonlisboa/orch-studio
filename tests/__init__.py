"""Tests never touch the developer's own orch folder (~/.config/orch): identity.json, projects and the app live in a
throwaway folder for the whole run, unless a test points ORCH_HOME somewhere else."""

import os
import tempfile

os.environ["ORCH_HOME"] = tempfile.mkdtemp(prefix="orch-home-")
os.environ["ORCH_NO_MOD"] = "1"  # orch init --update-files leaves the Claude Code of the machine alone

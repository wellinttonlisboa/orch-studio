"""Where each file of a card lives, inside <repo>/specs/<card>/.

The card folder shows what developers read and review (the documents, the source the card came from and the
evidence of validation). What the engine keeps for itself (journals, the lock, test runs, code scans and the
trace matrix) sits in the hidden folder .state/ inside the card (not .orch/, which marks the repository root), so it does not crowd the folder.
"""
from __future__ import annotations

CARDS_DIR = "specs"                       # <repo>/specs/<card>/

CONTROL_DIR = ".state"
EVENTS = f"{CONTROL_DIR}/events.jsonl"        # what happened to the card (orch event, approvals, answers)
JOURNAL = f"{CONTROL_DIR}/workflow.jsonl"     # what the engine ran (orch run)
LOCK = f"{CONTROL_DIR}/workflow.lock"         # who is running the card now
ROLLOUT = f"{CONTROL_DIR}/rollout.jsonl"      # deploys and validations made by developers
TEST_RUNS = f"{CONTROL_DIR}/test-runs"        # one JSON per orch test-run
CODE_SCANS = f"{CONTROL_DIR}/code-scans"      # one JSON per orch code-scan
TRACE = f"{CONTROL_DIR}/trace.md"             # coverage matrix written by orch trace

SOURCE_DIR = "source"                         # what the card came from, when the tracker cannot give it
SOURCE_TEXT = f"{SOURCE_DIR}/card.md"         # the original text, as the developer wrote or pasted it
ATTACHMENTS = f"{SOURCE_DIR}/attachments"     # files given with the card

EVIDENCE = "evidence"
PROMPTS = "prompts"

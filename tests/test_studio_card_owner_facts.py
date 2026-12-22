"""Board summaries: owner e-mail vs display name on create events."""

import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.application.use_cases.studio import StudioQueries


class StudioCardOwnerFactsTest(unittest.TestCase):
    def test_facts_created_by_uses_git_email_from_create_event_user(self):
        events = MagicMock()
        events.read.return_value = [
            {
                "type": "create",
                "actor": "Wellintton Lisboa",
                "user": "dev@example.com",
                "ts": "2026-12-22T12:00:00Z",
            }
        ]
        queries = StudioQueries(
            repo=MagicMock(),
            describe_gate=MagicMock(),
            workflow_status=MagicMock(),
            questions=MagicMock(),
            rollout=MagicMock(),
            events=events,
            journal=MagicMock(),
        )
        task = MagicMock()
        task.entry = {"owner": "dev@example.com"}
        status = MagicMock()
        status.activities = []
        facts = queries._facts("1", task, status, events.read.return_value)
        self.assertEqual(facts["createdBy"], "dev@example.com")


if __name__ == "__main__":
    unittest.main()

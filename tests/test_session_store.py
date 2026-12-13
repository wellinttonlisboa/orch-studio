import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from orchstudio.infrastructure.sessions import FileSessionStore


class SessionStoreTest(unittest.TestCase):
    def test_a_session_of_an_older_version_is_rewritten_with_the_developer_role(self):
        root = Path(tempfile.mkdtemp())
        store = FileSessionStore(root)
        session = store.create("Ajuste", "Ana Dev", "2026-12-01T10:00:00")
        path = root / ".orch" / "sessions" / session / "chat.jsonl"
        path.write_text(
            json.dumps({"role": "person", "event": "message", "text": "oi"})
            + "\n"
            + json.dumps({"role": "agent", "event": "text", "text": "olá"})
            + "\n",
            encoding="utf-8",
        )
        self.assertEqual([i["role"] for i in store.chat(session)], ["developer", "agent"])
        self.assertNotIn('"person"', path.read_text(encoding="utf-8"))
        self.assertEqual([i["text"] for i in store.chat(session)], ["oi", "olá"])


if __name__ == "__main__":
    unittest.main()

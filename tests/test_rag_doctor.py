import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.infrastructure.rag import RagService
from orchstudio.infrastructure.rag_doctor import rag_doctor


class RagDoctorTest(unittest.TestCase):
    def test_doctor_warns_without_index(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".orch").mkdir()
            RagService(root).enable_internal()
            checks = rag_doctor(root)
            keys = {c.key for c in checks}
            self.assertIn("rag-index", keys)

    def test_doctor_ok_after_index(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".orch").mkdir()
            (root / "docs").mkdir()
            (root / "docs" / "readme.md").write_text("# Hi\n\nIndexed text about orch.\n", encoding="utf-8")
            svc = RagService(root)
            svc.enable_internal()
            svc.index_all()
            checks = rag_doctor(root)
            index = next(c for c in checks if c.key == "rag-index")
            self.assertTrue(index.ok)

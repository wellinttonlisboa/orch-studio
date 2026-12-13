"""The orch CLI as developers install it: package build, orch init in an empty repository, shell completion."""

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import venv
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.infrastructure.project_files import PackagedProjectFiles, iter_assets, unreleased_skills
from orchstudio.interface import completion
from orchstudio.interface.cli import build_parser


def _git_repo(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    for args in (["init", "-q"], ["config", "user.name", "Ana Dev"], ["config", "user.email", "ana@example.com"]):
        subprocess.run(["git", *args], cwd=path, check=True, capture_output=True)
    return path


class KitFilesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _studio_files_copy(self) -> Path:
        """Orch Studio skills and registry, as Orch Studio had them at its last release of every skill."""
        import json

        studio_copy = self.tmp / "studio-copy"
        shutil.copytree(STUDIO_ROOT / ".claude" / "skills", studio_copy / ".claude" / "skills")
        (studio_copy / ".orch").mkdir(parents=True)
        shutil.copy(STUDIO_ROOT / ".orch" / "skills.lock.json", studio_copy / ".orch" / "skills.lock.json")
        from orchstudio.infrastructure.skills import FileSkillCatalog

        lock = json.loads((studio_copy / ".orch" / "skills.lock.json").read_text(encoding="utf-8"))
        catalog = FileSkillCatalog(studio_copy / ".claude" / "skills")
        for name, entry in lock["skills"].items():
            files = catalog.files(name)
            if files is not None:
                for release in (entry, *entry.get("history", [])[-1:]):
                    release["sha256"], release["version"] = files.sha256, files.version
        (studio_copy / ".orch" / "skills.lock.json").write_text(json.dumps(lock), encoding="utf-8")
        return studio_copy

    def test_a_studio_skill_changed_without_a_release_is_named_before_any_update(self):
        studio_copy = self._studio_files_copy()
        self.assertEqual(unreleased_skills(studio_copy), [])
        skill = studio_copy / ".claude" / "skills" / "plan" / "SKILL.md"
        skill.write_text(skill.read_text(encoding="utf-8") + "\nUma linha nova.\n", encoding="utf-8")
        self.assertEqual(unreleased_skills(studio_copy), ["plan"])
        self.assertEqual(PackagedProjectFiles(studio_copy).unreleased(), ["plan"])

    def test_update_files_refuses_skills_not_released_in_studio(self):
        from orchstudio.application.errors import FlowError
        from orchstudio.application.use_cases.repository_setup import InitRepository

        class StubFiles:
            def unreleased(self):
                return ["plan"]

            def install(self, root, update):
                raise AssertionError("nothing is copied")

            def original(self, target, repo_root=None):
                return None

        with self.assertRaisesRegex(FlowError, r"Orch Studio has 1 skill\(s\) changed without a release \(plan\)"):
            InitRepository(None, None, None, StubFiles()).execute(False, update_files=True)

    def test_releasing_in_the_kit_leaves_no_project_files_behind(self):
        """install.sh releases Orch Studio changed skills in the Orch Studio folder itself: no card index, no team file."""
        studio_copy = _git_repo(self._studio_files_copy())
        shutil.copy(STUDIO_ROOT / ".orch" / "config.json", studio_copy / ".orch" / "config.json")
        for name in ("install.sh", "setup.py", "scripts/orchstudio/__init__.py"):
            (studio_copy / name).parent.mkdir(parents=True, exist_ok=True)
            (studio_copy / name).write_text("", encoding="utf-8")
        skill = studio_copy / ".claude" / "skills" / "plan" / "SKILL.md"
        skill.write_text(skill.read_text(encoding="utf-8") + "\nUma linha nova.\n", encoding="utf-8")
        env = {k: v for k, v in os.environ.items() if k not in ("ORCH_AGENT", "CLAUDECODE", "CI")}
        env["ORCH_HOME"] = str(self.tmp / "home")
        run = lambda *a: subprocess.run(
            [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), *a],
            cwd=studio_copy,
            env=env,
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=60,
        )
        out = run("skills", "release", "--note", "Linha nova.", "--yes")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("1 skill(s) released as patch", out.stdout)
        self.assertEqual(unreleased_skills(studio_copy), [])
        self.assertFalse((studio_copy / ".orch" / "orch.db").exists())
        self.assertFalse((studio_copy / ".orch" / "team.json").exists())

    def test_init_copies_missing_files_and_never_overwrites_the_repository_ones(self):
        repo = self.tmp / "repo"
        (repo / ".orch").mkdir(parents=True)
        (repo / ".orch" / "config.json").write_text('{"cards_dir": "tasks"}', encoding="utf-8")
        added, updated = PackagedProjectFiles(STUDIO_ROOT).install(repo, update=False)
        self.assertIn(".orch/templates/feature.md", added)
        self.assertIn(".claude/skills/review/SKILL.md", added)
        self.assertIn(".orch/ci/gitlab-ci.yml", added)
        self.assertNotIn(".orch/config.json", added)
        self.assertEqual('{"cards_dir": "tasks"}', (repo / ".orch" / "config.json").read_text(encoding="utf-8"))
        self.assertEqual([], updated)

    def test_update_files_refreshes_shared_files_only(self):
        repo = self.tmp / "repo"
        PackagedProjectFiles(STUDIO_ROOT).install(repo, update=False)
        (repo / ".orch" / "templates" / "review.md").write_text("old", encoding="utf-8")
        (repo / ".orch" / "context" / "stack.md").write_text("ours", encoding="utf-8")
        _, updated = PackagedProjectFiles(STUDIO_ROOT).install(repo, update=True)
        self.assertEqual([".orch/templates/review.md"], updated)
        self.assertEqual("ours", (repo / ".orch" / "context" / "stack.md").read_text(encoding="utf-8"))

    def test_every_asset_exists_in_the_kit(self):
        targets = [t for _, t in iter_assets(STUDIO_ROOT)]
        self.assertGreater(len(targets), 40)
        self.assertEqual(len(targets), len(set(targets)))


class CompletionTest(unittest.TestCase):
    def test_completion_lists_every_command_with_its_options(self):
        parser = build_parser()
        specs = {s.name: s for s in completion.describe(parser)}
        self.assertIn("run", specs)
        self.assertIn("--until", specs["run"].options)
        self.assertIn("--env", specs["deploy"].options)
        self.assertEqual(["status", "history", "cancel", "retry", "unlock", "list"], specs["workflow"].choices)
        self.assertTrue(specs["next"].takes_card)
        for shell in completion.SHELLS:
            text = completion.script(parser, shell)
            self.assertIn("code-scan", text)

    def test_bash_script_is_valid_and_completes_commands_and_cards(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            (tmp / ".orch").mkdir()
            (tmp / "specs" / "1234").mkdir(parents=True)
            script = completion.script(build_parser(), "bash")
            probe = (
                script + '\nCOMP_WORDS=(orch wor); COMP_CWORD=1; _orch; echo "${COMPREPLY[@]}"'
                '\nCOMP_WORDS=(orch next ""); COMP_CWORD=2; _orch; echo "${COMPREPLY[@]}"\n'
            )
            out = subprocess.run(["bash", "-c", probe], cwd=tmp, capture_output=True, text=True, check=True).stdout
            self.assertEqual(["workflow", "--no-input 1234 --help"], out.strip().splitlines())
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_install_is_idempotent(self):
        home = Path(tempfile.mkdtemp())
        try:
            completion.install(build_parser(), "bash", home)
            completion.install(build_parser(), "bash", home)
            self.assertEqual(1, (home / ".bashrc").read_text(encoding="utf-8").count(completion.MARKER))
            completion.install(build_parser(), "fish", home)
            self.assertTrue((home / ".config" / "fish" / "completions" / "orch.fish").exists())
        finally:
            shutil.rmtree(home, ignore_errors=True)

    def test_uninstall_removes_only_what_install_wrote(self):
        home = Path(tempfile.mkdtemp())
        try:
            (home / ".bashrc").write_text("alias ll='ls -l'\n", encoding="utf-8")
            completion.install(build_parser(), "bash", home)
            completion.install(build_parser(), "fish", home)
            self.assertIn("removed", completion.uninstall("bash", home))
            self.assertEqual("alias ll='ls -l'\n", (home / ".bashrc").read_text(encoding="utf-8"))
            completion.uninstall("fish", home)
            self.assertFalse((home / ".config" / "fish" / "completions" / "orch.fish").exists())
            self.assertIn("no completion", completion.uninstall("bash", home))
            self.assertIn("no completion", completion.uninstall("zsh", home))
        finally:
            shutil.rmtree(home, ignore_errors=True)


@unittest.skipUnless(shutil.which("git"), "git is required")
class InstalledCliTest(unittest.TestCase):
    """Builds and installs the package in a virtual environment, offline, and uses `orch` from the PATH."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        source = cls.tmp / "studio-copy"
        top_level = {"build", "dist", ".git"}
        shutil.copytree(
            STUDIO_ROOT,
            source,
            ignore=lambda folder, names: [
                n
                for n in names
                if n == "__pycache__" or n.endswith(".egg-info") or (Path(folder) == STUDIO_ROOT and n in top_level)
            ],
        )
        env_dir = cls.tmp / "venv"
        venv.EnvBuilder(system_site_packages=True, with_pip=False).create(env_dir)
        cls.bin = env_dir / ("Scripts" if os.name == "nt" else "bin")
        proc = subprocess.run(
            [
                sys.executable,
                "-m",
                "pip",
                "--python",
                str(cls.bin / "python"),
                "install",
                "-q",
                "--no-build-isolation",
                "--no-index",
                "--no-deps",
                str(source),
            ],
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            raise unittest.SkipTest(f"package build unavailable here: {proc.stderr[-300:]}")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def orch(self, cwd: Path, *args, expect=0) -> str:
        env = {
            **{k: v for k, v in os.environ.items() if k not in ("ORCH_AGENT", "CLAUDECODE", "CI")},
            "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}",
            "ORCH_HOME": str(self.tmp / "home"),
        }
        env.pop("ORCH_AGENT", None)
        proc = subprocess.run(
            ["orch", *args], cwd=cwd, env=env, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=120
        )
        self.assertEqual(expect, proc.returncode, proc.stdout + proc.stderr)
        return proc.stdout + proc.stderr

    def test_installed_cli_prepares_an_empty_repository_and_runs_the_flow(self):
        repo = _git_repo(self.tmp / "app")
        self.assertIn("not an orch repository", self.orch(repo, "next", "1", expect=2))
        self.assertIn("Orch Studio files: ", self.orch(repo, "init"))
        for path in (
            ".orch/templates/feature.md",
            ".claude/skills/implement/SKILL.md",
            ".orch/ci/gitlab-ci.yml",
            ".orch/skills.lock.json",
            "AGENTS.md",
        ):
            self.assertTrue((repo / path).exists(), path)
        self.assertIn("OK", self.orch(repo, "skills", "check"))
        self.assertIn("user:   ana@example.com", self.orch(repo, "whoami", "--setup"))  # as install.sh does
        refused = self.orch(repo, "new", "1", "--type", "feature", "--title", "x", expect=3)  # init ran the doctor
        self.assertIn("orch is stopped: 1 pending item(s)", refused)
        self.assertIn("sprint", refused)
        self.assertIn("1 pending item(s)", self.orch(repo, "doctor", expect=1))  # no sprint yet
        self.assertIn("Sprint 1 opened", self.orch(repo, "doctor", "--fix", "--yes"))
        self.orch(repo, "new", "1234", "--type", "feature", "--title", "Limite de faturamento")
        self.assertIn("Stage: spec", self.orch(repo, "next", "1234"))
        sub = repo / "specs" / "1234"
        self.assertIn("Stage: spec", self.orch(sub, "next", "1234"))
        self.assertIn("orch ", self.orch(repo, "--version"))
        self.assertIn("complete -F _orch orch", self.orch(repo, "completion", "bash").replace("-o default ", ""))


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(shutil.which("sh"), "sh is required")
class UninstallScriptTest(unittest.TestCase):
    """uninstall.sh removes the completion from the shell profile and the package, leaving no orch on the PATH."""

    def test_uninstall_script_leaves_nothing_behind(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            source = tmp / "studio-copy"
            shutil.copytree(
                STUDIO_ROOT,
                source,
                ignore=lambda folder, names: [
                    n for n in names if n in ("__pycache__", "build", "dist", ".git") or n.endswith(".egg-info")
                ],
            )
            env_dir = tmp / "venv"
            venv.EnvBuilder(system_site_packages=False, with_pip=False).create(env_dir)
            bin_dir = env_dir / ("Scripts" if os.name == "nt" else "bin")
            proc = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pip",
                    "--python",
                    str(bin_dir / "python"),
                    "install",
                    "-q",
                    "--no-build-isolation",
                    "--no-index",
                    "--no-deps",
                    str(source),
                ],
                capture_output=True,
                text=True,
            )
            if proc.returncode != 0:
                self.skipTest(f"package build unavailable here: {proc.stderr[-300:]}")
            home = tmp / "home"
            home.mkdir()
            # Do not put the runner's /usr/bin on PATH: a system `orch` would make a second uninstall.sh succeed.
            env = {
                "PATH": f"{bin_dir}{os.pathsep}/bin",
                "HOME": str(home),
                "ORCH_PYTHON": str(bin_dir / "python"),
            }
            subprocess.run(["orch", "completion", "bash", "--install"], env=env, check=True, capture_output=True)
            self.assertIn(completion.MARKER, (home / ".bashrc").read_text(encoding="utf-8"))
            out = subprocess.run(["sh", str(source / "uninstall.sh")], env=env, capture_output=True, text=True)
            self.assertEqual(0, out.returncode, out.stdout + out.stderr)
            self.assertIn("done: orch-studio removed", out.stdout)
            self.assertNotIn(completion.MARKER, (home / ".bashrc").read_text(encoding="utf-8"))
            self.assertFalse((bin_dir / "orch").exists())
            again = subprocess.run(["sh", str(source / "uninstall.sh")], env=env, capture_output=True, text=True)
            self.assertEqual(1, again.returncode)
            self.assertIn("not installed", again.stderr)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class SubagentPathsTest(unittest.TestCase):
    """The paths a review subagent may write to are documents the flow really has (no layout left behind)."""

    def test_allowed_writes_point_at_current_documents(self):
        import re

        from orchstudio.domain.flows import DOCUMENTS

        root = Path(__file__).resolve().parents[1]
        known = set(DOCUMENTS.values()) | {"prompts/*"}
        for agent in sorted((root / ".claude" / "agents").glob("*.md")):
            for glob in re.findall(r"--allow-write '([^']+)'", agent.read_text(encoding="utf-8")):
                folder, _, rest = glob.partition("/*/")
                self.assertEqual(folder, "specs", f"{agent.name}: {glob}")
                self.assertIn(rest, known, f"{agent.name}: {glob}")

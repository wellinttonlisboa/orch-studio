"""Updating orch from the studio: the check, the job and the Orch Studio files of each project."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio import VERSION
from orchstudio.infrastructure import project_files, updates
from orchstudio.interface.server import TOKEN_VAR, Studio

STUDIO_ROOT = Path(__file__).resolve().parents[1]


class CheckTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.home = self.tmp / "home"
        self.checkout = self.tmp / "studio-copy"
        (self.checkout / "scripts").mkdir(parents=True)
        shutil.copytree(
            STUDIO_ROOT / "scripts" / "orchstudio",
            self.checkout / "scripts" / "orchstudio",
            ignore=shutil.ignore_patterns("__pycache__"),
        )
        (self.checkout / "install.sh").write_text("#!/bin/sh\necho installed\n")
        updates.record_install(self.home, "checkout", path=str(self.checkout))

    def check(self):
        return updates.check(self.home, {}, refresh=True)

    def test_a_checkout_with_the_installed_code_is_up_to_date(self):
        result = self.check()
        self.assertEqual(result["source"]["kind"], "checkout")
        self.assertFalse(result["available"], result)

    def test_new_files_in_the_checkout_are_an_update(self):
        (self.checkout / "scripts" / "orchstudio" / "interface" / "server.py").write_text("# changed\n")
        result = self.check()
        self.assertTrue(result["available"])
        self.assertEqual(result["reason"], "changes")
        self.assertEqual(result["changes"], 1)

    def test_a_higher_version_in_the_checkout_is_named(self):
        init = self.checkout / "scripts" / "orchstudio" / "__init__.py"
        init.write_text(init.read_text().replace(f'VERSION = "{VERSION}"', 'VERSION = "99.0.0"'))
        (self.checkout / "CHANGELOG.md").write_text(
            "# Changelog\n\n## 99.0.0\n\n- Nova tela\n  de projetos.\n\n## 98.0.0\n\n- Correção.\n\n## 1.0.0\n\n- velho\n"
        )
        result = self.check()
        self.assertEqual((result["latest"], result["reason"]), ("99.0.0", "version"))
        self.assertEqual(result["notes"], ["Nova tela de projetos.", "Correção."])

    def test_skills_changed_in_the_kit_are_an_update_that_releases_them(self):
        shutil.copytree(STUDIO_ROOT / ".claude" / "skills" / "plan", self.checkout / ".claude" / "skills" / "plan")
        (self.checkout / ".orch").mkdir()
        lock = {
            "skills": {
                "plan": {"version": "0.0.1", "sha256": "old", "history": [{"version": "0.0.1", "sha256": "old"}]}
            }
        }
        (self.checkout / ".orch" / "skills.lock.json").write_text(json.dumps(lock))
        result = self.check()
        self.assertEqual((result["reason"], result["skills"]), ("skills", ["plan"]))

    def test_the_release_note_names_the_kit_version_the_skills_came_with(self):
        init = self.checkout / "scripts" / "orchstudio" / "__init__.py"
        init.write_text(init.read_text().replace(f'VERSION = "{VERSION}"', 'VERSION = "9.1.0"'))
        self.assertIn("Orch Studio 9.1.0", updates.release_note(self.checkout))

    def test_the_version_is_the_same_everywhere_and_has_a_changelog(self):
        import json as j

        self.assertEqual(j.loads((STUDIO_ROOT / "web" / "package.json").read_text())["version"], VERSION)
        self.assertTrue(
            updates.changelog(STUDIO_ROOT, VERSION, since="0.0.0"), f"CHANGELOG.md has no section for {VERSION}"
        )
        self.assertIn("## " + VERSION + "\n", (STUDIO_ROOT / "CHANGELOG.md").read_text())

    def test_the_registry_lists_the_versions(self):
        updates.record_install(
            self.home, "index", index="https://gitlab.example/api/v4/projects/1/packages/pypi/simple"
        )
        page = b'<a href="x/orch_studio-1.2.0-py3-none-any.whl">x</a><a href="y/orch_studio-99.1.0.tar.gz">y</a>'
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = page
        with mock.patch("urllib.request.urlopen", return_value=response):
            result = self.check()
        self.assertEqual((result["latest"], result["available"]), ("99.1.0", True))

    def test_a_check_is_cached_and_never_raises(self):
        updates.record_install(self.home, "index", index="http://127.0.0.1:9/simple")
        result = self.check()
        self.assertTrue(result["error"])
        self.assertEqual(updates.check(self.home, {})["ts"], result["ts"])

    def test_a_new_install_drops_the_cached_check(self):
        (self.checkout / "scripts" / "orchstudio" / "interface" / "server.py").write_text("# changed\n")
        self.assertTrue(self.check()["available"])
        (self.checkout / "scripts" / "orchstudio" / "interface" / "server.py").write_text(
            (STUDIO_ROOT / "scripts" / "orchstudio" / "interface" / "server.py").read_text()
        )
        with mock.patch.object(updates, "_installed_stamp", return_value=123.0):  # installed again
            self.assertFalse(updates.check(self.home, {})["available"])


class WatchTest(unittest.TestCase):
    def test_the_studio_checks_by_itself_and_can_be_turned_off(self):
        import threading

        home = Path(tempfile.mkdtemp())
        self.assertIsNone(updates.watch(home, {updates.EVERY_VAR: "0"}))
        calls, stop = [], threading.Event()
        with mock.patch.object(updates, "check", side_effect=lambda *a, **k: calls.append(k.get("refresh"))):
            updates.watch(home, {updates.EVERY_VAR: str(0.2 / 3600)}, stop, delay=0)
            time.sleep(0.7)
            stop.set()
        self.assertGreaterEqual(len(calls), 2)
        self.assertTrue(all(calls))


class JobTest(unittest.TestCase):
    def test_the_job_installs_updates_each_project_and_restarts(self):
        tmp = Path(tempfile.mkdtemp())
        checkout = tmp / "studio-copy"
        checkout.mkdir()
        (checkout / "install.sh").write_text("#!/bin/sh\necho reinstalled\n")
        home = tmp / "home"
        updates.record_install(home, "checkout", path=str(checkout))
        project = tmp / "shop"
        project.mkdir()
        subprocess.run(["git", "init", "-q"], cwd=project, check=True)
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        subprocess.run(
            [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), "init", "--no-input"],
            cwd=project,
            env=env,
            capture_output=True,
            check=True,
        )
        skill = project / ".claude" / "skills" / "implement" / "SKILL.md"
        skill.write_text("old\n")
        self.assertIn(".claude/skills/implement/SKILL.md", project_files.outdated(project))
        restarted = []
        updater = updates.Updater(home, env, lambda: restarted.append(True), lambda: False)
        job = updater.start([{"id": "shop", "name": "shop", "path": str(project)}])
        self.assertEqual([s.id for s in job.steps], ["skills", "install", "files", "restart"])
        for _ in range(200):
            if restarted or job.state != "running":
                break
            time.sleep(0.1)
        self.assertEqual(restarted, [True], job.view())
        self.assertIn("reinstalled", job.log)
        self.assertEqual(job.steps[0].status, "skipped")  # Orch Studio with nothing to release
        self.assertNotIn(".claude/skills/implement/SKILL.md", project_files.outdated(project))

    def test_the_studio_restarts_with_the_same_key(self):
        studio = Studio(0, {TOKEN_VAR: "same-key", "ORCH_HOME": tempfile.mkdtemp()})
        self.assertEqual(studio.token, "same-key")
        self.assertNotIn(TOKEN_VAR, studio.env)  # never handed to agents


class StepOrderTest(unittest.TestCase):
    """The step that rebuilds the Orch Studio app quits and reopens the app (and its server), so it runs last, right
    before the restart; the dialog lists the steps in the order the job runs them."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.home = self.tmp / "home"
        self.checkout = self.tmp / "studio-copy"
        self.checkout.mkdir()
        (self.checkout / "install.sh").write_text("#!/bin/sh\necho reinstalled\n")
        self.project = {"id": "shop", "name": "shop", "path": str(self.tmp / "shop")}

    def planned(self, kind: str, platform: str, projects: list[dict], env: dict | None = None) -> list[str]:
        if kind == "checkout":
            updates.record_install(self.home, "checkout", path=str(self.checkout))
        else:
            updates.record_install(self.home, "index", index="https://example.invalid/simple")
        updater = updates.Updater(self.home, env or {}, lambda: None, lambda: False)
        with (
            mock.patch.object(updates.sys, "platform", platform),
            mock.patch.object(updates.shutil, "which", return_value="/usr/bin/claude"),
            mock.patch.object(updates.threading, "Thread"),
        ):
            return [s.id for s in updater.start(projects).steps]

    def test_macos_index_install_rebuilds_the_app_after_the_mod_and_the_project_files(self):
        self.assertEqual(
            self.planned("index", "darwin", [self.project]),
            ["install", "mod", "files", "app", "restart"],
        )

    def test_macos_checkout_install_rebuilds_the_app_as_its_own_last_step(self):
        self.assertEqual(
            self.planned("checkout", "darwin", [self.project]),
            ["skills", "install", "files", "app", "restart"],
        )

    def test_macos_without_projects_still_rebuilds_the_app_before_the_restart(self):
        self.assertEqual(self.planned("index", "darwin", []), ["install", "mod", "app", "restart"])

    def test_other_systems_have_no_app_step(self):
        self.assertEqual(self.planned("index", "linux", [self.project]), ["install", "mod", "files", "restart"])

    def test_orch_no_app_leaves_the_app_alone(self):
        self.assertEqual(
            self.planned("index", "darwin", [self.project], {"ORCH_NO_APP": "1"}),
            ["install", "mod", "files", "restart"],
        )

    def test_the_checkout_install_does_not_rebuild_the_app_in_the_middle(self):
        updates.record_install(self.home, "checkout", path=str(self.checkout))
        updater = updates.Updater(self.home, {}, lambda: None, lambda: False)
        seen = []

        def fake_sh(job, command, cwd=None, env=None, timeout=900):
            seen.append((command, dict(env or {})))

        with mock.patch.object(updater, "_sh", side_effect=fake_sh):
            updater._step_install(None, None, updates.Source("checkout", path=str(self.checkout)), {})
        self.assertEqual(seen[0][1].get("ORCH_NO_APP"), "1")

    def test_the_job_runs_the_steps_in_the_listed_order(self):
        updates.record_install(self.home, "index", index="https://example.invalid/simple")
        ran = []
        updater = updates.Updater(self.home, {}, lambda: ran.append("restart"), lambda: False)
        with (
            mock.patch.object(updates.sys, "platform", "darwin"),
            mock.patch.object(updates.shutil, "which", return_value="/usr/bin/claude"),
            mock.patch.object(updates.threading, "Thread"),
        ):
            job = updater.start([self.project])
        for step_id in ("install", "mod", "files", "app"):
            setattr(updater, f"_step_{step_id}", lambda job, step, src, env, s=step_id: ran.append(s))
        updater._run(job, updates.source(self.home))
        self.assertEqual(ran, ["install", "mod", "files", "app", "restart"])
        self.assertEqual([s.status for s in job.steps[:-1]], ["done"] * 4)


if __name__ == "__main__":
    unittest.main()


class StudioSourceTest(unittest.TestCase):
    """The orch-studio folder is never a project: writing project files into it made the next install ship them, and the
    studio asked for the same update twice."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.studio_root = self.tmp / "orch-studio"
        (self.studio_root / "scripts" / "orchstudio").mkdir(parents=True)
        for name in ("install.sh", "setup.py", "scripts/orchstudio/__init__.py"):
            (self.studio_root / name).write_text("")

    def test_it_is_recognised(self):
        self.assertTrue(project_files.is_studio_source(self.studio_root))
        self.assertTrue(project_files.is_studio_source(STUDIO_ROOT))
        self.assertFalse(project_files.is_studio_source(self.tmp))

    def test_orch_init_refuses_to_run_in_it(self):
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        for args in (["init", "--no-input"], ["init", "--update-files", "--no-input"]):
            proc = subprocess.run(
                [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), *args],
                cwd=self.studio_root,
                env=env,
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("is Orch Studio itself", proc.stdout + proc.stderr)
        self.assertFalse((self.studio_root / ".orch").exists())
        self.assertFalse((self.studio_root / "AGENTS.md").exists())

    def test_the_studio_neither_opens_nor_lists_it(self):
        from orchstudio.infrastructure.workspace import ProjectRegistry

        registry = ProjectRegistry(self.tmp)
        with self.assertRaises(ValueError):
            registry.open(str(self.studio_root))
        (self.tmp / "projects.json").write_text(
            json.dumps([{"id": "k", "name": "orch-studio", "path": str(self.studio_root)}])
        )
        self.assertEqual(registry.all(), [])

    def test_the_update_skips_it(self):
        home = self.tmp / "home"
        updates.record_install(home, "checkout", path=str(self.studio_root))
        (self.studio_root / "install.sh").write_text("#!/bin/sh\necho reinstalled\n")
        restarted = []
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        job = updates.Updater(home, env, lambda: restarted.append(True), lambda: False).start(
            [{"id": "k", "name": "orch-studio", "path": str(self.studio_root)}]
        )
        for _ in range(200):
            if restarted or job.state != "running":
                break
            time.sleep(0.1)
        self.assertEqual(restarted, [True], job.view())
        self.assertFalse((self.studio_root / ".orch").exists())


class NotesTest(unittest.TestCase):
    def test_a_commit_subject_reads_as_its_title(self):
        self.assertEqual(
            "Fix double splash on desktop app launch", updates.summary("Fix double splash on desktop app launch (#89)")
        )
        self.assertEqual("I18n, push prefs", updates.summary("fix(home): i18n, push prefs (#86)"))
        self.assertEqual("Mobile projects page", updates.summary("feat(home)!: mobile projects page"))
        self.assertEqual(
            ["Send terminal input in order", "Quit and reopen the app"],
            updates.summaries(
                ["Send terminal input in order (#91)", "fix: quit and reopen the app", "Send terminal input in order"]
            ),
        )

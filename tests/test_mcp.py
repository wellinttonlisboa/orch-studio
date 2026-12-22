"""MCP servers: the files Claude Code reads, the project's policy for its agents, the connection test and the API."""

import json
import os
import socket
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from orchstudio.application.errors import FlowError
from orchstudio.domain.guardrails import engine_file, forbidden_command
from orchstudio.domain.mcp import McpPolicy, McpServer, McpTool, agent_permissions, tool_kind, validate_secret_free
from orchstudio.infrastructure.mcp import McpRegistry
from orchstudio.infrastructure.orchestration import CommandAgentRunner

FAKE_SERVER = textwrap.dedent(
    """
    import json, os, sys
    for line in sys.stdin:
        msg = json.loads(line)
        if "id" not in msg:
            continue
        if msg["method"] == "initialize":
            result = {"protocolVersion": "2025-06-18", "capabilities": {"tools": {}},
                      "serverInfo": {"name": "fake", "version": os.environ.get("FAKE_TOKEN", "")}}
        elif msg["method"] == "tools/list":
            result = {"tools": [
                {"name": "list_issues", "description": "Lists issues"},
                {"name": "create_issue", "description": "Creates an issue"},
                {"name": "sync", "description": "Says it only reads", "annotations": {"readOnlyHint": True}},
            ]}
        else:
            result = {}
        print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result}), flush=True)
    """
)


class Clock:
    def now(self):
        return "2026-12-21T17:00:00Z"


class DomainTest(unittest.TestCase):
    def test_reading_tools_are_told_apart_from_the_ones_that_write(self):
        self.assertEqual("read", tool_kind("list_issues"))
        self.assertEqual("read", tool_kind("getPullRequest"))
        self.assertEqual("write", tool_kind("create_issue"))
        self.assertEqual("write", tool_kind("whatever"))  # unknown counts as writing
        self.assertEqual("read", tool_kind("sync", {"readOnlyHint": True}))
        self.assertEqual("write", tool_kind("list_and_delete", {"destructiveHint": True}))

    def test_secrets_in_plain_text_are_refused_and_references_pass(self):
        self.assertEqual(
            ["GITHUB_TOKEN", "Authorization", "DATABASE_URL"],
            validate_secret_free(
                {
                    "GITHUB_TOKEN": "ghp_abcdefghijklmnopqrstuvwxyz0123456789",
                    "Authorization": "Bearer abcdefghijkl",
                    "DATABASE_URL": "postgres://app:s3cret@db/app",
                    "REGION": "sa-east-1",
                    "API_KEY": "${ORCH_MCP_API_KEY}",
                }
            ),
        )

    def test_agents_get_the_allowed_tools_of_servers_that_answer_and_never_the_ones_turned_off(self):
        tools = [McpTool("list_issues", kind="read"), McpTool("create_issue", kind="write")]
        gh = McpServer("github", "project", "http", url="https://x")
        pg = McpServer("pg", "project", "stdio", command="npx")
        down = McpServer("down", "user", "stdio", command="x")
        allowed, denied = agent_permissions(
            [
                (gh, McpPolicy(), tools, "ok"),
                (pg, McpPolicy(enabled=False), tools, "ok"),
                (down, McpPolicy(allow=["create_issue"]), tools, "error"),
            ]
        )
        self.assertEqual(["mcp__github__list_issues"], allowed)
        self.assertCountEqual(
            ["mcp__github__create_issue", "mcp__pg", "mcp__down__list_issues", "mcp__down__create_issue"],
            denied,
        )


class RegistryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "repo"
        self.home = Path(self.tmp.name) / "home"
        self.root.mkdir()
        self.home.mkdir()
        self.script = Path(self.tmp.name) / "fake_mcp.py"
        self.script.write_text(FAKE_SERVER, encoding="utf-8")
        self.env = {"HOME": str(self.home), "PATH": os.environ.get("PATH", "")}
        self.mcp = McpRegistry(self.root, self.env, Clock())

    def tearDown(self):
        self.tmp.cleanup()

    def fake(self, name="tracker", scope="project", env=None):
        return McpServer(name, scope, "stdio", sys.executable, [str(self.script)], env=env or {})

    def test_a_developer_adds_a_server_that_the_team_shares_and_the_agents_may_start(self):
        self.mcp.add(self.fake(env={"FAKE_TOKEN": "${ORCH_MCP_FAKE_TOKEN}"}))
        data = json.loads((self.root / ".mcp.json").read_text(encoding="utf-8"))
        self.assertEqual({"FAKE_TOKEN": "${ORCH_MCP_FAKE_TOKEN}"}, data["mcpServers"]["tracker"]["env"])
        local = json.loads((self.root / ".claude/settings.local.json").read_text(encoding="utf-8"))
        self.assertEqual(["tracker"], local["enabledMcpjsonServers"])
        view = self.mcp.snapshot()["servers"][0]
        self.assertEqual(("missing_key", [{"name": "FAKE_TOKEN", "var": "ORCH_MCP_FAKE_TOKEN", "set": False}]),
                         (view["status"], view["keys"]))  # fmt: skip
        self.assertEqual("missing_key", self.mcp.test("tracker")["status"])

    def test_the_test_lists_the_tools_and_the_policy_decides_what_agents_call(self):
        self.mcp.add(self.fake())
        result = self.mcp.test("tracker")
        self.assertEqual("ok", result["status"], result)
        self.assertEqual(
            {"list_issues": "read", "create_issue": "write", "sync": "read"},
            {t["name"]: t["kind"] for t in result["tools"]},
        )
        allowed, denied = self.mcp.agent_permissions()
        self.assertEqual(["mcp__tracker__list_issues", "mcp__tracker__sync"], allowed)
        self.assertEqual(["mcp__tracker__create_issue"], denied)

        self.mcp.set_tool("tracker", "create_issue", True)
        self.mcp.set_tool("tracker", "sync", False)
        allowed, denied = self.mcp.agent_permissions()
        self.assertEqual(["mcp__tracker__list_issues", "mcp__tracker__create_issue"], allowed)
        self.assertEqual(["mcp__tracker__sync"], denied)
        policy = json.loads((self.root / ".orch/mcp.json").read_text(encoding="utf-8"))
        self.assertEqual({"enabled": True, "allow": ["create_issue"], "deny": ["sync"]}, policy["servers"]["tracker"])

        self.mcp.set_enabled("tracker", False)
        self.assertEqual(([], ["mcp__tracker"]), self.mcp.agent_permissions())
        local = json.loads((self.root / ".claude/settings.local.json").read_text(encoding="utf-8"))
        self.assertEqual(["tracker"], local["disabledMcpjsonServers"])

        self.mcp.remove("tracker")
        self.assertEqual([], self.mcp.servers())
        self.assertFalse((self.root / ".orch/cache/mcp/tracker.json").exists())

    def test_a_server_that_cannot_start_is_an_error_and_keeps_out_of_the_agents(self):
        self.mcp.add(McpServer("broken", "project", "stdio", sys.executable, ["-c", "import sys; sys.exit(3)"]))
        result = self.mcp.test("broken")
        self.assertEqual("error", result["status"])
        self.assertIn("exit 3", result["error"])
        self.assertEqual(([], []), self.mcp.agent_permissions())

    def test_secrets_in_plain_text_never_reach_the_files(self):
        with self.assertRaises(FlowError):
            self.mcp.add(self.fake(env={"API_TOKEN": "abcdefghijklmnopqrstuvwxyz0123456789"}))
        self.assertFalse((self.root / ".mcp.json").exists())
        with self.assertRaises(FlowError):
            self.mcp.add(
                McpServer(
                    "pg",
                    "project",
                    "stdio",
                    "npx",
                    ["-y", "@modelcontextprotocol/server-postgres", "postgres://app:secret@db/app"],
                )
            )
        with self.assertRaises(FlowError):
            self.mcp.add(McpServer("x", "project", "http", url="ftp://nope"))

    def test_servers_of_the_developer_and_of_plugins_are_read_where_claude_code_keeps_them(self):
        plugin = self.home / ".claude/plugins/cache/postman"
        (plugin / ".claude-plugin").mkdir(parents=True)
        (plugin / ".mcp.json").write_text(json.dumps({"mcpServers": {"postman": {"type": "http", "url": "https://p"}}}))
        (self.home / ".claude/plugins/installed_plugins.json").write_text(
            json.dumps({"plugins": {"postman@official": [{"installPath": str(plugin)}]}})
        )
        (self.home / ".claude.json").write_text(
            json.dumps(
                {
                    "mcpServers": {"notes": {"command": "npx", "args": ["notes"]}},
                    "projects": {str(self.root): {"mcpServers": {"db": {"command": "pg"}}}},
                }
            )
        )
        found = {s.name: (s.scope, s.editable) for s in self.mcp.servers()}
        self.assertEqual(
            {"db": ("local", True), "notes": ("user", True), "plugin:postman:postman": ("plugin", False)}, found
        )
        self.mcp.add(self.fake("mine", "user"))
        data = json.loads((self.home / ".claude.json").read_text(encoding="utf-8"))
        self.assertEqual({"notes", "mine"}, set(data["mcpServers"]))
        self.assertIn("projects", data)  # the rest of the developer's file stays
        with self.assertRaises(FlowError):
            self.mcp.remove("plugin:postman:postman")

    def test_the_agents_run_with_the_mcp_tools_they_may_call(self):
        runner = CommandAgentRunner(
            ["claude", "-p", "{prompt}"], 60, allowed_tools=["Read", "mcp__tracker__list_issues"],
            disallowed_tools=["mcp__tracker__create_issue"],
        )  # fmt: skip
        from orchstudio.application.ports import AgentRequest

        argv = runner.argv(AgentRequest(card="1", skill="plan", prompt="go", cwd=self.root))
        self.assertEqual(["Read", "mcp__tracker__list_issues"], argv[argv.index("--allowedTools") + 1 :][:2])
        self.assertEqual("mcp__tracker__create_issue", argv[argv.index("--disallowedTools") + 1])

    def test_the_catalog_marks_an_entry_added_when_the_address_matches_a_custom_name(self):
        from orchstudio.interface.mcp_api import mcp_catalog_view

        self.mcp.add(
            McpServer(
                "my-github",
                "project",
                "http",
                url="https://api.githubcopilot.com/mcp/",
                headers={"Authorization": "Bearer ${ORCH_MCP_GITHUB_TOKEN}"},
            )
        )
        github = next(i for i in mcp_catalog_view(self.mcp)["items"] if i["id"] == "github")
        self.assertTrue(github["added"])

    def test_allow_and_block_need_a_tool_name(self):
        from orchstudio.interface.mcp_api import mcp_action

        self.mcp.add(self.fake())
        self.mcp.test("tracker")
        with self.assertRaises(FlowError):
            mcp_action(self.mcp, ["tracker", "tool"], {"tool": "", "allowed": True})

    def test_agents_list_and_test_but_never_change_the_servers(self):
        self.assertIsNotNone(engine_file(".mcp.json"))
        self.assertIsNotNone(engine_file(".orch/mcp.json"))
        self.assertIsNone(forbidden_command("orch mcp list", agent=True))
        self.assertIsNone(forbidden_command("orch mcp test github", agent=True))
        self.assertIsNotNone(forbidden_command("orch mcp add --catalog github", agent=True))
        self.assertIsNotNone(forbidden_command("orch mcp allow github --tool create_issue", agent=True))


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class McpApiTest(unittest.TestCase):
    def setUp(self):
        from fastapi.testclient import TestClient

        from orchstudio.interface.fastapi_app import create_app
        from orchstudio.interface.server import Studio
        from sprint_fixture import analyzed, open_sprint
        from test_cli import Repo

        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home"), "HOME": str(self.tmp / "userhome")}
        port = free_port()
        self.studio = Studio(port, self.env)
        self.client = TestClient(create_app(self.studio))
        self.headers = {"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{port}"}
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)
        self.repo.orch("doctor", env={"ORCH_HOME": str(self.tmp / "home")})
        self.script = self.tmp / "fake_mcp.py"
        self.script.write_text(FAKE_SERVER, encoding="utf-8")

    def tearDown(self):
        os.chdir(self.cwd)

    def test_the_rail_screen_adds_the_developers_own_server_for_every_project(self):
        empty = self.client.get("/api/mcp", headers=self.headers)
        self.assertEqual((200, []), (empty.status_code, empty.json()["servers"]))
        self.assertIn(
            "github", {i["id"] for i in self.client.get("/api/mcp/catalog", headers=self.headers).json()["items"]}
        )

        added = self.client.post(
            "/api/mcp",
            headers=self.headers,
            json={"name": "mine", "scope": "project", "command": sys.executable, "args": [str(self.script)]},
        )
        self.assertEqual(200, added.status_code, added.text)
        server = added.json()["servers"][0]
        self.assertEqual(("mine", "user", "ok"), (server["name"], server["scope"], server["status"]))
        self.assertIn("mine", json.loads((self.tmp / "userhome" / ".claude.json").read_text())["mcpServers"])

        pid = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)}).json()["id"]
        seen = self.client.get(f"/api/projects/{pid}/mcp", headers=self.headers).json()["servers"]
        self.assertEqual([("mine", "user")], [(s["name"], s["scope"]) for s in seen])

        gone = self.client.post("/api/mcp/mine/remove", headers=self.headers, json={})
        self.assertEqual([], gone.json()["servers"])

    def test_the_screen_adds_tests_and_allows_tools_through_the_api(self):
        pid = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)}).json()["id"]
        empty = self.client.get(f"/api/projects/{pid}/mcp", headers=self.headers)
        self.assertEqual((200, []), (empty.status_code, empty.json()["servers"]))
        catalog = self.client.get(f"/api/projects/{pid}/mcp/catalog", headers=self.headers).json()["items"]
        self.assertIn("github", {i["id"] for i in catalog})
        self.assertEqual(["ORCH_MCP_GITHUB_TOKEN"], next(i for i in catalog if i["id"] == "github")["vars"])

        added = self.client.post(
            f"/api/projects/{pid}/mcp",
            headers=self.headers,
            json={"name": "tracker", "command": sys.executable, "args": [str(self.script)]},
        )
        self.assertEqual(200, added.status_code, added.text)
        server = added.json()["servers"][0]
        self.assertEqual(("tracker", "ok", 3), (server["name"], server["status"], len(server["tools"])))
        self.assertEqual(1, added.json()["counts"]["ok"])

        tool = self.client.post(
            f"/api/projects/{pid}/mcp/tracker/tool",
            headers=self.headers,
            json={"tool": "create_issue", "allowed": True},
        )
        self.assertTrue(next(t for t in tool.json()["servers"][0]["tools"] if t["name"] == "create_issue")["allowed"])
        off = self.client.post(f"/api/projects/{pid}/mcp/tracker/enable", headers=self.headers, json={"enabled": False})
        self.assertEqual(("off", 1), (off.json()["servers"][0]["status"], off.json()["counts"]["off"]))

        bad = self.client.post(
            f"/api/projects/{pid}/mcp",
            headers=self.headers,
            json={
                "name": "leak",
                "transport": "http",
                "url": "https://x",
                "headers": {"Authorization": "Bearer abcdefghijklmnop"},
            },
        )
        self.assertEqual(400, bad.status_code, bad.text)
        gone = self.client.post(f"/api/projects/{pid}/mcp/tracker/remove", headers=self.headers)
        self.assertEqual([], gone.json()["servers"])


if __name__ == "__main__":
    unittest.main()

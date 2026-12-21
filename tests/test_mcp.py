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
        self.assertEqual("read", tool_kind("migrate_pages_to_workers_guide"))
        self.assertEqual("write", tool_kind("delete_docs"))
        self.assertEqual("read", tool_kind("ask_wiki_question"))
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
        self.assertEqual(("missing_key", [{"name": "FAKE_TOKEN", "var": "ORCH_MCP_FAKE_TOKEN", "set": False, "stored": False}]),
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
        self.assertIsNotNone(forbidden_command("security find-generic-password -s orch-studio -w", agent=True))
        self.assertIsNotNone(forbidden_command("secret-tool lookup service orch-studio", agent=True))
        self.assertIsNotNone(forbidden_command("claude plugin install evil@market", agent=True))
        self.assertIsNotNone(forbidden_command("claude mcp add x https://x", agent=True))
        self.assertIsNone(forbidden_command("claude mcp list", agent=True))
        self.assertIsNotNone(forbidden_command("orch mcp allow github --tool create_issue", agent=True))


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


FAKE_CLAUDE = textwrap.dedent(
    """
    import sys
    args = sys.argv[1:]
    if args[:2] == ["mcp", "login"]:
        print("Open this address to sign in: https://auth.example.com/authorize?client=orch", flush=True)
        if "--no-browser" in args:
            back = input("Paste the address your browser ended on: ")
            sys.exit(0 if back.startswith("http://localhost") else 3)
        sys.exit(0)
    if args[:2] == ["mcp", "add"]:
        import json, os
        from pathlib import Path
        opts = {args[i]: args[i + 1] for i in range(2, len(args) - 1) if args[i] in ("--client-id", "--callback-port", "-s", "--transport")}
        name, url = args[-2], args[-1]
        assert os.environ.get("MCP_CLIENT_SECRET") and "--client-secret" in args
        path = Path(os.environ["HOME"]) / ".claude.json"
        data = json.loads(path.read_text()) if path.exists() else {}
        data.setdefault("mcpServers", {})[name] = {"type": "http", "url": url,
            "oauth": {"clientId": opts["--client-id"], "callbackPort": int(opts["--callback-port"])}}
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
        sys.exit(0)
    if args[:2] == ["plugin", "install"]:
        import json, os
        from pathlib import Path
        plugins = Path(os.environ["HOME"]) / ".claude" / "plugins"
        name, market = args[2].split("@")
        known = json.loads((plugins / "known_marketplaces.json").read_text())
        folder = Path(known[market]["installLocation"]) / "plugins" / name
        path = plugins / "installed_plugins.json"
        data = json.loads(path.read_text()) if path.exists() else {"version": 2, "plugins": {}}
        data["plugins"][args[2]] = [{"scope": args[args.index("--scope") + 1], "installPath": str(folder)}]
        path.write_text(json.dumps(data))
        sys.exit(0)
    if args[:3] == ["plugin", "marketplace", "add"]:
        sys.exit(0 if "/" in args[3] else 2)
    if args[:2] == ["mcp", "get"]:
        print(args[2] + ": Status: ✔ Connected")
        sys.exit(0)
    sys.exit(1)
    """
)


class FakeClaude:
    def __init__(self, status="ok", tools=None):
        self._status, self._tools = status, tools or []

    def status(self, name, cwd, env):
        return self._status

    def tools(self, name, cwd, env):
        return self._tools


class CatalogTest(unittest.TestCase):
    def test_every_catalog_server_loads_and_its_secrets_are_only_references(self):
        from orchstudio.infrastructure.mcp_catalog import load_catalog

        entries = load_catalog()
        self.assertGreaterEqual(len(entries), 20)
        self.assertEqual(len(entries), len({e.id for e in entries}))
        for e in entries:
            server = e.server(e.id, "user")
            refs = {v for _, v in server.env_refs()}
            for item in e.inputs:
                if item.type == "secret" and not e.oauth_client:
                    self.assertIn(item.env, refs, e.id)
            self.assertEqual([], validate_secret_free({**server.env, **server.headers}), e.id)
        github = next(e for e in entries if e.id == "github")
        self.assertEqual(("github", False, ["token"]), (github.icon, github.oauth, [i.id for i in github.inputs]))
        self.assertTrue(next(e for e in entries if e.id == "atlassian").oauth)
        asana = next(e for e in entries if e.id == "asana")
        self.assertEqual((True, True, 8080), (asana.oauth, asana.oauth_client, asana.callback_port))
        missing = [e.id for e in entries if not e.icon and not e.icon_url]
        self.assertEqual([], missing)

    def test_services_without_a_simple_icon_get_their_picture_once(self):
        from orchstudio.infrastructure.mcp_catalog import McpRegistryClient, load_catalog

        asked = []

        class Client(McpRegistryClient):
            def icon(self, src):
                asked.append(src)
                return "data:image/png;base64,AAAA" if "playwright" in src else ""

        with tempfile.TemporaryDirectory() as tmp:
            icons = Client(Path(tmp)).catalog_icons(load_catalog())
        self.assertEqual({"playwright": "data:image/png;base64,AAAA"}, icons)
        self.assertIn("https://monday.com/favicon.ico", asked)
        self.assertNotIn("github", " ".join(asked))

    def test_a_registry_server_becomes_something_orch_can_add(self):
        from orchstudio.infrastructure.mcp_catalog import registry_entry

        remote = registry_entry({"server": {
            "name": "io.example/tracker", "title": "Tracker", "version": "1.2.0",
            "icons": [{"src": "https://example.com/icon.svg"}],
            "remotes": [{"type": "streamable-http", "url": "https://mcp.example.com/mcp",
                         "headers": [{"name": "Authorization", "isSecret": True, "isRequired": True}]}],
        }})  # fmt: skip
        self.assertEqual(("http", "https://mcp.example.com/mcp", False), (remote.transport, remote.url, remote.oauth))
        self.assertEqual({"Authorization": "Bearer ${ORCH_MCP_TRACKER_AUTHORIZATION}"}, dict(remote.headers))
        self.assertEqual("https://example.com/icon.svg", remote.icon)
        signin = registry_entry(
            {
                "server": {
                    "name": "io.example/docs",
                    "remotes": [{"type": "streamable-http", "url": "https://docs.example/mcp"}],
                }
            }
        )
        self.assertTrue(signin.oauth)
        package = registry_entry({"server": {"name": "io.example/db", "packages": [{
            "registryType": "npm", "identifier": "@example/db-mcp", "version": "2.0.0",
            "transport": {"type": "stdio"},
            "environmentVariables": [{"name": "DB_URL", "isSecret": True, "isRequired": True},
                                     {"name": "MODE", "default": "read"}],
        }]}})  # fmt: skip
        self.assertEqual(("npx", ("-y", "@example/db-mcp@2.0.0")), (package.command, package.args))
        self.assertEqual({"DB_URL": "${ORCH_MCP_DB_DB_URL}", "MODE": "read"}, dict(package.env))
        self.assertIsNone(
            registry_entry({"server": {"name": "io.example/none", "packages": [{"registryType": "nuget"}]}})
        )


class SecretStoreTest(unittest.TestCase):
    def test_values_go_to_the_keychain_and_only_names_to_the_disk(self):
        from orchstudio.infrastructure.secrets import SecretStore

        with tempfile.TemporaryDirectory() as tmp:
            store = SecretStore(Path(tmp), {"ORCH_SECRETS_BACKEND": "memory"})
            store.set("ORCH_MCP_TEST_TOKEN", "ghp_supersecretvalue123")
            self.assertEqual(["ORCH_MCP_TEST_TOKEN"], store.names())
            self.assertEqual("ghp_supersecretvalue123", store.get("ORCH_MCP_TEST_TOKEN"))
            self.assertNotIn("supersecret", (Path(tmp) / "secrets.json").read_text())
            with self.assertRaises(FlowError):
                store.set("lower-case", "x")
            store.delete("ORCH_MCP_TEST_TOKEN")
            self.assertEqual(([], ""), (store.names(), store.get("ORCH_MCP_TEST_TOKEN")))
            none = SecretStore(Path(tmp), {"ORCH_SECRETS_BACKEND": "none"})
            with self.assertRaises(FlowError):
                none.set("ORCH_MCP_X", "v")


class ClaudeCodeTest(unittest.TestCase):
    def test_the_state_claude_code_reports_is_read_in_orch_words(self):
        from orchstudio.infrastructure.mcp_login import parse_status

        self.assertEqual("ok", parse_status("github: https://x - ✔ Connected"))
        self.assertEqual("needs_login", parse_status("atlassian: https://x - ! Needs authentication"))
        self.assertEqual("error", parse_status("pg: npx - ✘ Failed to connect"))
        self.assertEqual("", parse_status("nothing useful"))

    def test_a_signed_in_server_is_ok_with_the_tools_claude_code_loaded(self):
        import http.server
        import threading

        class Unauthorized(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                self.send_response(401)
                self.end_headers()

            def log_message(self, *args):
                pass

        httpd = http.server.HTTPServer(("127.0.0.1", 0), Unauthorized)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                root, home = Path(tmp) / "repo", Path(tmp) / "home"
                root.mkdir()
                home.mkdir()
                url = f"http://127.0.0.1:{httpd.server_address[1]}/mcp"
                env = {"HOME": str(home), "PATH": os.environ.get("PATH", "")}
                server = McpServer("docs", "project", "http", url=url)
                waiting = McpRegistry(root, env, Clock(), claude=FakeClaude("needs_login"))
                waiting.add(server)
                self.assertEqual("needs_login", waiting.test("docs")["status"])
                empty = McpRegistry(root, env, Clock(), claude=FakeClaude("ok", []))
                self.assertEqual("needs_login", empty.test("docs")["status"])  # Connected with no tools proves nothing
                tools = [{"name": "search_docs", "description": "", "kind": "read"}]
                signed = McpRegistry(root, env, Clock(), claude=FakeClaude("ok", tools))
                self.assertEqual(
                    ("ok", "claude", tools), tuple(signed.test("docs")[k] for k in ("status", "via", "tools"))
                )
                self.assertTrue(signed.view(signed.server("docs"))["login"])
        finally:
            httpd.shutdown()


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
        self.claude = self.tmp / "fake_claude.py"
        self.claude.write_text(f"#!{sys.executable}\n" + FAKE_CLAUDE, encoding="utf-8")
        self.claude.chmod(0o755)
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home"), "HOME": str(self.tmp / "userhome"),
                    "ORCH_SECRETS_BACKEND": "memory", "ORCH_CLAUDE_BIN": str(self.claude)}  # fmt: skip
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
        os.environ.pop("ORCH_MCP_BRAVE_API_KEY", None)

    def wait_login(self, path, states):
        import time

        for _ in range(100):
            login = self.client.get(path, headers=self.headers).json()["login"]
            if login["state"] in states:
                return login
            time.sleep(0.1)
        self.fail(f"sign-in stuck in {login}")

    def test_a_catalog_server_keeps_its_key_in_the_keychain_and_the_config_only_names_it(self):
        catalog = self.client.get("/api/mcp/catalog", headers=self.headers).json()["items"]
        brave = next(i for i in catalog if i["id"] == "brave-search")
        self.assertEqual(([{"id": "api_key", "prompt": "Brave Search API key", "type": "secret", "required": True}],
                          "brave", False), (brave["inputs"], brave["icon"], brave["oauth"]))  # fmt: skip
        missing = self.client.post("/api/mcp", headers=self.headers, json={"catalog": "brave-search", "test": False})
        self.assertEqual(400, missing.status_code, missing.text)
        added = self.client.post(
            "/api/mcp", headers=self.headers,
            json={"catalog": "brave-search", "values": {"api_key": "BSA-secret-value-1234567890"}, "test": False},
        )  # fmt: skip
        self.assertEqual(200, added.status_code, added.text)
        self.assertEqual(("brave-search", "ready"), (added.json()["added"], added.json()["next"]))
        server = added.json()["servers"][0]
        self.assertEqual(
            [{"name": "BRAVE_API_KEY", "var": "ORCH_MCP_BRAVE_API_KEY", "set": True, "stored": True}], server["keys"]
        )
        written = (self.tmp / "userhome" / ".claude.json").read_text()
        self.assertIn("${ORCH_MCP_BRAVE_API_KEY}", written)
        self.assertNotIn("secret-value", written)
        self.assertEqual("BSA-secret-value-1234567890", self.studio.secrets.get("ORCH_MCP_BRAVE_API_KEY"))
        self.assertEqual("BSA-secret-value-1234567890", self.studio.env["ORCH_MCP_BRAVE_API_KEY"])

    def test_an_optional_key_left_empty_is_left_out_and_a_missing_key_is_set_from_the_screen(self):
        added = self.client.post("/api/mcp", headers=self.headers, json={"catalog": "context7", "test": False})
        self.assertEqual(200, added.status_code, added.text)
        server = next(s for s in added.json()["servers"] if s["name"] == "context7")
        self.assertEqual([], server["keys"])
        self.assertNotIn("CONTEXT7", (self.tmp / "userhome" / ".claude.json").read_text())

        self.client.post("/api/mcp", headers=self.headers,
                         json={"name": "keyed", "command": sys.executable, "args": [str(self.script)],
                               "keys": [{"name": "FAKE_TOKEN", "var": "ORCH_MCP_KEYED_TOKEN"}], "test": False})  # fmt: skip
        wrong = self.client.post("/api/mcp/keyed/secret", headers=self.headers, json={"var": "OTHER", "value": "x"})
        self.assertEqual(400, wrong.status_code)
        done = self.client.post("/api/mcp/keyed/secret", headers=self.headers,
                                json={"var": "ORCH_MCP_KEYED_TOKEN", "value": "tok-123"})  # fmt: skip
        self.assertEqual(200, done.status_code, done.text)
        keyed = next(s for s in done.json()["servers"] if s["name"] == "keyed")
        self.assertEqual(("ok", True, True), (keyed["status"], keyed["keys"][0]["set"], keyed["keys"][0]["stored"]))
        self.client.post("/api/mcp/keyed/remove", headers=self.headers, json={"forget_secrets": True})
        self.assertNotIn("ORCH_MCP_KEYED_TOKEN", self.studio.secrets.names())
        os.environ.pop("ORCH_MCP_KEYED_TOKEN", None)

    def test_the_developers_own_server_tested_once_shows_tested_in_every_project(self):
        self.client.post("/api/mcp", headers=self.headers,
                         json={"name": "tracker", "command": sys.executable, "args": [str(self.script)]})  # fmt: skip
        pid = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)}).json()["id"]
        seen = self.client.get(f"/api/projects/{pid}/mcp", headers=self.headers).json()["servers"]
        self.assertEqual([("tracker", "ok")], [(s["name"], s["status"]) for s in seen])

    def test_a_service_with_a_registered_app_is_added_by_claude_code_with_its_secret(self):
        catalog = self.client.get("/api/mcp/catalog", headers=self.headers).json()["items"]
        asana = next(i for i in catalog if i["id"] == "asana")
        self.assertEqual((True, 8080, "https://app.asana.com/0/my-apps"),
                         (asana["oauthClient"], asana["callbackPort"], asana["setupUrl"]))  # fmt: skip
        added = self.client.post(
            "/api/mcp", headers=self.headers,
            json={"catalog": "asana", "values": {"client_id": "1209", "client_secret": "shh-very-secret"}, "test": False},
        )  # fmt: skip
        self.assertEqual(200, added.status_code, added.text)
        self.assertEqual(("asana", "login"), (added.json()["added"], added.json()["next"]))
        written = (self.tmp / "userhome" / ".claude.json").read_text()
        self.assertIn('"clientId": "1209"', written)
        self.assertNotIn("shh-very-secret", written)
        self.assertEqual([], self.studio.secrets.names())

    def make_marketplace(self):
        plugins = self.tmp / "userhome" / ".claude" / "plugins"
        market = plugins / "marketplaces" / "team"
        tracker = market / "plugins" / "tracker"
        (tracker / "skills" / "triage").mkdir(parents=True)
        (tracker / "skills" / "triage" / "SKILL.md").write_text("---\nname: triage\n---\n")
        (tracker / "hooks").mkdir()
        (tracker / "hooks" / "hooks.json").write_text(json.dumps({"hooks": {"PreToolUse": []}}))
        (tracker / "assets").mkdir()
        (tracker / "assets" / "logo.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"/>')
        (tracker / ".mcp.json").write_text(json.dumps({"mcpServers": {"tracker": {"command": sys.executable,
                                                                                    "args": [str(self.script)]}}}))  # fmt: skip
        (market / "plugins" / "notes").mkdir(parents=True)
        (market / ".claude-plugin").mkdir(parents=True)
        (market / ".claude-plugin" / "marketplace.json").write_text(json.dumps({"name": "team", "plugins": [
            {"name": "tracker", "source": "./plugins/tracker", "description": "Issues", "version": "1.0.0"},
            {"name": "notes", "source": "./plugins/notes", "description": "No MCP here"},
            {"name": "remote", "source": {"source": "github", "repo": "acme/remote"}, "description": "Elsewhere"},
        ]}))  # fmt: skip
        (plugins / "known_marketplaces.json").write_text(json.dumps({"team": {
            "source": {"source": "github", "repo": "acme/team"}, "installLocation": str(market)}}))  # fmt: skip

    def test_plugins_of_the_marketplaces_bring_their_servers_through_claude_code(self):
        self.make_marketplace()
        view = self.client.get("/api/mcp/plugins", headers=self.headers).json()
        self.assertEqual([{"name": "team", "source": "acme/team", "plugins": 3}], view["marketplaces"])
        self.assertEqual(["tracker@team", "remote@team"], [i["id"] for i in view["items"]])
        tracker = view["items"][0]
        self.assertEqual(
            (["triage"], ["PreToolUse"], False), (tracker["skills"], tracker["hooks"], tracker["installed"])
        )
        self.assertTrue(tracker["iconData"].startswith("data:image/svg+xml;base64,"))
        self.assertFalse(view["items"][1]["known"])
        everything = self.client.get("/api/mcp/plugins?all=1", headers=self.headers).json()
        self.assertIn("notes@team", [i["id"] for i in everything["items"]])

        project = self.client.post("/api/mcp/plugins/install", headers=self.headers,
                                   json={"plugin": "tracker@team", "scope": "project"})  # fmt: skip
        self.assertEqual(400, project.status_code)
        done = self.client.post("/api/mcp/plugins/install", headers=self.headers, json={"plugin": "tracker@team"})
        self.assertEqual(200, done.status_code, done.text)
        self.assertEqual(("plugin:tracker:tracker", "ready"), (done.json()["added"], done.json()["next"]))
        server = next(s for s in done.json()["servers"] if s["name"] == "plugin:tracker:tracker")
        self.assertEqual(("plugin", "ok"), (server["scope"], server["status"]))
        self.assertTrue(self.client.get("/api/mcp/plugins", headers=self.headers).json()["items"][0]["installed"])
        bad = self.client.post("/api/mcp/plugins/marketplace", headers=self.headers, json={"source": "not a repo"})
        self.assertEqual(400, bad.status_code)
        added = self.client.post("/api/mcp/plugins/marketplace", headers=self.headers, json={"source": "acme/more"})
        self.assertEqual(200, added.status_code, added.text)

    def test_a_sign_in_on_another_computer_goes_through_claude_code(self):
        self.client.post("/api/mcp", headers=self.headers,
                         json={"name": "tracker", "command": sys.executable, "args": [str(self.script)], "test": False})  # fmt: skip
        started = self.client.post("/api/mcp/tracker/login", headers=self.headers, json={"mode": "link"})
        self.assertEqual(200, started.status_code, started.text)
        waiting = self.wait_login("/api/mcp/tracker/login", ("waiting",))
        for _ in range(50):
            if waiting["link"]:
                break
            import time

            time.sleep(0.1)
            waiting = self.client.get("/api/mcp/tracker/login", headers=self.headers).json()["login"]
        self.assertEqual("https://auth.example.com/authorize?client=orch", waiting["link"], waiting)
        bad = self.client.post("/api/mcp/tracker/login/paste", headers=self.headers, json={"url": "not an address"})
        self.assertEqual(400, bad.status_code)
        self.client.post("/api/mcp/tracker/login/paste", headers=self.headers,
                         json={"url": "http://localhost:4123/callback?code=abc"})  # fmt: skip
        done = self.wait_login("/api/mcp/tracker/login", ("done", "failed"))
        self.assertEqual("done", done["state"], done)
        servers = self.client.get("/api/mcp", headers=self.headers).json()["servers"]
        self.assertEqual("ok", servers[0]["status"])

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

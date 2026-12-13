"""What `orch init` can tell about a repository without an AI: languages, build tools, frameworks, commands, folders.

The scanner (infrastructure/project_scanner.py) fills a ProjectProfile from the files; this module turns it into the
text of the AGENTS.md blocks and the .orch/context files, and into the test suites of .orch/config.json. The init
skill then confirms and completes what needs reading the code (purpose, architecture, conventions, glossary).
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Command:
    action: str  # build, unit tests, integration tests, lint, run
    command: str
    source: str  # where it came from: "pom.xml", "package.json script test", "detected main method"


@dataclass(frozen=True)
class Folder:
    path: str
    files: int
    main_language: str
    role: str = ""  # source, tests, web, docs, scripts, config, compiled output...


@dataclass
class ProjectProfile:
    languages: list[tuple[str, int]] = field(default_factory=list)  # (language, files), most files first
    build_tools: list[str] = field(default_factory=list)  # Maven (mvnw), Gradle, npm, pip...
    frameworks: list[str] = field(default_factory=list)  # Spring Boot, JUnit 5, React, pytest...
    commands: list[Command] = field(default_factory=list)
    folders: list[Folder] = field(default_factory=list)
    ci: list[str] = field(default_factory=list)
    containers: list[str] = field(default_factory=list)
    commit_style: str = ""
    test_entry: str = ""  # e.g. walletddd.WalletTest (main-based tests)

    def command(self, action: str) -> Command | None:
        return next((c for c in self.commands if c.action == action), None)

    @property
    def empty(self) -> bool:
        return not self.languages


DETECTED = "Detectado pelo `orch init` em {day} a partir dos arquivos do repositório; a skill init confirma e completa."


def _table(header: tuple[str, ...], rows: list[tuple[str, ...]]) -> str:
    lines = ["| " + " | ".join(header) + " |", "| " + " | ".join("---" for _ in header) + " |"]
    lines += ["| " + " | ".join(r) + " |" for r in rows]
    return "\n".join(lines)


def stack_block(p: ProjectProfile, day: str) -> str:
    parts = [f"<!-- {DETECTED.format(day=day)} -->"]
    langs = ", ".join(f"{name} ({n} arquivos)" for name, n in p.languages[:5]) or "nenhuma linguagem reconhecida"
    parts.append(f"- Linguagens: {langs}.")
    parts.append(f"- Build: {', '.join(p.build_tools) or 'nenhuma ferramenta de build (compilação direta)'}.")
    if p.frameworks:
        parts.append(f"- Frameworks e bibliotecas: {', '.join(p.frameworks)}.")
    if p.containers:
        parts.append(f"- Contêineres: {', '.join(p.containers)}.")
    if p.ci:
        parts.append(f"- CI: {', '.join(p.ci)}.")
    if p.commands:
        parts.append("")
        parts.append(
            _table(("Ação", "Comando", "Origem"), [(c.action, f"`{c.command}`", c.source) for c in p.commands])
        )
    return "\n".join(parts)


def map_block(p: ProjectProfile, day: str) -> str:
    rows = [(f"`{f.path}/`", f.role or "-", f.main_language or "-", str(f.files)) for f in p.folders]
    if not rows:
        return ""
    return f"<!-- {DETECTED.format(day=day)} -->\n" + _table(("Pasta", "Papel", "Linguagem", "Arquivos"), rows)


def stack_context(p: ProjectProfile, day: str) -> str:
    return "# Stack\n\n" + stack_block(p, day) + "\n"


def testing_context(p: ProjectProfile, day: str) -> str:
    rows = []
    for action in ("unit tests", "integration tests", "e2e tests"):
        c = p.command(action)
        if c:
            rows.append((action.split()[0], f"`{c.command}`", c.source))
    tools = [f for f in p.frameworks if f in TEST_FRAMEWORKS]
    body = [
        f"# Testes\n\n<!-- {DETECTED.format(day=day)} A skill test lê este arquivo antes de planejar e de "
        f"executar. -->\n",
        f"Ferramentas de teste encontradas: {', '.join(tools) or 'nenhuma biblioteca de teste conhecida'}.",
    ]
    if p.test_entry:
        body.append(
            f"Os testes rodam pelo `main` de `{p.test_entry}`, sem JUnit: o `orch test-run` usa "
            f"`results: exit_code` (saída 0 = todos os casos do nível passaram)."
        )
    body.append("")
    body.append(
        _table(("Nível", "Comando", "Origem"), rows)
        if rows
        else "Nenhum comando de teste encontrado: a skill init descobre e registra aqui e em `test_suites`."
    )
    body.append("""
## Regras

1. Todo critério de aceite tem pelo menos um caso automatizado; feature exige unit e integration, bug e hotfix
   exigem integration (ajuste em `required_test_levels`).
2. O nome do teste (ou a mensagem da verificação) começa com o ID do caso: `TEST-3 ...`.
3. Teste de integração usa os adaptadores de verdade, sem mock do próprio código.
4. Cada teste cria e limpa os próprios dados; a ordem de execução não importa.
""")
    return "\n".join(body)


TEST_FRAMEWORKS = (
    "JUnit 5",
    "JUnit 4",
    "TestNG",
    "Mockito",
    "AssertJ",
    "RestAssured",
    "Testcontainers",
    "Jest",
    "Vitest",
    "Playwright",
    "Cypress",
    "pytest",
    "unittest",
    "Go test",
    "xUnit",
    "NUnit",
)


def test_suites(p: ProjectProfile) -> dict:
    """Test suites for .orch/config.json from the detected commands (a fresh repository gets these instead of the
    Orch Studio example suites)."""
    suites = {}
    for level, action in (("unit", "unit tests"), ("integration", "integration tests")):
        c = p.command(action)
        if not c:
            continue
        suite = {"run": c.command, "timeout": 900}
        if p.test_entry or not c.source.startswith(("pom.xml", "build.gradle")):
            suite["results"] = "exit_code"
        else:
            suite["reports"] = [
                "target/surefire-reports/TEST-*.xml"
                if "mvn" in c.command and level == "unit"
                else "target/failsafe-reports/TEST-*.xml"
                if "mvn" in c.command
                else "build/test-results/**/TEST-*.xml"
            ]
        suites[level] = suite
    return suites

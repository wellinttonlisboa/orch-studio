"""Reads the repository files to fill a ProjectProfile: no network, no AI, nothing executed but `git log`."""

from __future__ import annotations

import json
import re
import subprocess
from collections import Counter
from pathlib import Path

from ..domain.project_profile import Command, Folder, ProjectProfile

LANGUAGES = {
    ".java": "Java",
    ".kt": "Kotlin",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".py": "Python",
    ".go": "Go",
    ".cs": "C#",
    ".rb": "Ruby",
    ".php": "PHP",
    ".rs": "Rust",
    ".scala": "Scala",
    ".swift": "Swift",
    ".sql": "SQL",
    ".vue": "Vue",
}
SKIP = {
    ".git",
    ".orch",
    ".claude",
    "specs",
    "node_modules",
    "target",
    "build",
    "dist",
    "out",
    "bin",
    "obj",
    ".gradle",
    ".idea",
    ".vscode",
    "venv",
    ".venv",
    "__pycache__",
    ".next",
    "coverage",
    ".mvn",
}
ROLES = {
    "src": "código-fonte",
    "app": "código-fonte",
    "lib": "código-fonte",
    "pkg": "código-fonte",
    "internal": "código-fonte",
    "cmd": "executáveis",
    "test": "testes",
    "tests": "testes",
    "it": "testes",
    "e2e": "testes e2e",
    "web": "frontend",
    "frontend": "frontend",
    "client": "frontend",
    "ui": "frontend",
    "docs": "documentação",
    "doc": "documentação",
    "scripts": "scripts",
    "config": "configuração",
    "deploy": "deploy",
    "infra": "infraestrutura",
    "k8s": "infraestrutura",
    "migrations": "migrações",
    "db": "banco de dados",
    "examples": "exemplos",
    "ci": "CI",
}
MAX_FILES = 20000


def _walk(root: Path):
    stack, seen = [root], 0
    while stack and seen < MAX_FILES:
        folder = stack.pop()
        try:
            entries = list(folder.iterdir())
        except OSError:
            continue
        for entry in entries:
            if entry.name in SKIP or (entry.name.startswith(".") and entry.is_dir()):
                continue
            if entry.is_dir():
                stack.append(entry)
            elif entry.is_file():
                seen += 1
                yield entry


def _read(path: Path, limit: int = 400_000) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")[:limit]
    except OSError:
        return ""


class FileProjectScanner:
    def __init__(self, root: Path):
        self._root = root

    def scan(self) -> ProjectProfile:
        root, p = self._root, ProjectProfile()
        files = list(_walk(root))
        langs = Counter(LANGUAGES[f.suffix] for f in files if f.suffix in LANGUAGES)
        p.languages = langs.most_common()
        self._folders(p, files)
        has = lambda name: (root / name).exists()
        pom = _read(root / "pom.xml") if has("pom.xml") else ""
        gradle = "".join(_read(root / n) for n in ("build.gradle", "build.gradle.kts") if has(n))
        package = self._package(root / "package.json") if has("package.json") else {}
        pyproj = "".join(_read(root / n) for n in ("pyproject.toml", "requirements.txt", "setup.py") if has(n))
        if pom:
            mvn = "./mvnw" if has("mvnw") else "mvn"
            p.build_tools.append("Maven" + (" (wrapper mvnw)" if has("mvnw") else ""))
            p.commands += [
                Command("build", f"{mvn} -q -B package -DskipTests", "pom.xml"),
                Command("unit tests", f"{mvn} -q -B test", "pom.xml"),
            ]
            if "failsafe" in pom:
                p.commands.append(Command("integration tests", f"{mvn} -q -B verify", "pom.xml (failsafe)"))
        if gradle:
            gw = "./gradlew" if has("gradlew") else "gradle"
            p.build_tools.append("Gradle" + (" (wrapper gradlew)" if has("gradlew") else ""))
            p.commands += [
                Command("build", f"{gw} build -x test", "build.gradle"),
                Command("unit tests", f"{gw} test", "build.gradle"),
            ]
        if package:
            manager = "pnpm" if has("pnpm-lock.yaml") else "yarn" if has("yarn.lock") else "npm"
            p.build_tools.append(manager)
            scripts = package.get("scripts") or {}
            for action, names in (
                ("build", ("build",)),
                ("unit tests", ("test", "test:unit")),
                ("integration tests", ("test:integration", "test:it")),
                ("e2e tests", ("test:e2e", "e2e")),
                ("lint", ("lint",)),
                ("run", ("dev", "start")),
            ):
                name = next((n for n in names if n in scripts), None)
                if name:
                    p.commands.append(
                        Command(
                            action,
                            f"{manager} run {name}" if name != "test" else f"{manager} test",
                            f"package.json script {name}",
                        )
                    )
        if pyproj:
            p.build_tools.append("Python (pip)")
            if "pytest" in pyproj or (root / "tests").is_dir():
                p.commands.append(Command("unit tests", "python -m pytest -q", "pyproject/requirements"))
        if has("go.mod"):
            p.build_tools.append("Go modules")
            p.commands += [
                Command("build", "go build ./...", "go.mod"),
                Command("unit tests", "go test ./...", "go.mod"),
            ]
        if any(f.suffix in (".csproj", ".sln") for f in files):
            p.build_tools.append(".NET")
            p.commands += [
                Command("build", "dotnet build", "*.csproj"),
                Command("unit tests", "dotnet test", "*.csproj"),
            ]
        if has("Makefile"):
            p.build_tools.append("Make")
            targets = re.findall(r"^([a-zA-Z][\w-]*):", _read(root / "Makefile"), re.M)
            for action, name in (("build", "build"), ("unit tests", "test"), ("lint", "lint")):
                if name in targets and not p.command(action):
                    p.commands.append(Command(action, f"make {name}", "Makefile"))
        if not p.build_tools and langs.get("Java"):
            self._plain_java(p, files)
        p.frameworks = self._frameworks(pom + gradle, package, pyproj, files)
        p.containers = [
            n
            for n in (
                "Dockerfile",
                "docker-compose.yml",
                "docker-compose.yaml",
                "compose.yaml",
                "docker-compose.test.yml",
            )
            if has(n)
        ]
        p.ci = [
            n
            for n, path in (
                ("GitLab CI", ".gitlab-ci.yml"),
                ("GitHub Actions", ".github/workflows"),
                ("Jenkins", "Jenkinsfile"),
                ("Azure Pipelines", "azure-pipelines.yml"),
            )
            if has(path)
        ]
        p.commit_style = self._commit_style()
        return p

    @staticmethod
    def _package(path: Path) -> dict:
        try:
            return json.loads(_read(path))
        except ValueError:
            return {}

    def _folders(self, p: ProjectProfile, files: list[Path]) -> None:
        by_top: dict[str, list[Path]] = {}
        for f in files:
            rel = f.relative_to(self._root)
            if len(rel.parts) > 1:
                by_top.setdefault(rel.parts[0], []).append(rel)
        for top, items in sorted(by_top.items()):
            p.folders.append(self._folder(top, items))
            if top in ("src", "app", "packages", "services", "modules") and len(items) > 1:
                subs: dict[str, list[Path]] = {}
                for rel in items:
                    if len(rel.parts) > 2:
                        subs.setdefault(rel.parts[1], []).append(rel)
                for sub, sub_items in sorted(subs.items())[:12]:
                    p.folders.append(self._folder(f"{top}/{sub}", sub_items))

    @staticmethod
    def _folder(path: str, items: list[Path]) -> Folder:
        langs = Counter(LANGUAGES[i.suffix] for i in items if i.suffix in LANGUAGES)
        name = path.split("/")[-1].lower()
        role = ROLES.get(name, "")
        if not role and any("test" in part.lower() for part in path.split("/")):
            role = "testes"
        return Folder(path, len(items), langs.most_common(1)[0][0] if langs else "", role)

    def _plain_java(self, p: ProjectProfile, files: list[Path]) -> None:
        """Java compiled with javac (no Maven/Gradle): a test class with a main method, in the biggest module."""
        java = [f.relative_to(self._root) for f in files if f.suffix == ".java"]
        modules = Counter("/".join(f.parts[:2]) if len(f.parts) > 2 else f.parts[0] for f in java)
        p.build_tools.append("javac (sem Maven ou Gradle)")
        candidates = []
        for rel in java:
            if not rel.stem.endswith(("Test", "Tests")):
                continue
            text = _read(self._root / rel, 200_000)
            if re.search(r"public\s+static\s+void\s+main\s*\(", text):
                module = "/".join(rel.parts[:2]) if len(rel.parts) > 2 else rel.parts[0]
                package = re.search(r"^\s*package\s+([\w.]+)\s*;", text, re.M)
                candidates.append(
                    (modules[module], module, f"{package.group(1)}.{rel.stem}" if package else rel.stem, rel)
                )
        if not candidates:
            src = Counter(f.parts[0] for f in java).most_common(1)[0][0] if java else "src"
            p.commands.append(Command("build", f"javac -d bin $(find {src} -name '*.java')", "detected .java files"))
            return
        _, module, entry, rel = max(candidates, key=lambda c: (c[0], -len(str(c[3]))))
        compile_cmd = f"javac -d bin $(find {module} -name '*.java')"
        p.test_entry = entry
        run = f"{compile_cmd} && java -cp bin {entry}"
        others = [c[2] for c in candidates if c[2] != entry]
        origin = f"main method of {rel.as_posix()}" + (f" (also found: {', '.join(others)})" if others else "")
        p.commands += [
            Command("build", compile_cmd, f"{modules[module]} .java files in {module}"),
            Command("unit tests", run, origin),
            Command("integration tests", run, origin),
        ]

    @staticmethod
    def _frameworks(build: str, package: dict, py: str, files: list[Path]) -> list[str]:
        found = []
        checks = [
            ("Spring Boot", "spring-boot" in build),
            ("JUnit 5", "junit-jupiter" in build),
            ("JUnit 4", "<artifactId>junit</artifactId>" in build),
            ("Mockito", "mockito" in build),
            ("AssertJ", "assertj" in build),
            ("RestAssured", "rest-assured" in build),
            ("Testcontainers", "testcontainers" in build),
            ("Lombok", "lombok" in build),
            ("Flyway", "flyway" in build),
            ("Liquibase", "liquibase" in build),
            ("Keycloak", "keycloak" in build),
        ]
        deps = {**(package.get("dependencies") or {}), **(package.get("devDependencies") or {})}
        for name, key in (
            ("React", "react"),
            ("Next.js", "next"),
            ("Vue", "vue"),
            ("Angular", "@angular/core"),
            ("Express", "express"),
            ("NestJS", "@nestjs/core"),
            ("Jest", "jest"),
            ("Vitest", "vitest"),
            ("Playwright", "@playwright/test"),
            ("Cypress", "cypress"),
            ("ESLint", "eslint"),
            ("TypeScript", "typescript"),
        ):
            checks.append((name, key in deps))
        for name, key in (("Django", "django"), ("FastAPI", "fastapi"), ("Flask", "flask"), ("pytest", "pytest")):
            checks.append((name, key in py.lower()))
        found = [name for name, ok in checks if ok]
        if not build and any(f.suffix == ".java" for f in files) and not found:
            found.append("Java puro (sem frameworks declarados)")
        return found

    def _commit_style(self) -> str:
        try:
            out = subprocess.run(
                ["git", "log", "-20", "--format=%s"], cwd=self._root, capture_output=True, text=True, timeout=10
            ).stdout
        except (OSError, subprocess.SubprocessError):
            return ""
        subjects = [s for s in out.splitlines() if s.strip()]
        if not subjects:
            return ""
        conventional = sum(
            bool(re.match(r"^(feat|fix|chore|docs|refactor|test|build|ci)(\(.+\))?!?:", s)) for s in subjects
        )
        card = sum(bool(re.match(r"^#?[A-Z0-9]+-?\d+\b", s)) for s in subjects)
        if conventional >= len(subjects) / 2:
            return "Conventional Commits (feat:, fix: ...)"
        if card >= len(subjects) / 2:
            return "card no início da mensagem"
        return f'livre (exemplo: "{subjects[0][:60]}")'

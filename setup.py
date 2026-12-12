"""Build hook: ships the kit files (templates, context, configuration, skills, CI jobs) inside the package,
so `orch init` can prepare a repository from an installed CLI. The kit folders stay the single source."""
import sys
from pathlib import Path

from setuptools import setup
from setuptools.command.build_py import build_py

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "scripts"))
from orchstudio.infrastructure.kit import iter_assets  # noqa: E402


class BuildWithKit(build_py):
    def run(self):
        super().run()
        assets = Path(self.build_lib) / "orchstudio" / "assets"
        for source, target in iter_assets(HERE):
            kit_path = source.relative_to(HERE)
            destination = assets / kit_path
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(source.read_bytes())


setup(cmdclass={"build_py": BuildWithKit})

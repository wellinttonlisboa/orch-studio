"""CLI i18n catalog parity for terminal messages."""

import unittest

from orchstudio.interface import cli_i18n


class CliI18nTest(unittest.TestCase):
    def test_desktop_install_keys_exist_in_every_catalog(self):
        keys = (
            "cli.app.install.native",
            "cli.app.install.fallback.no_swiftc",
            "cli.app.install.fallback.compile_failed",
        )
        for lang in ("en", "es", "pt"):
            catalog = cli_i18n._CATALOGS[lang]
            for key in keys:
                self.assertIn(key, catalog, f"missing {key} in {lang}")


if __name__ == "__main__":
    unittest.main()

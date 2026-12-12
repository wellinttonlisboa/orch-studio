"""Stands in for PMD/Checkstyle/ESLint: writes a SARIF 2.1.0 report. A major issue exists until fixed.flag exists."""

import json
import os
from pathlib import Path

results = [
    {
        "ruleId": "UnusedPrivateField",
        "level": "warning",
        "message": {"text": "Avoid unused private fields."},
        "locations": [
            {
                "physicalLocation": {
                    "artifactLocation": {"uri": "src/main/java/app/Fatura.java"},
                    "region": {"startLine": 12},
                }
            }
        ],
    }
]
if os.environ.get("FAKE_SCAN_MAJOR") == "1" and not Path("fixed.flag").exists():
    results.append(
        {
            "ruleId": "AvoidCatchingNPE",
            "level": "error",
            "message": {"text": "Avoid catching NullPointerException; check for null instead."},
            "locations": [
                {
                    "physicalLocation": {
                        "artifactLocation": {"uri": "src/main/java/app/LimiteService.java"},
                        "region": {"startLine": 42},
                    }
                }
            ],
        }
    )
if os.environ.get("FAKE_SCAN_CLEAN") == "1":
    results = []
Path("target").mkdir(exist_ok=True)
Path("target/pmd.sarif.json").write_text(
    json.dumps({"version": "2.1.0", "runs": [{"tool": {"driver": {"name": "PMD"}}, "results": results}]})
)

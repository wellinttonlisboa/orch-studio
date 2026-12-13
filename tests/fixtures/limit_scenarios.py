"""Integration scenarios against the running API. Writes a JUnit report like Failsafe or Playwright would.

Each test name starts with the test case id (TEST-n), which is how the engine links it to the test plan.
"""

import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
from xml.sax.saxutils import quoteattr

BASE = os.environ["API_URL"]


def post(path, body, token="test-token"):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(BASE + path, json.dumps(body).encode(), headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status
    except urllib.error.HTTPError as error:
        return error.code


SCENARIOS = [
    ("TEST-1 amount within the limit is accepted", lambda: post("/payments", {"amount": 500}), 201),
    ("TEST-2 amount above the limit is blocked", lambda: post("/payments", {"amount": 1500}), 422),
    ("TEST-2 amount exactly at the limit is accepted", lambda: post("/payments", {"amount": 1000}), 201),
    ("TEST-3 request without token is rejected", lambda: post("/payments", {"amount": 10}, token=None), 401),
    ("TEST-3 request with an invalid token is rejected", lambda: post("/payments", {"amount": 10}, token="x"), 401),
    ("health endpoint answers", lambda: urllib.request.urlopen(BASE + "/actuator/health", timeout=5).status, 200),
]
EXPECTED = json.loads(os.environ.get("EXPECTED_OVERRIDES", "{}"))

rows, failures = [], 0
for name, call, expected in SCENARIOS:
    expected = EXPECTED.get(name, expected)
    started = time.time()
    status = call()
    seconds = time.time() - started
    body = ""
    if status != expected:
        failures += 1
        body = f"<failure message={quoteattr(f'expected {expected}, got {status}')}/>"
    rows.append(f'<testcase classname="PaymentLimitIT" name={quoteattr(name)} time="{seconds:.3f}">{body}</testcase>')
Path("reports").mkdir(exist_ok=True)
Path("reports/it.xml").write_text(
    f'<testsuites><testsuite name="PaymentLimitIT" tests="{len(rows)}" failures="{failures}">'
    + "".join(rows)
    + "</testsuite></testsuites>",
    encoding="utf-8",
)
print(f"{len(rows)} scenario(s), {failures} failure(s)")
raise SystemExit(1 if failures else 0)

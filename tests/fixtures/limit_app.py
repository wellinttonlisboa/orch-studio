"""A tiny HTTP API used by the engine tests: a real process the test suite brings up and tears down."""

import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

TOKEN = "Bearer test-token"
LIMIT = 1000


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/actuator/health":
            return self._send(200, {"status": "UP"})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/payments":
            return self._send(404, {"error": "not found"})
        if self.headers.get("Authorization") != TOKEN:
            return self._send(401, {"error": "unauthorized"})
        length = int(self.headers.get("Content-Length") or 0)
        try:
            amount = float(json.loads(self.rfile.read(length) or b"{}").get("amount"))
        except (ValueError, TypeError):
            return self._send(400, {"error": "invalid amount"})
        if amount > LIMIT:
            return self._send(422, {"error": "limit exceeded"})
        self._send(201, {"status": "created", "amount": amount})

    def log_message(self, *args):
        sys.stderr.write("access " + (args[0] % args[1:]) + "\n")


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()

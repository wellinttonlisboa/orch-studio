/**
 * Minimal orch serve API for screenshot / local preview (listens on 4317).
 */
import http from "node:http";
import {
  attention,
  boardCards,
  commandPalette,
  health,
  notifications,
  profile,
  projects,
  session,
  summaryFor,
} from "./app-screenshot-api.mjs";

const PORT = Number(process.env.ORCH_API_PORT || 4317);

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const method = req.method ?? "GET";

  if (path.endsWith("/stream") && method === "GET") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    res.write(":ok\n\n");
    return;
  }

  if (path === "/api/session" && method === "GET") return send(res, 200, session);
  if (path === "/api/projects" && method === "GET") return send(res, 200, projects);
  if (path === "/api/profile" && method === "GET") return send(res, 200, profile);
  if (path === "/api/attention" && method === "GET") return send(res, 200, attention);
  if (path === "/api/notifications" && method === "GET") return send(res, 200, notifications);
  if (path === "/api/command-palette" && method === "GET") return send(res, 200, commandPalette);

  const summaryMatch = /^\/api\/projects\/([^/]+)\/summary$/.exec(path);
  if (summaryMatch && method === "GET") return send(res, 200, summaryFor(summaryMatch[1]));

  const healthMatch = /^\/api\/projects\/([^/]+)\/health$/.exec(path);
  if (healthMatch && method === "GET") return send(res, 200, health);

  const cardsMatch = /^\/api\/projects\/([^/]+)\/cards$/.exec(path);
  if (cardsMatch && method === "GET") return send(res, 200, boardCards);

  send(res, 404, { error: "fixture-miss", path });
});

server.listen(PORT, "127.0.0.1", () => {
  console.error(`mock orch api on http://127.0.0.1:${PORT}`);
});

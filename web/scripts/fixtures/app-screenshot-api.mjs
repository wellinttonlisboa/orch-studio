/** JSON fixtures for Playwright screenshots of the production build (mocked /api). */

export const SCREENSHOT_TOKEN = "screenshot-fixture-token";

export const session = { version: "2.13.0", port: 4317, editor: "" };

export const profile = {
  user: "dev@test",
  name: "Wellintton Lisboa",
  email: "wlisboa@example.com",
  login: "wl",
  host: "localhost",
  client: "orch",
  since: "2026-01-01",
  fromGit: true,
  avatar: null,
};

export const projects = [
  {
    id: "demo",
    name: "orch-demo",
    path: "/tmp/demo",
    initialized: true,
    exists: true,
    git: true,
    branch: "main",
    files_outdated: 0,
    owner: "dev@test",
    owner_name: "Wellintton",
  },
  {
    id: "calc",
    name: "calculator",
    path: "/tmp/calc",
    initialized: true,
    exists: true,
    git: true,
    branch: "main",
    files_outdated: 0,
    owner: "dev@test",
    owner_name: "Wellintton",
  },
];

const summaryBase = {
  today: "2026-12-13",
  days: ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"],
  open: 18,
  waiting: 3,
  agents: 1,
  blocked: 0,
  openByDay: [12, 14, 15, 16, 17, 18, 18],
  costByDay: [0, 0.2, 1.1, 0.5, 2.0, 3.2, 6.5],
  cost: 13.5,
  costBefore: 11.2,
  developers: [{ user: "dev@test", name: "Wellintton", initials: "WL" }],
  sprint: { id: "S1", day: 6, workingDays: 10 },
  stack: "Python · FastAPI",
  findingsOpen: 0,
  lastActivityAt: "2026-12-13T12:00:00Z",
  live: { card: "OD-29", text: "Implementing" },
  doctorPending: 0,
};

export function summaryFor(pid) {
  return { ...summaryBase, waiting: pid === "demo" ? 3 : 0, agents: pid === "demo" ? 1 : 0 };
}

export const health = {
  ok: true,
  reasons: [],
  pending: [],
  warnings: [],
  checks: [],
  checked: "2026-12-13T12:00:00Z",
  version: "2.13.0",
  sprint: { id: "S1", name: "Sprint 1", start: "2026-12-08", end: "2026-12-19", days: 10 },
};

export const attention = {
  total: 3,
  projects: [{ pid: "demo", projectName: "orch-demo", count: 3 }],
  items: [
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-33",
      title: "Daily PIX transfer limit",
      type: "feature",
      phase: "quality",
      kind: "decision",
      ask: "Approve the test plan",
      since: "",
      ageSeconds: 720,
      href: "/p/demo/c/OD-33",
    },
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-12",
      title: "Export statement as CSV",
      type: "bug",
      phase: "review",
      kind: "decision",
      ask: "Confirm release criteria",
      since: "",
      ageSeconds: 3600,
      href: "/p/demo/c/OD-12",
    },
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-08",
      title: "Hotfix login timeout",
      type: "hotfix",
      phase: "tasks",
      kind: "workflow",
      ask: "Answer the agent question",
      since: "",
      ageSeconds: 7200,
      href: "/p/demo/c/OD-08",
    },
  ],
};

export const notifications = { items: [], total: 0, unread: 3, actionUnread: 3 };

export const commandPalette = { items: [] };

export const boardCards = [];

/**
 * @param {import('playwright').Page} page
 */
export async function installScreenshotApiMocks(page) {
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    if (path.endsWith("/stream")) {
      await route.abort();
      return;
    }

    if (path === "/api/session" && req.method() === "GET") {
      await route.fulfill({ contentType: "application/json", body: JSON.stringify(session) });
      return;
    }
    if (path === "/api/projects" && req.method() === "GET") {
      await route.fulfill({ json: projects });
      return;
    }
    if (path === "/api/profile" && req.method() === "GET") {
      await route.fulfill({ json: profile });
      return;
    }
    if (path === "/api/attention" && req.method() === "GET") {
      await route.fulfill({ json: attention });
      return;
    }
    if (path === "/api/notifications" && req.method() === "GET") {
      await route.fulfill({ json: notifications });
      return;
    }
    if (path === "/api/command-palette" && req.method() === "GET") {
      await route.fulfill({ json: commandPalette });
      return;
    }
    const summaryMatch = /^\/api\/projects\/([^/]+)\/summary$/.exec(path);
    if (summaryMatch && req.method() === "GET") {
      await route.fulfill({ json: summaryFor(summaryMatch[1]) });
      return;
    }
    const healthMatch = /^\/api\/projects\/([^/]+)\/health$/.exec(path);
    if (healthMatch && req.method() === "GET") {
      await route.fulfill({ json: health });
      return;
    }
    const cardsMatch = /^\/api\/projects\/([^/]+)\/cards$/.exec(path);
    if (cardsMatch && req.method() === "GET") {
      await route.fulfill({ json: boardCards });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "fixture-miss", path }),
    });
  });
}

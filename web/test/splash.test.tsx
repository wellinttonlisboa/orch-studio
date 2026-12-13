/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioApi } from "../src/application/ports.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import * as schema from "../src/infrastructure/schemas.ts";
import { SplashScreen } from "../src/ui/pages/SplashScreen.tsx";
import { formatBootstrapError, runSplashBootstrap } from "../src/ui/splash/run-bootstrap.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const project = {
  id: "demo",
  name: "demo",
  path: "/tmp/demo",
  initialized: true,
  exists: true,
  git: true,
  owner: "dev@test",
  ownerName: "Dev",
};

const profile = {
  owner: "dev@test",
  name: "Dev",
  email: "dev@test",
  avatar: "",
  shortcuts: {},
};

const server = setupServer(
  http.get("http://localhost/api/session", () =>
    HttpResponse.json({ version: "2.13.0", port: 4317, editor: "cursor" }),
  ),
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "cursor" })),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("SplashScreen", () => {
  beforeEach(() => {
    setLang("en");
    try {
      localStorage.setItem("orch-studio-lang", "en");
    } catch {
      /* jsdom */
    }
  });

  it("mostra o estado Sem a chave", () => {
    render(<SplashScreen mode="token" stepIndex={0} stepsDone={false} version="" reducedMotion replayKey={1} />);
    expect(screen.getByText(/link.*orch serve/i)).toBeInTheDocument();
    expect(screen.getByText(/#token=/i)).toBeInTheDocument();
  });

  it("mostra erro de servidor com retry e detalhes", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <SplashScreen
        mode="error"
        stepIndex={1}
        stepsDone={false}
        version=""
        reducedMotion
        replayKey={2}
        errorDetail="GET /api/session → falhou"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/could not reach orch serve/i);
    await user.click(screen.getByRole("button", { name: /Try again/i }));
    expect(onRetry).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: /Show details/i }));
    expect(screen.getByText(/GET \/api\/session → falhou/i)).toBeInTheDocument();
  });

  it("mostra progresso ao iniciar", () => {
    render(
      <SplashScreen mode="booting" stepIndex={2} stepsDone={false} version="2.13.0" reducedMotion replayKey={3} />,
    );
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByText(/loading your projects/i)).toBeInTheDocument();
    expect(screen.getByText(/orch 2\.13\.0/i)).toBeInTheDocument();
  });

  it("honra movimento reduzido via classe estática", () => {
    const { container } = render(
      <SplashScreen mode="booting" stepIndex={0} stepsDone={false} version="" reducedMotion replayKey={4} />,
    );
    expect(container.querySelector(".splash-static")).toBeTruthy();
  });
});

describe("runSplashBootstrap", () => {
  it("carrega sessão, projetos e perfil com Zod", async () => {
    const parsedProjects = schema.project.array().parse([project]);
    const api = {
      session: vi.fn(async () => ({ version: "2.13.0", port: 4317, editor: "" })),
      projects: vi.fn(async () => parsedProjects),
      profile: vi.fn(async () => profile),
      health: vi.fn(async () => ({ ok: true, checks: [], pending: [] })),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const steps: number[] = [];
    const result = await runSplashBootstrap(
      api,
      queryClient,
      { pathname: "/p/demo", search: "", reducedMotion: true },
      (p) => steps.push(p.stepIndex),
    );
    expect(result.version).toBe("2.13.0");
    expect(api.session).toHaveBeenCalled();
    expect(api.projects).toHaveBeenCalled();
    expect(api.profile).toHaveBeenCalled();
    expect(api.health).toHaveBeenCalled();
    expect(steps.length).toBeGreaterThan(0);
  });

  it("falha quando a sessão não responde", async () => {
    server.use(http.get("/api/session", () => HttpResponse.error()));
    const api = {
      session: async () => {
        const res = await fetch("/api/session");
        if (!res.ok) throw new Error("Network");
        return res.json();
      },
      projects: vi.fn(),
      profile: vi.fn(),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    await expect(
      runSplashBootstrap(api, queryClient, { pathname: "/", search: "", reducedMotion: true }, () => {}),
    ).rejects.toThrow();
    expect(formatBootstrapError(new Error("Network"))).toMatch(/GET \/api\/session → Network/);
    expect(formatBootstrapError(new Error("Network"))).toMatch(/orch serve/i);
  });

  it("usa MSW na rota /api/session", async () => {
    const res = await fetch("http://localhost/api/session");
    const data = (await res.json()) as { version: string };
    expect(data.version).toBe("2.13.0");
  });
});

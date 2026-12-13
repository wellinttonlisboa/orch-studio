import { describe, expect, it } from "vitest";
import { href, parseRoute, routePid } from "../src/ui/router/hrefs.ts";

describe("parseRoute", () => {
  it("mapeia rotas atuais do studio", () => {
    expect(parseRoute("/", "")).toEqual({ name: "projects" });
    expect(parseRoute("/p/wallet-a1", "")).toEqual({
      name: "home",
      pid: "wallet-a1",
      newCard: false,
      sprint: null,
    });
    expect(parseRoute("/p/wallet-a1/new", "?sprint=3")).toEqual({
      name: "home",
      pid: "wallet-a1",
      newCard: true,
      sprint: "3",
    });
    expect(parseRoute("/p/wallet-a1/c/42/plan", "?step=test-design")).toEqual({
      name: "card",
      pid: "wallet-a1",
      card: "42",
      screen: "plan",
      step: "test-design",
    });
    expect(parseRoute("/p/wallet-a1/c/42/review", "?s=guided&layer=all&file=x")).toEqual({
      name: "review",
      pid: "wallet-a1",
      card: "42",
      section: "guided",
      layer: "all",
      file: "x",
    });
    expect(parseRoute("/terminal", "?view=journal&term=abc")).toEqual({
      name: "terminal",
      journal: true,
      term: "abc",
    });
  });

  it("reserva rotas das telas novas", () => {
    expect(parseRoute("/splash", "")).toEqual({ name: "splash" });
    expect(parseRoute("/connection-error", "")).toEqual({ name: "connection-error" });
    expect(parseRoute("/settings", "?section=profile")).toEqual({ name: "settings", section: "profile" });
    expect(parseRoute("/notifications", "")).toEqual({ name: "notifications" });
    expect(parseRoute("/p/x/doctor", "")).toEqual({ name: "doctor", pid: "x" });
    expect(parseRoute("/more", "")).toEqual({ name: "more", pid: null });
    expect(parseRoute("/p/wallet-a1/more", "")).toEqual({ name: "more", pid: "wallet-a1" });
    expect(parseRoute("/rota-desconhecida", "")).toEqual({ name: "not-found" });
  });

  it("href gera os mesmos caminhos", () => {
    expect(href.more()).toBe("/more");
    expect(href.more("p")).toBe("/p/p/more");
    expect(href.home("p")).toBe("/p/p");
    expect(href.card("p", "1", "plan", "test-design")).toBe("/p/p/c/1/plan?step=test-design");
    expect(routePid(parseRoute("/p/p", ""))).toBe("p");
    expect(routePid(parseRoute("/", ""))).toBeNull();
  });
});

// MCP servers of a project: where each one comes from, whether it answers, and which of its tools the agents may call.

import type { StatusTone } from "../shared/ui/ds/tones.ts";

export type McpScope = "project" | "local" | "user" | "plugin";
export type McpTransport = "stdio" | "http" | "sse";
export type McpStatus = "ok" | "needs_login" | "missing_key" | "error" | "untested" | "off";
export type McpToolKind = "read" | "write";

export interface McpTool {
  name: string;
  description: string;
  kind: McpToolKind;
  allowed: boolean;
}

export interface McpKey {
  name: string; // what the server reads (a variable or header); empty when used in the address or arguments
  var: string; // the environment variable it comes from
  set: boolean;
  stored?: boolean; // kept in the system keychain
}

export interface McpServer {
  name: string;
  scope: McpScope;
  source: string;
  transport: McpTransport;
  address: string;
  editable: boolean;
  enabled: boolean;
  status: McpStatus;
  error: string;
  checkedAt: string;
  keys: McpKey[];
  tools: McpTool[];
  login: boolean; // a remote server: it can take a sign-in in the browser
  auth?: McpAuth | null; // who signed in, when someone did
}

/** Who signed in to a remote server: Orch Studio itself (tokens in the keychain) or Claude Code. */
export interface McpAuth {
  by: "orch" | "claude";
  issuer: string;
  expiresAt: number; // unix seconds; 0 when unknown
  signedInAt: number;
  renews: boolean;
}

export interface McpCounts {
  all: number;
  you: number;
  bad: number;
  ok: number;
  off: number;
}

export type McpLoginState = "idle" | "starting" | "waiting" | "checking" | "done" | "failed" | "cancelled";

export interface McpLogin {
  name: string;
  mode: "browser" | "link";
  state: McpLoginState;
  link: string;
  error: string;
  hint?: string; // what happened to a pasted address while the sign-in still waits
  by?: "" | "orch" | "claude"; // who runs the sign-in
  redirect?: string; // where the browser comes back to (Orch Studio's own sign-in)
}

export interface McpList {
  servers: McpServer[];
  counts: McpCounts;
  added?: string | null;
  next?: "login" | "ready" | null;
  login?: McpLogin | null;
}

export const NO_MCP: McpList = { servers: [], counts: { all: 0, you: 0, bad: 0, ok: 0, off: 0 } };

export type McpCategory = "code" | "tasks" | "docs" | "data" | "design" | "monitoring" | "browser" | "other";
export const MCP_CATEGORIES: McpCategory[] = ["code", "tasks", "docs", "data", "design", "monitoring", "browser"];

export interface McpInput {
  id: string;
  prompt: string;
  type: "secret" | "string";
  required: boolean;
}

/** A server to add: one Orch Studio recommends, or one found in the official MCP registry. */
export interface McpCatalogItem {
  id: string;
  name: string;
  description: string;
  category: McpCategory;
  publisher: string;
  website: string;
  icon: string; // Simple Icons slug
  iconData: string; // data: URI from the registry, cached by orch serve
  official: boolean;
  source: "catalog" | "registry";
  version: string;
  transport: McpTransport;
  address: string;
  oauth: boolean;
  oauthClient: boolean; // the service signs in only an app the developer registered (client id and secret)
  redirect: string; // Orch Studio's return address, to register the app with
  setupUrl: string;
  inputs: McpInput[];
  vars: string[];
  added: boolean;
  status: string;
}

/** A Claude Code plugin that brings MCP servers (and maybe skills, commands, agents, hooks). */
export interface McpPlugin {
  id: string; // name@marketplace
  name: string;
  marketplace: string;
  description: string;
  version: string;
  author: string;
  category: string;
  iconData: string;
  installed: boolean;
  scope: string;
  known: boolean; // contents known before installing
  mcp: { name: string; address: string; remote: boolean }[];
  skills: string[];
  commands: string[];
  agents: string[];
  hooks: string[];
}

export interface McpPlugins {
  marketplaces: { name: string; source: string; plugins: number }[];
  items: McpPlugin[];
}

export interface McpRegistryPage {
  items: McpCatalogItem[];
  next: string;
}

/** What adding needs: nothing (one click), values (a short form) or a sign-in after adding. */
/** Every value it asks for is optional (a key that only raises a limit, say). */
export function onlyOptional(item: McpCatalogItem): boolean {
  return item.inputs.length > 0 && item.inputs.every((i) => !i.required);
}

export function addNeeds(item: McpCatalogItem): "values" | "login" | "nothing" {
  if (item.inputs.length) return "values";
  return item.oauth ? "login" : "nothing";
}

export function matchesCatalog(item: McpCatalogItem, q: string, category: McpCategory | "all"): boolean {
  if (category !== "all" && item.category !== category) return false;
  const text = q.trim().toLowerCase();
  if (!text) return true;
  return [item.name, item.description, item.publisher, item.id].some((v) => v.toLowerCase().includes(text));
}

export type McpAction = "test" | "enable" | "tool" | "remove" | "secret" | "signout";

export interface McpAddInput {
  name: string;
  scope: "project" | "local" | "user";
  catalog?: string;
  registry?: string;
  values?: Record<string, string>;
  transport: McpTransport;
  command: string;
  args: string[];
  url: string;
  keys: { name: string; var: string }[];
  test: boolean;
}

/** The status filter of the list: needs you (login, key, untested), error, answering, off. */
export type McpFilter = "all" | "you" | "bad" | "ok" | "idle";

export const MCP_STATUS_TONE: Record<McpStatus, StatusTone> = {
  ok: "ok",
  needs_login: "you",
  missing_key: "you",
  untested: "you",
  error: "bad",
  off: "neutral",
};

export const MCP_STATUS_LABEL: Record<McpStatus, string> = {
  ok: "ui.mcp.status.ok",
  needs_login: "ui.mcp.status.needs.login",
  missing_key: "ui.mcp.status.missing.key",
  untested: "ui.mcp.status.untested",
  error: "ui.mcp.status.error",
  off: "ui.mcp.status.off",
};

export const MCP_SCOPES: { key: McpScope; label: string; sub: string }[] = [
  { key: "project", label: "ui.mcp.scope.project", sub: "ui.mcp.scope.project.sub" },
  { key: "local", label: "ui.mcp.scope.local", sub: "ui.mcp.scope.local.sub" },
  { key: "user", label: "ui.mcp.scope.user", sub: "ui.mcp.scope.user.sub" },
  { key: "plugin", label: "ui.mcp.scope.plugin", sub: "ui.mcp.scope.plugin.sub" },
];

export function matchesFilter(server: McpServer, filter: McpFilter): boolean {
  const tone = MCP_STATUS_TONE[server.status];
  if (filter === "all") return true;
  if (filter === "idle") return server.status === "off";
  return tone === filter;
}

export function matchesQuery(server: McpServer, q: string): boolean {
  const text = q.trim().toLowerCase();
  if (!text) return true;
  return (
    server.name.toLowerCase().includes(text) ||
    server.address.toLowerCase().includes(text) ||
    server.tools.some((t) => t.name.toLowerCase().includes(text))
  );
}

export function groupByScope(servers: McpServer[]): { scope: McpScope; servers: McpServer[] }[] {
  return MCP_SCOPES.map((s) => ({ scope: s.key, servers: servers.filter((x) => x.scope === s.key) })).filter(
    (g) => g.servers.length > 0,
  );
}

export function toolSummary(server: McpServer): { total: number; writes: number; allowed: number } {
  return {
    total: server.tools.length,
    writes: server.tools.filter((t) => t.kind === "write").length,
    allowed: server.tools.filter((t) => t.allowed).length,
  };
}

/** What a server that needs the developer is waiting for, in one line (or "" when nothing). */
export function needs(server: McpServer): string {
  if (server.status === "missing_key")
    return server.keys
      .filter((k) => !k.set)
      .map((k) => k.var)
      .join(", ");
  if (server.status === "error") return server.error;
  return "";
}

/** Suggested environment variable for a key the server reads: ORCH_MCP_<SERVER>_<NAME>. */
export function suggestVar(server: string, key: string): string {
  const clean = (s: string) =>
    s
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  const name = clean(key) === "AUTHORIZATION" ? "TOKEN" : clean(key);
  return ["ORCH_MCP", clean(server), name].filter(Boolean).join("_");
}

export const MCP_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

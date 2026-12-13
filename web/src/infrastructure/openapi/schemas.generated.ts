// Gerado por npm run openapi:zod — não editar à mão.
import { makeApi, Zodios, type ZodiosOptions } from "@zodios/core";
import { z } from "zod";

const SessionOut = z
  .object({
    version: z.string(),
    port: z.number().int(),
    editor: z.string().optional().default(""),
  })
  .passthrough();
const AttentionProjectCount = z
  .object({ pid: z.string(), projectName: z.string(), count: z.number().int() })
  .passthrough();
const AttentionItem = z
  .object({
    pid: z.string(),
    projectName: z.string(),
    card: z.string(),
    title: z.string(),
    type: z.string(),
    phase: z.string(),
    kind: z.enum(["decision", "failure", "wait", "workflow", "project", "doctor"]),
    ask: z.string(),
    since: z.string().optional().default(""),
    ageSeconds: z.union([z.number(), z.null()]).optional(),
    href: z.string(),
  })
  .passthrough();
const AttentionResponse = z
  .object({
    projects: z.array(AttentionProjectCount),
    items: z.array(AttentionItem),
    total: z.number().int(),
  })
  .passthrough();
const NotificationItem = z
  .object({
    id: z.string(),
    pid: z.string(),
    projectName: z.string(),
    card: z.string(),
    title: z.string(),
    text: z.string(),
    kind: z.enum(["you", "bad", "ok"]),
    type: z.string(),
    since: z.string().optional().default(""),
    ageSeconds: z.union([z.number(), z.null()]).optional(),
    day: z.string().optional().default(""),
    unread: z.boolean().optional().default(true),
    href: z.string(),
  })
  .passthrough();
const NotificationsResponse = z
  .object({
    items: z.array(NotificationItem),
    total: z.number().int(),
    unread: z.number().int(),
    actionUnread: z.number().int(),
  })
  .passthrough();
const NotificationsReadBody = z
  .object({
    id: z.union([z.string(), z.null()]),
    all: z.boolean().default(false),
  })
  .partial()
  .passthrough();
const ValidationError = z
  .object({
    loc: z.array(z.union([z.string(), z.number()])),
    msg: z.string(),
    type: z.string(),
    input: z.unknown().optional(),
    ctx: z.object({}).partial().passthrough().optional(),
  })
  .passthrough();
const HTTPValidationError = z
  .object({ detail: z.array(ValidationError) })
  .partial()
  .passthrough();
const CommandPaletteItem = z
  .object({
    id: z.string(),
    group: z.string(),
    label: z.string(),
    hint: z.string().optional().default(""),
    icon: z.string().optional().default("file"),
    href: z.string().optional().default(""),
    tone: z.union([z.enum(["you", "agent", "neutral"]), z.null()]).optional(),
    pid: z.string().optional().default(""),
  })
  .passthrough();
const CommandPaletteResponse = z.object({ items: z.array(CommandPaletteItem) }).passthrough();
const LocateCandidate = z
  .object({
    path: z.string(),
    name: z.string(),
    origin: z.string().optional().default(""),
    score: z.number().int(),
    reason: z.string(),
  })
  .passthrough();
const LocateResponse = z.object({ candidates: z.array(LocateCandidate) }).passthrough();
const RelocateBody = z.object({ path: z.string() }).passthrough();
const LiveFeedOut = z
  .object({
    running: z.boolean().default(false),
    items: z.array(z.object({}).partial().passthrough()),
  })
  .partial()
  .passthrough();

export const schemas = {
  SessionOut,
  AttentionProjectCount,
  AttentionItem,
  AttentionResponse,
  NotificationItem,
  NotificationsResponse,
  NotificationsReadBody,
  ValidationError,
  HTTPValidationError,
  CommandPaletteItem,
  CommandPaletteResponse,
  LocateCandidate,
  LocateResponse,
  RelocateBody,
  LiveFeedOut,
};

const endpoints = makeApi([
  {
    method: "get",
    path: "/:full_path",
    alias: "static_or_index__full_path__get",
    requestFormat: "json",
    parameters: [
      {
        name: "full_path",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/:path",
    alias: "api_get_api__path__get",
    requestFormat: "json",
    parameters: [
      {
        name: "path",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/:path",
    alias: "api_post_api__path__post",
    requestFormat: "json",
    parameters: [
      {
        name: "path",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/attention",
    alias: "api_attention_api_attention_get",
    requestFormat: "json",
    response: AttentionResponse,
  },
  {
    method: "get",
    path: "/api/command-palette",
    alias: "api_command_palette_api_command_palette_get",
    requestFormat: "json",
    response: CommandPaletteResponse,
  },
  {
    method: "get",
    path: "/api/notifications",
    alias: "api_notifications_api_notifications_get",
    requestFormat: "json",
    response: NotificationsResponse,
  },
  {
    method: "post",
    path: "/api/notifications/read",
    alias: "api_notifications_read_api_notifications_read_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: NotificationsReadBody,
      },
    ],
    response: NotificationsResponse,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/cards/:card/live",
    alias: "api_card_live_api_projects__pid__cards__card__live_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "card",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: LiveFeedOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/locate",
    alias: "api_locate_api_projects__pid__locate_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: LocateResponse,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/relocate",
    alias: "api_relocate_api_projects__pid__relocate_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ path: z.string() }).passthrough(),
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/stream",
    alias: "project_stream_api_projects__pid__stream_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/session",
    alias: "api_session_api_session_get",
    requestFormat: "json",
    response: SessionOut,
  },
]);

export const api = new Zodios(endpoints);

export function createApiClient(baseUrl: string, options?: ZodiosOptions) {
  return new Zodios(baseUrl, endpoints, options);
}

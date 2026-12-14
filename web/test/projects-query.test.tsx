import { describe, expect, it, vi } from "vitest";
import type { StudioApi } from "../src/application/ports.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { projectsQueryOptions } from "../src/infrastructure/query/options.ts";
import * as schema from "../src/infrastructure/schemas.ts";

const sample = [
  {
    id: "demo",
    name: "demo",
    path: "/tmp/demo",
    initialized: true,
    exists: true,
    git: true,
    owner: "dev@test",
    ownerName: "Dev",
  },
];

describe("TanStack Query — projects", () => {
  it("validates response with Zod via fetchQuery", async () => {
    const parsed = schema.project.array().parse(sample);
    const api = {
      projects: vi.fn(async () => parsed),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const data = await queryClient.fetchQuery(projectsQueryOptions(api));
    expect(data).toHaveLength(1);
    expect(api.projects).toHaveBeenCalledOnce();
  });
});

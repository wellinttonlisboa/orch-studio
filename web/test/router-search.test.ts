import { createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import { expect, it } from "vitest";
import { routeOf } from "../src/ui/router/navigation.tsx";

async function locationAt(url: string) {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  await router.load();
  return router.state.location;
}

it("reads the query of a TanStack location, which parses location.search into an object", async () => {
  expect(routeOf(await locationAt("/terminal?view=journal&term=t1"))).toEqual({
    name: "terminal",
    journal: true,
    term: "t1",
  });
  expect(routeOf(await locationAt("/terminal"))).toEqual({ name: "terminal", journal: false, term: null });
});

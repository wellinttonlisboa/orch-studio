import { Outlet, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { StudioApp } from "../StudioApp.tsx";

const rootRoute = createRootRoute({
  component: Outlet,
});

const app = StudioApp;

const shellRoutes = [
  createRoute({ getParentRoute: () => rootRoute, path: "/", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/splash", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/connection-error", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/pair", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/settings", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/notifications", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/attention", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/more", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/terminal", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/mcp", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/sprints", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/sprints/$sprintId", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/new", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/doctor", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/more", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/sprints", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/sprints/$sprintId", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/files", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/knowledge", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/sessions", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/sessions/$sessionId", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/c/$card", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/c/$card/live", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/c/$card/review", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "/p/$pid/c/$card/$screen", component: app }),
  createRoute({ getParentRoute: () => rootRoute, path: "$", component: app }),
];

export const routeTree = rootRoute.addChildren(shellRoutes);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

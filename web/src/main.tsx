// Composition root: adapters, Query, Router e Studio.
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Studio } from "./application/studio.ts";
import { createStudioQueryClient } from "./infrastructure/query/client.ts";
import { HttpStudioApi, SseLiveEvents, TokenStore } from "./infrastructure/http.ts";
import { StudioProvider } from "./ui/context.tsx";
import "./ui/styles.css";
import { lang, t } from "./ui/i18n/index.ts";
import { router } from "./ui/router/tanstack-tree.tsx";

const root = createRoot(document.getElementById("root")!);
const token = TokenStore.take();

if (!token) {
  root.render(
    <main style={{ padding: 48, maxWidth: 620 }}>
      <h1>Orch Studio</h1>
      <p style={{ color: "#a1a1aa", lineHeight: 1.6 }}>
        {t(
          "Abra o link que o orch serve mostrou no terminal. Ele traz a chave desta sessão, e só quem abriu o servidor tem esse link.",
        )}
      </p>
    </main>,
  );
} else {
  const queryClient = createStudioQueryClient();
  const studio = new Studio(new HttpStudioApi(token, "", lang), new SseLiveEvents(token), queryClient);

  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <StudioProvider studio={studio}>
          <RouterProvider router={router} />
        </StudioProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}

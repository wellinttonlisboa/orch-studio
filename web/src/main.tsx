// Composition root: adapters, Query, Router e Studio.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TokenStore } from "./infrastructure/http.ts";
import { BootstrapRoot } from "./ui/splash/BootstrapRoot.tsx";
import { installDesktopBootFromUrl } from "./ui/splash/desktop-handoff.ts";
import "./ui/styles.css";

installDesktopBootFromUrl();

const root = createRoot(document.getElementById("root")!);
const token = TokenStore.take();

root.render(
  <StrictMode>
    <BootstrapRoot token={token} />
  </StrictMode>,
);

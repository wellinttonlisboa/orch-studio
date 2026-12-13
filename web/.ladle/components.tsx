import type { GlobalProvider } from "@ladle/react";
import { setLang, type Lang } from "../src/ui/i18n/index.ts";
import "../src/ui/styles.css";

function langFromUrl(): Lang {
  const q = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const raw = q.get("lang");
  if (raw === "en" || raw === "es") return raw;
  if (raw === "pt" || raw === "pt-BR") return "pt";
  return "pt";
}

setLang(langFromUrl());

export const Provider: GlobalProvider = ({ children }) => (
  <div className="min-h-screen bg-bg p-8 font-sans text-text">{children}</div>
);

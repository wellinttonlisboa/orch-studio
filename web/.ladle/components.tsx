import type { GlobalProvider } from "@ladle/react";
import { useLayoutEffect } from "react";
import { setLang, type Lang } from "../src/ui/i18n/index.ts";
import "../src/ui/styles.css";

function langFromUrl(): Lang {
  const q = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const raw = q.get("lang");
  if (raw === "en" || raw === "es") return raw;
  if (raw === "pt" || raw === "pt-BR") return "pt";
  return "pt";
}

const previewCanvas =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mode") === "preview";

export const Provider: GlobalProvider = ({ children }) => {
  const search = typeof window !== "undefined" ? window.location.search : "";
  useLayoutEffect(() => {
    setLang(langFromUrl());
  }, [search]);

  return (
    <div
      className={`min-h-screen bg-bg font-sans text-text ${previewCanvas ? "min-w-[1440px] p-0" : "p-8"}`}
    >
      {children}
    </div>
  );
};
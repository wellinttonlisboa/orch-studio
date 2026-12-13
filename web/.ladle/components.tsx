import type { GlobalProvider } from "@ladle/react";
import { setLang } from "../src/ui/i18n/index.ts";
import "../src/ui/styles.css";

setLang("pt");

export const Provider: GlobalProvider = ({ children }) => (
  <div className="min-h-screen bg-bg p-8 font-sans text-text">{children}</div>
);

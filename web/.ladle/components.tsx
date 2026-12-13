import type { GlobalProvider } from "@ladle/react";
import "../src/ui/styles.css";

export const Provider: GlobalProvider = ({ children }) => (
  <div className="min-h-screen bg-bg p-8 font-sans text-text">{children}</div>
);

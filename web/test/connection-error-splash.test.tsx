/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, beforeEach } from "vitest";
import { ConnectionErrorSplash } from "../src/ui/splash/ConnectionErrorSplash.tsx";
import { CONNECTION_ERROR_STORAGE_KEY } from "../src/ui/splash/run-bootstrap.ts";
import { setLang } from "../src/ui/i18n/index.ts";

describe("ConnectionErrorSplash", () => {
  beforeEach(() => {
    setLang("en");
    sessionStorage.clear();
  });

  it("renders full-screen splash error without app chrome copy", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(CONNECTION_ERROR_STORAGE_KEY, "GET /api/session → refused");
    render(<ConnectionErrorSplash />);
    expect(screen.getByRole("alert")).toHaveTextContent(/could not reach orch serve/i);
    await user.click(screen.getByRole("button", { name: /Show details/i }));
    expect(screen.getByText(/GET \/api\/session → refused/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Try again/i })).toBeInTheDocument();
  });
});

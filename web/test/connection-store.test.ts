/** @vitest-environment node */
import { describe, expect, it, beforeEach } from "vitest";
import {
  getConnectionState,
  markConnectionOffline,
  markConnectionSuccess,
  markInvalidSessionKey,
  markNoWebBuild,
  connectionActionsLocked,
  reconnectMaxAttempts,
} from "../src/infrastructure/connection/connection-store.ts";

describe("connection-store", () => {
  beforeEach(() => {
    markConnectionSuccess();
  });

  it("locks actions when offline", () => {
    markConnectionOffline();
    expect(getConnectionState().mode).toBe("offline");
    expect(connectionActionsLocked()).toBe(true);
  });

  it("stores doctor fix for no-build", () => {
    markNoWebBuild("cd web && npm ci && npm run build");
    expect(getConnectionState().mode).toBe("no-build");
    expect(getConnectionState().webUiFix).toContain("npm run build");
  });

  it("tracks invalid key separately", () => {
    markInvalidSessionKey();
    expect(getConnectionState().mode).toBe("invalid-key");
    expect(reconnectMaxAttempts()).toBeGreaterThan(0);
  });
});

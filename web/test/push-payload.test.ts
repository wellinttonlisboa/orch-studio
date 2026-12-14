import { describe, expect, it } from "vitest";
import { pushNotificationContent } from "../src/pwa/pushPayload.ts";

describe("pushNotificationContent", () => {
  it("renders push.needs_you with project and type", () => {
    const out = pushNotificationContent({
      code: "push.needs_you",
      params: {
        projectName: "orch-demo",
        card: "OD-09",
        title: "Pix payment",
        type: "Validate staging",
      },
      url: "/p/orch-demo/c/OD-09/review",
      tag: "orch-demo/OD-09/you",
    });
    expect(out.title).toBe("Pix payment");
    expect(out.body).toBe("orch-demo · Validate staging");
    expect(out.data.url).toBe("/p/orch-demo/c/OD-09/review");
    expect(out.tag).toBe("orch-demo/OD-09/you");
  });

  it("falls back when payload is empty", () => {
    const out = pushNotificationContent(null);
    expect(out.title).toBe("Orch Studio");
    expect(out.body).toBe("");
  });
});

import { expect, test } from "@playwright/test";

test.describe("navegação SPA", () => {
  test.skip(!process.env.ORCH_STUDIO_E2E, "defina ORCH_STUDIO_E2E=1 com orch serve ou vite em execução");

  test("deep link /terminal e voltar com history", async ({ page }) => {
    await page.goto("/");
    await page.goto("/terminal");
    await expect(page).toHaveURL(/\/terminal/);
    await page.goBack();
    await expect(page).toHaveURL(/\/(\?.*)?$/);
  });
});

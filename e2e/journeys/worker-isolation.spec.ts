import { expect, test } from "../fixtures/test.js";
import { LandingPage } from "../pages/landing.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { FIXED_SESSION_CODE } from "../support/fixed-secure-random.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

test.describe("worker environment", () => {
  test("every page has the fixed preview origin and the join link starts with it", async ({
    page,
    serverControl,
  }) => {
    await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
    await serverControl.releaseFixedSession();
    const landing = new LandingPage(page);
    await landing.open();
    expect(await page.evaluate((): string => window.location.origin)).toBe(PREVIEW_ORIGIN);
    await page.getByRole("button", { name: "New training" }).click();
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await expect(preparation.link()).toHaveAttribute(
      "href",
      `${PREVIEW_ORIGIN}/d/${FIXED_SESSION_CODE}`,
    );
    const second = await page.context().newPage();
    await second.goto("/");
    expect(await second.evaluate((): string => window.location.origin)).toBe(PREVIEW_ORIGIN);
  });

  test("the test process reaches its own worker's servers, not the browser origin", async ({
    request,
    serverControl,
    workerServers,
  }) => {
    expect(workerServers.previewOrigin).not.toBe(PREVIEW_ORIGIN);
    expect(serverControl.servers).toBe(workerServers);
    const health = await request.get(`${workerServers.apiOrigin}/api/health`);
    expect(health.ok()).toBe(true);
    const throughPreview = await request.get(`${workerServers.previewOrigin}/api/health`);
    expect(throughPreview.ok()).toBe(true);
    const created = await serverControl.createSession();
    expect(created.sessionCode).toBe(FIXED_SESSION_CODE);
  });
});

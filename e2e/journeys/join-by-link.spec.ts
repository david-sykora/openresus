import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { LandingPage } from "../pages/landing.page.js";

/** An address a scanner's link may carry; the field reads only the path. */
const APPLIANCE_ORIGIN = "http://10.42.0.1";

const PHONE_SMALL = { width: 360, height: 740 } as const;
const DESKTOP = { width: 1280, height: 800 } as const;

/** A device link of exactly 60 characters (the host is padded). */
function longLink(code: string): string {
  const path = `/d/${code}`;
  const origin = `http://${"h".repeat(60 - "http://".length - path.length)}`;
  return `${origin}${path}`;
}

test.describe("join a session with a device link", () => {
  test("LN-30 a link typed key by key and Enter opens the device picker of the session", async ({
    page,
    session,
  }) => {
    await pinDeviceClient(page);
    const landing = new LandingPage(page);
    await landing.open();
    await landing.scan(`${APPLIANCE_ORIGIN}/d/${session.sessionCode}`, true);
    await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}`);
  });

  test("LN-30 a link with a device id and a trailing slash opens the device picker, not the device", async ({
    page,
    session,
  }) => {
    await pinDeviceClient(page);
    const landing = new LandingPage(page);
    await landing.open();
    await landing.scan(`${APPLIANCE_ORIGIN}/d/${session.sessionCode}/monitor-b8/`, true);
    await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}`);
  });

  test("LN-30 without Enter nothing is submitted until Connect is pressed, and the field then shows only the code", async ({
    page,
    session,
  }) => {
    await pinDeviceClient(page);
    const landing = new LandingPage(page);
    await landing.open();
    await landing.scan(`${APPLIANCE_ORIGIN}/d/${session.sessionCode.toLowerCase()}`, false);
    await expect(landing.codeField()).toHaveValue(
      `${APPLIANCE_ORIGIN.toUpperCase()}/D/${session.sessionCode}`,
    );
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await landing.connectButton().click();
    await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
  });

  test("LN-30 a link to a session that does not exist shows the code in the field and the not found message", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await landing.open();
    await landing.scan(`${APPLIANCE_ORIGIN}/d/ZZZZZZ`, true);
    await expect(page.getByRole("alert")).toHaveText("No training with this code exists.");
    await expect(landing.codeField()).toHaveValue("ZZZZZZ");
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("LN-30 a link without a valid code stays as typed, shows invalid code and sends no request", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await landing.open();
    const sessionRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/")) {
        sessionRequests.push(request.url());
      }
    });
    await landing.scan(`${APPLIANCE_ORIGIN}/d/AB3K9`, true);
    await expect(page.getByRole("alert")).toHaveText("This is not a valid training code.");
    await expect(landing.codeField()).toHaveValue(`${APPLIANCE_ORIGIN.toUpperCase()}/D/AB3K9`);
    expect(sessionRequests).toEqual([]);
  });

  test("LN-28 a typed code is still cut at six characters and Enter joins", async ({
    page,
    session,
  }) => {
    await pinDeviceClient(page);
    const landing = new LandingPage(page);
    await landing.open();
    await landing.scan(`${session.sessionCode.toLowerCase()}xyz`, false);
    await expect(landing.codeField()).toHaveValue(session.sessionCode);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
  });

  for (const size of [PHONE_SMALL, DESKTOP]) {
    test(`LN-28 a 60-character link changes neither the size of the field and its row nor the page width at ${String(size.width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      const landing = new LandingPage(page);
      await landing.open();
      const link = longLink("AB3K9Q");
      expect(link).toHaveLength(60);
      const before = {
        field: await landing.sizeOf(landing.codeField()),
        row: await landing.sizeOf(landing.codeRow()),
        button: await landing.sizeOf(landing.connectButton()),
      };
      await landing.scan(link, false);
      await expect(landing.codeField()).toHaveValue(link.toUpperCase());
      expect({
        field: await landing.sizeOf(landing.codeField()),
        row: await landing.sizeOf(landing.codeRow()),
        button: await landing.sizeOf(landing.connectButton()),
      }).toEqual(before);
      const widths = await landing.pageWidths();
      expect(widths.document).toBe(size.width);
      expect(widths.viewport).toBe(size.width);
      expect(await landing.scrollsHorizontally()).toBe(false);
    });
  }
});

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { runDeviceStateScene } from "../support/device-state-steps.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";

const COMPACT = { width: 1180, height: 820 } as const;

/** The name of a device in a row: the model name and the last four hex digits of the instance id. */
const DEVICE_NAME = /MonitorL15 [0-9a-f]{4}/u;

test.describe("device-state rows", () => {
  test("NX-03 PACER, capture, SYNC and a failed NIBP at the tablet are rows of the Debriefing with the device as source", async ({
    browser,
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(300_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await runDeviceStateScene(session, serverControl, device);

    // The panel gets a context of its own, whose clock runs, so axe can use timers.
    const panelContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
    try {
      const page = await panelContext.newPage();
      await page.setViewportSize(COMPACT);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const debriefing = new DebriefingPage(page);
      await debriefing.openFrame();
      await debriefing.showChronology();

      // RATE up at 0 mA is a change, the first 10 mA starts the pacing, 20 mA is a change, 12 s later it is set.
      const started = debriefing.entry("Pacing started · Demand · 70/min · 10 mA");
      await expect(started).toBeVisible();
      await expect(started).toContainText(DEVICE_NAME);
      await expect(debriefing.entry("Pacing changed · Demand · 70/min · 20 mA")).toContainText(
        DEVICE_NAME,
      );
      await expect(debriefing.entry("Pacing set · Demand · 70/min · 20 mA")).toContainText(
        DEVICE_NAME,
      );
      await expect(debriefing.entry("Pacing stopped")).toContainText(DEVICE_NAME);
      await expect(debriefing.entry("Sync on")).toContainText(DEVICE_NAME);
      await expect(debriefing.entry("NIBP failed: Motion")).toContainText(DEVICE_NAME);
      // The capture is what the patient did, so its source is "patient", not the device or the server.
      const capture = debriefing.entry(/Mechanical capture|Electrical capture/u);
      await expect(capture).toContainText("patient");
      await expect(capture).not.toContainText(DEVICE_NAME);

      // The raw pacingChanged entries are not rows: the five pacing events are derived.
      await expect(debriefing.entry(/^\S*Pacing (on|off)/u)).toHaveCount(0);

      const texts = await debriefing.region().locator("button[id^='debrief-row-']").allInnerTexts();
      const order = [
        "Pacing started",
        "Pacing changed · Demand · 70/min · 20 mA",
        "Mechanical capture",
        "Pacing set",
        "Pacing stopped",
        "Sync on",
        "NIBP failed",
      ].map((text) => texts.findIndex((row) => row.includes(text)));
      expect(order.every((index) => index >= 0)).toBe(true);
      expect([...order].sort((left, right) => left - right)).toEqual(order);

      await expectNoAxeViolations(page);
    } finally {
      await panelContext.close();
    }
  });
});

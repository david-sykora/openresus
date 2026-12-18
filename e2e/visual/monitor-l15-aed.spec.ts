import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";

/** The setup profile whose device starts in AED mode: channel 1 on `Paddles` (L15-PWR-010, OQ-276). */
const AED_PROFILE_ID = "aed-training";

/** Time from ANALYZE to the decision, and a fixed point inside the 200 J charge (L15-AED-013, L15-MAN-012). */
const ANALYSIS_MS = 5_400;
const CHARGING_AT_MS = 2_000;

/** `No shock advised` and `Start CPR` without a countdown, and a margin inside the first second of the countdown. */
const NO_SHOCK_MS = 2_300;
const START_CPR_MS = 400;
const COUNTDOWN_AT_MS = 500;

test.beforeEach(requireVisualContainer);

/** Puts the pads on the patient and lets the patient show a rhythm of the catalogue. */
async function prepare(session: TestSession, rhythmId: string): Promise<void> {
  await session.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse(rhythmId) });
  await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
}

/** Opens the device in AED mode and boots it. */
async function bootAed(session: TestSession, page: MonitorL15Page): Promise<void> {
  await page.open(session.sessionCode, AED_PROFILE_ID);
  await page.boot();
}

test.describe("MonitorL15 AED panels at a frozen session time", () => {
  test("L15-AED-012 Push ANALYZE panel", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await prepare(session, "vf");
    await bootAed(session, device);
    await expect(device.menuPanel()).toContainText("Push ANALYZE");
    await expectScreenshot(page, "aed-push-analyze-panel");
  });

  test("L15-AED-016 SHOCK ADVISED panel with the bar partly filled", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await prepare(session, "vf");
    await bootAed(session, device);
    await device.press("ANALYZE");
    await device.advance(ANALYSIS_MS + CHARGING_AT_MS);
    await expect(device.menuPanel()).toContainText("SHOCK ADVISED!");
    await expectScreenshot(page, "aed-shock-advised-panel");
  });

  test("L15-AED-022 CPR countdown panel", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await prepare(session, "sinus");
    await bootAed(session, device);
    await device.press("ANALYZE");
    await device.advance(ANALYSIS_MS + NO_SHOCK_MS + START_CPR_MS + COUNTDOWN_AT_MS);
    await expect(device.menuPanel()).toContainText("2:00");
    await expectScreenshot(page, "aed-cpr-countdown-panel");
  });
});

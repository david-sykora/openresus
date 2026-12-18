import type { EcgPathologyValue } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { advanceToQuietFrame } from "../support/l15-quiet-frame.js";
import { startSession } from "../support/monitor-c3-journey-steps.js";
import { SINUS_RATE_BPM } from "../support/monitor-c3-steps.js";
import { bootOnEcg12Cable } from "../support/twelve-lead-c3-steps.js";
import { INFERIOR_RCA, chooseIschemia } from "../support/twelve-lead-panel-steps.js";
import {
  NSTE_LATERAL,
  PROXIMAL_LAD_ACUTE,
  SETTLE_MS,
  HR_SHOWN_MS,
  acceptDefaultPrompts,
  attachSinusOnCable,
  bootOnTwelveLeadCable,
  setPathology,
  waitForView,
} from "../support/twelve-lead-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { Page } from "@playwright/test";

/**
 * Page time that lets the sweep of curve field 1 of the MonitorC3 run over the whole width of its
 * field after the monitoring view is complete, in ms.
 */
const SWEEP_FILLED_MS = 6_000;

/**
 * Page time after the heart rate shows at which the MonitorL15 baseline is taken, in ms: the sweep
 * fills about 5 s of lead II, with the head of the sweep short of the right edge, and the frame stays 5 s or more before the oximeter message
 * `SpO2: No Sensor Detected`, which appears 20 s after power on (L15-SPO-001).
 */
const L15_SWEEP_MS = 1_000;

test.beforeEach(requireVisualContainer);

/** The booted device and the 12-lead view of its page. */
interface L15Scene {
  readonly device: MonitorL15Page;
  readonly view: TwelveLeadPage;
}

/** A booted MonitorL15 on the 12-lead cable with sinus rhythm at 75 per minute and the pathology `value` set before it joined. */
async function startL15(
  page: Page,
  session: TestSession,
  value: EcgPathologyValue,
): Promise<L15Scene> {
  await setPathology(session.instructor, value);
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode);
  await device.boot();
  await attachSinusOnCable(session.instructor, SINUS_RATE_BPM, "twelveLead");
  await device.advance(HR_SHOWN_MS);
  // The shown rate is an average of the last beats; with a tall ST segment the detector reads 76.
  await expect(device.area("hr")).toContainText(/\d\d/u);
  return { device, view: new TwelveLeadPage(page) };
}

test.describe("MonitorL15 and MonitorC3 with an ECG pathology at a frozen session time", () => {
  test("IC-02 IC-04 the MonitorL15 home screen with the inferior RCA preset: ST elevation in lead II of channel 1", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await chooseIschemia(await context.newPage(), session, serverControl, INFERIOR_RCA);
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await bootOnTwelveLeadCable(device, session.instructor, SINUS_RATE_BPM);
    await device.advance(L15_SWEEP_MS);
    await advanceToQuietFrame(device);
    await expect(device.messageArea()).toHaveText("");
    await expect(device.leadLabel()).toContainText("II");
    await expectScreenshot(page, "stemi-inferior", "monitor-l15");
  });

  test("IC-02 IC-04 the MonitorC3 monitoring view with the inferior RCA preset: ST elevation in lead II of curve field 1", async ({
    page,
    context,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await chooseIschemia(
      await context.newPage(),
      { ...started.created, instructor: started.instructor },
      serverControl,
      INFERIOR_RCA,
    );
    const device = new MonitorC3Page(page);
    await device.open(started.created.sessionCode);
    await bootOnEcg12Cable(device, started.instructor);
    await device.advance(SWEEP_FILLED_MS);
    await device.releaseFocus();
    await device.advanceToQuietFrame();
    await expectScreenshot(page, "stemi-inferior", "monitor-c3");
  });

  test("TL-03 TL-04 TL-05 TL-06 TL-09 the 12-lead view of the acute proximal LAD STEMI at the default ST value", async ({
    page,
    session,
  }) => {
    const { device, view } = await startL15(page, session, PROXIMAL_LAD_ACUTE);
    await acceptDefaultPrompts(device);
    await waitForView(device, view);
    await advanceToQuietFrame(device);
    await expect(view.cells()).toHaveCount(13);
    await expectScreenshot(page, "twelve-lead-view-stemi-proximal-lad", "monitor-l15");
  });

  test("TL-03 TL-04 TL-05 TL-06 TL-08 the 12-lead view of the lateral NSTE preset", async ({
    page,
    session,
  }) => {
    const { device, view } = await startL15(page, session, NSTE_LATERAL);
    await acceptDefaultPrompts(device);
    await waitForView(device, view);
    await advanceToQuietFrame(device);
    await expect(view.cells()).toHaveCount(13);
    await expectScreenshot(page, "twelve-lead-view-nste-lateral", "monitor-l15");
  });

  test("TL-11 the list of two records, newest first", async ({ page, session }) => {
    const { device, view } = await startL15(page, session, PROXIMAL_LAD_ACUTE);
    await acceptDefaultPrompts(device);
    await waitForView(device, view);
    await view.closeButton().click();
    // The second 12-lead of the patient record skips both prompts.
    await device.press("12-LEAD");
    await device.advance(SETTLE_MS);
    await waitForView(device, view);
    await view.closeButton().click();
    await view.recordsButton().click();
    await expect(view.listRows()).toHaveCount(2);
    await advanceToQuietFrame(device);
    await expectScreenshot(page, "twelve-lead-records-list", "monitor-l15");
  });
});

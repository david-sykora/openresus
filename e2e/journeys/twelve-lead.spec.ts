import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { expectRowsInOrder } from "../support/journey-steps.js";
import { PANEL_VIEWPORT, startSession } from "../support/monitor-c3-journey-steps.js";
import { SINUS_RATE_BPM } from "../support/monitor-c3-steps.js";
import {
  bootOnEcg12Cable,
  measureFromPreview,
  measureWithDefaults,
} from "../support/twelve-lead-c3-steps.js";
import { acquireOnBoth, bootPair, joinPair } from "../support/twelve-lead-lockstep.js";
import { INFERIOR_RCA, PROXIMAL_LAD, chooseIschemia } from "../support/twelve-lead-panel-steps.js";
import {
  ACQUIRE_MS,
  ANALYZE_MS,
  SETTLE_MS,
  bootOnTwelveLeadCable,
  enterAgeAndSex,
  waitForView,
} from "../support/twelve-lead-steps.js";

/**
 * The header of the sheet in English (TL-06) with age 58 and `male` entered; the acquisition time
 * is the device clock.
 */
const HEADER_AGE_58_MALE =
  /^12-lead ECG #1, HR 75\/min, 25 mm\/s, 10 mm\/mV, 0\.05–150 Hz, Acquired \d\d:\d\d:\d\d, Age 58, male$/u;

/** The header after a 12-lead ECG with both values unset: each carries the mark "(default)" (TL-06, C3-L12-029). */
const HEADER_DEFAULTS =
  /^12-lead ECG #1, HR 75\/min, 25 mm\/s, 10 mm\/mV, 0\.05–150 Hz, Acquired \d\d:\d\d:\d\d, Age 50 \(default\), male \(default\)$/u;

test.describe("12-lead from the control panel to the device and the shared view", () => {
  test("L15-L12-003 L15-L12-004 L15-L12-007 L15-L12-015 TL-06 TL-12 the MonitorL15 12-lead of an acute STEMI preset opens the view, Escape closes it and Records (1) reopens it", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await chooseIschemia(page, session, serverControl, PROXIMAL_LAD);

    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await bootOnTwelveLeadCable(device, session.instructor, SINUS_RATE_BPM);
    const view = new TwelveLeadPage(devicePage);
    await expect(view.recordsButton()).toHaveCount(0);

    await enterAgeAndSex(device, 58, "Male");
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await waitForView(device, view);
    expect(await view.headerText()).toMatch(HEADER_AGE_58_MALE);
    await expect(view.recordsButton()).toHaveText("Records (1)");

    await devicePage.keyboard.press("Escape");
    await expect(view.sheet()).toHaveCount(0);
    await view.recordsButton().click();
    await view.listRow(1).click();
    await expect(view.sheet()).toBeVisible();
    expect(await view.headerText()).toMatch(HEADER_AGE_58_MALE);
  });

  test("C3-L12-021 C3-L12-026 C3-L12-029 C3-L12-035 C3-L12-037 C3-L12-040 TL-06 the MonitorC3 12-lead ECG of the same preset opens the view with Print, the defaults are marked, and Cont. gives a second record", async ({
    page,
    context,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await chooseIschemia(
      page,
      { ...started.created, instructor: started.instructor },
      serverControl,
      PROXIMAL_LAD,
    );

    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorC3Page(devicePage);
    await device.open(started.created.sessionCode);
    await bootOnEcg12Cable(device, started.instructor);
    const view = new TwelveLeadPage(devicePage);
    await expect(view.recordsButton()).toHaveCount(0);

    await measureWithDefaults(device);
    // The record exists at the end of the analysis; the device never opens the view by itself (C3-L12-040).
    await expect(view.recordsButton()).toHaveText("Records (1)");
    await expect(view.sheet()).toHaveCount(0);
    await device.press("Softkey 5");
    await expect(view.sheet()).toBeVisible();
    expect(await view.headerText()).toMatch(HEADER_DEFAULTS);
    await expect(view.recordsButton()).toHaveText("Records (1)");

    // The view is closed before the keys of the device are used again; Cont. starts a new preview.
    await devicePage.keyboard.press("Escape");
    await expect(view.sheet()).toHaveCount(0);
    await device.press("Softkey 3");
    await measureFromPreview(device);
    await expect(view.recordsButton()).toHaveText("Records (2)");
  });

  test("TL-10 L15-L12-015 C3-L12-026 both models, driven in lockstep, log the same window and draw the same view", async ({
    page,
    context,
    serverControl,
  }) => {
    // Two device pages and the session server move together: the journey is slow, its page time is not.
    test.setTimeout(240_000);
    const started = await startSession(page, serverControl);
    await chooseIschemia(
      page,
      { ...started.created, instructor: started.instructor },
      serverControl,
      PROXIMAL_LAD,
    );
    const pair = await joinPair(context, started, serverControl);
    await bootPair(pair, started);
    await acquireOnBoth(pair);
    await pair.c3.press("Softkey 5");
    await expect(pair.c3View.sheet()).toBeVisible();

    await expect.poll(() => pair.acquired("monitor-l15")).toHaveLength(1);
    await expect.poll(() => pair.acquired("monitor-c3")).toHaveLength(1);
    // The MonitorL15 analysis began at the session time of the MonitorC3 Start press: one window.
    expect(pair.acquired("monitor-l15")[0]?.payload.windowStartMs).toBe(
      pair.acquired("monitor-c3")[0]?.payload.windowStartMs,
    );
    // The twelve cells and the lead II strip are the same markup, whatever the model drew them.
    await expect(pair.l15View.cells()).toHaveCount(13);
    await expect(pair.c3View.cells()).toHaveCount(13);
    expect(await pair.l15View.gridMarkup()).toBe(await pair.c3View.gridMarkup());
  });

  test("L15-L12-013 C3-L12-043 the run record has one row per completed acquisition in order, a stopped 12-lead and a cancelled 12-lead ECG on the MonitorC3 add none", async ({
    page,
    context,
    serverControl,
  }) => {
    // Two device pages and the session server in lockstep: about 80 s of wall time for 53.2 s of page time.
    test.setTimeout(240_000);
    const started = await startSession(page, serverControl);
    const pair = await joinPair(context, started, serverControl);
    await bootPair(pair, started);
    await acquireOnBoth(pair);

    // A second MonitorL15 12-lead skips the prompts and is stopped with PRINT; a second one on the MonitorC3 is left with Cancel.
    await pair.l15View.closeButton().click();
    await pair.l15.press("12-LEAD");
    await pair.advance(SETTLE_MS);
    await expect(pair.l15.messageArea()).toContainText("Acquiring 12-Lead");
    await pair.l15.press("PRINT");
    await expect(pair.l15.messageArea()).toContainText("12-Lead Stopped");
    await pair.c3.press("Softkey 3");
    await expect(pair.c3.ecg12Grid()).toBeVisible();
    await pair.c3.press("Softkey 7");
    await expect(pair.c3.ecg12Grid()).toHaveCount(0);
    // The stopped acquisition would have ended, analysed and opened the view by now.
    await pair.advance(ACQUIRE_MS + ANALYZE_MS);
    await expect(pair.l15View.recordsButton()).toHaveText("Records (1)");
    await expect(pair.c3View.recordsButton()).toHaveText("Records (1)");

    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    // The row is not a device-state row (it keeps its own text), so it has no " · model" suffix
    // (CC-14); the device that reported it is named in the source word after the text.
    await expectRowsInOrder(debriefing, [
      "12-lead ECG recorded\nMonitorL15",
      "12-lead ECG recorded\nMonitorC3",
    ]);
    await expect(debriefing.entry("12-lead ECG recorded")).toHaveCount(2);
    expect(pair.acquired("monitor-l15")).toHaveLength(1);
    expect(pair.acquired("monitor-c3")).toHaveLength(1);
  });

  test("IC-05 MX-32 the block in Advanced names the inferior RCA preset and the Debriefing has the row Ischemia: with its pattern", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await chooseIschemia(page, session, serverControl, INFERIOR_RCA);
    await expect(patient.ischemiaStValue()).toHaveAccessibleName("ST elevation (III)");

    await expect(patient.ischemiaPattern()).toHaveValue(INFERIOR_RCA.presetId);
    await expect(patient.ischemiaStValue()).toBeVisible();
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(
      debriefing.entry("Ischemia: STEMI inferior, RCA, 2.0 mm, acute").first(),
    ).toBeVisible();
  });
});

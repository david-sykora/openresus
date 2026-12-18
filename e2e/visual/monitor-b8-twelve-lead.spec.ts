import { expect, test } from "../fixtures/test.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { advanceTogether } from "../support/monitor-b8-steps.js";
import { jumpTogether, openTwelveLeadView } from "../support/monitor-b8-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-b8";

/**
 * Time the view stays open before the capture while the 10 s count runs: 4 s. Every step of these
 * tests is a whole number of seconds, so the clock of the page stands at :00.25 of a second at each
 * capture: 250 ms from both edges of the colon of the time and from the edges of the beats of the
 * patient (a beat every 750 ms stands at least 120 ms from it, 80 per minute).
 */
const COLLECTING_MS = 4_000;

/**
 * Time after the opening at which the 10 s count is over and a margin is behind it: 12 s. The page
 * clock jumps over it: the fifteen canvases of the view cost 5 s of real time per second of page
 * time when a frame runs every 16 ms, and the first frame after the jump draws every sweep in full.
 */
const READY_MS = 12_000;

/**
 * From the press of `12 Lead Now` to the capture: 1 s. The analysis ends 800 ms after the press, so
 * the record and the open request are made 200 ms before the capture.
 */
const AFTER_PRESS_MS = 1_000;

/** The middle of the list `Gender` of `12 Lead Settings`, in logical px (B8-L12-024, OQ-1488). */
const GENDER_FIELD = { x: 419, y: 199 } as const;

test.beforeEach(() => {
  requireVisualContainer();
});

test("B8-L12-005 B8-L12-007 B8-L12-008 B8-L12-009 B8-L12-012 B8-L12-013 monitor-b8-twelve-lead-collecting baseline: the full-width 12-lead view with the key column, 12 Lead Now greyed, Please wait - collecting waveform in the message field and the live traces of the twelve leads, flat for none", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
  await advanceTogether(device, serverControl, COLLECTING_MS);
  await expect(device.twelveLeadMessage()).toHaveText("Please wait - collecting waveform");
  await expect(device.twelveLeadKey("now")).toHaveAttribute("data-enabled", "false");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-collecting", PREFIX);
});

test("B8-L12-012 B8-L12-014 B8-ECG-018 B8-L12-010 monitor-b8-twelve-lead-no-cable baseline: the 5-wire cable, No 10 or 6 lead cable in the message field, 12 Lead Now greyed, the limb leads drawn and the chest leads flat", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "limb5");
  await advanceTogether(device, serverControl, COLLECTING_MS);
  await expect(device.twelveLeadMessage()).toHaveText("No 10 or 6 lead cable");
  await expect(device.twelveLeadKey("now")).toHaveAttribute("data-enabled", "false");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-no-cable", PREFIX);
});

test("B8-L12-013 B8-L12-014 monitor-b8-twelve-lead-ready baseline: the 12-lead cable complete for 10 s, the message field empty, 12 Lead Now enabled and Stabilize Baseline checked", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
  await jumpTogether(device, serverControl, READY_MS);
  await expect(device.twelveLeadMessage()).toHaveCount(0);
  await expect(device.twelveLeadKey("now")).toHaveAttribute("data-enabled", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-ready", PREFIX);
});

test("B8-L12-015 B8-L12-016 B8-L12-017 B8-L12-020 TL-12 monitor-b8-twelve-lead-report baseline: the report state with the 10 s of the record still in the grid, Diagnostic (0.56 - 150 Hz) inside the frame and the report keys, and the shared 12-lead view open over the stage", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
  await jumpTogether(device, serverControl, READY_MS);
  await device.touchElement(device.twelveLeadKey("now"));
  await advanceTogether(device, serverControl, AFTER_PRESS_MS);
  await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "report");
  const shared = new TwelveLeadPage(page);
  await expect(shared.sheet()).toBeVisible();
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-report", PREFIX);
});

test("B8-L12-023 B8-L12-031 monitor-b8-twelve-lead-saved-reports baseline: Saved Reports with one record, its local date and time in the selected row, View and Previous Menu in the key column", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
  await jumpTogether(device, serverControl, READY_MS);
  await device.touchElement(device.twelveLeadKey("now"));
  await advanceTogether(device, serverControl, AFTER_PRESS_MS);
  const shared = new TwelveLeadPage(page);
  await shared.closeButton().click();
  await expect(shared.sheet()).toHaveCount(0);
  await device.touchElement(device.twelveLeadKey("savedReports"));
  await expect(device.savedReportRows()).toHaveCount(1);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-saved-reports", PREFIX);
});

test("B8-L12-017 B8-L12-018 B8-L12-020 B8-L12-022 monitor-b8-twelve-lead-report-screen baseline: the report state of the monitor itself after the shared 12-lead view was closed, the 10 s of the record still in the grid with Diagnostic (0.56 - 150 Hz) inside the frame, Real-time View and Filter among the keys", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
  await jumpTogether(device, serverControl, READY_MS);
  await device.touchElement(device.twelveLeadKey("now"));
  await advanceTogether(device, serverControl, AFTER_PRESS_MS);
  const shared = new TwelveLeadPage(page);
  await shared.closeButton().click();
  await expect(shared.sheet()).toHaveCount(0);
  await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "report");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-report-screen", PREFIX);
});

test("B8-L12-024 B8-SCR-083 B8-SCR-086 monitor-b8-twelve-lead-settings baseline: 12 Lead Settings in the full-width view with Gender and Age unset as ---, the list Gender open with Male highlighted and Female below, Confirm and Cancel in the key column", async ({
  page,
  serverControl,
}) => {
  const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
  await device.touchElement(device.twelveLeadKey("settings"));
  await device.touchScreenAt(GENDER_FIELD);
  await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "settings");
  await expect(device.twelveLeadView().getByTestId("panel-list")).toHaveCount(1);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "twelve-lead-settings", PREFIX);
});

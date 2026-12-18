import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import {
  ACQUIRE_MS,
  ANALYZE_MS,
  PROMPT_OPEN_MS,
  PROMPT_TIMEOUT_MS,
  SETTLE_MS,
  VIEW_OPENS_MS,
  bootOnTwelveLeadCable,
  enterAgeAndFemale,
  setCable,
  setNoiseFlags,
  waitForView,
} from "../support/twelve-lead-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { Page } from "@playwright/test";

/** The page, the device and the 12-lead view of a journey: the device is booted on the 12-lead cable. */
interface Journey {
  readonly device: MonitorL15Page;
  readonly view: TwelveLeadPage;
}

/** Opens the device page of the session and boots it on the 12-lead cable with sinus rhythm. */
async function startJourney(page: Page, session: TestSession): Promise<Journey> {
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode);
  await bootOnTwelveLeadCable(device, session.instructor);
  return { device, view: new TwelveLeadPage(page) };
}

/** Presses 12-LEAD and lets the age prompt open and fade in. */
async function pressTwelveLead(device: MonitorL15Page): Promise<void> {
  await device.press("12-LEAD");
  await device.advance(PROMPT_OPEN_MS + SETTLE_MS);
}

/**
 * Ends a running acquisition at once: the patient moves and 12-LEAD accepts the noisy data, so the
 * analysis (1.2 s) follows instead of the 11 s of acquisition, and the view opens 1 s later. A journey
 * with a 30 s prompt timeout stays below 55 s of page time this way.
 */
async function acceptNoisyData(
  device: MonitorL15Page,
  session: TestSession,
  view: TwelveLeadPage,
): Promise<void> {
  await setNoiseFlags(session.instructor, { motion: true });
  await expect(device.messageArea()).toContainText("Noisy data! Press 12-LEAD to accept");
  await device.press("12-LEAD");
  await expect(device.messageArea()).toContainText("Analyzing 12-Lead");
  await device.advance(ANALYZE_MS + VIEW_OPENS_MS);
  await expect(view.sheet()).toBeVisible();
}

test.describe("MonitorL15 12-lead acquisition on the device page", () => {
  test("L15-L12-003 L15-L12-004 L15-L12-007 L15-L12-015 TL-12 a clean 12-lead with age 62 and Female opens the view 1 s after the analysis", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await expect(view.recordsButton()).toHaveCount(0);

    await enterAgeAndFemale(device, 62);
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await expect(device.menuPanel()).toHaveCount(0);

    // The acquisition began 0.4 s ago. Analyzing 12-Lead starts at 11 s, the message clears at 12.2 s.
    await device.advance(ACQUIRE_MS - SETTLE_MS + 200);
    await expect(device.messageArea()).toContainText("Analyzing 12-Lead");
    await device.advance(ANALYZE_MS);
    await expect(device.messageArea()).not.toContainText("Analyzing 12-Lead");
    // The view opens when the device would start printing, 1 s after the message cleared (13.2 s).
    await device.advance(SETTLE_MS);
    await expect(view.sheet()).toHaveCount(0);
    await device.advance(2 * SETTLE_MS);
    await expect(view.sheet()).toBeVisible();
    expect(await view.headerText()).toContain("Age 62, female");
    expect(await view.headerText()).not.toContain("(default)");
    await expect(view.recordsButton()).toHaveText("Records (1)");

    // The run record has the 12-lead with the values of the prompts.
    await expect.poll(() => session.instructor.eventsOfType("twelveLeadAcquired")).toHaveLength(1);
    const [entry] = session.instructor.eventsOfType("twelveLeadAcquired");
    expect(entry?.source).toBe("device");
    expect(entry?.payload).toMatchObject({
      ageYears: 62,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    });
  });

  test("L15-L12-003 AQ07 OQ-366 a timeout of the age prompt takes 50 years marked as default, and the view says so", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await pressTwelveLead(device);
    await expect(device.menuPanel()).toContainText("Enter Patient Age");
    await expect(device.twelveLeadPromptValue()).toHaveText("---");
    await device.advance(PROMPT_TIMEOUT_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Indicate Patient Sex");
    // A press on --- gives the default sex, male, marked as default.
    await device.pressDial();
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await acceptNoisyData(device, session, view);
    expect(await view.headerText()).toContain("Age 50 (default), male (default)");
    await expect(view.recordsButton()).toHaveText("Records (1)");
  });

  test("L15-L12-003 AQ07 OQ-366 a timeout of the sex prompt takes male marked as default, the age that was entered is not", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await pressTwelveLead(device);
    await device.turnDial(1);
    await device.pressDial();
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Indicate Patient Sex");
    await device.advance(PROMPT_TIMEOUT_MS);
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await acceptNoisyData(device, session, view);
    expect(await view.headerText()).toContain("Age 50, male (default)");
  });

  test("L15-L12-003 AQ04 OQ-366 a second 12-lead of the patient record skips both prompts and lists a second record", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await enterAgeAndFemale(device, 62);
    await waitForView(device, view);
    await expect(view.recordsButton()).toHaveText("Records (1)");

    // The sheet is modal: it is closed before the keys of the device are used again.
    await view.closeButton().click();
    await expect(view.sheet()).toHaveCount(0);
    await device.press("12-LEAD");
    await device.advance(SETTLE_MS);
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await expect(device.menuPanel()).toHaveCount(0);
    await waitForView(device, view);
    expect(await view.headerText()).toContain("#2");
    expect(await view.headerText()).toContain("Age 62, female");
    await expect(view.recordsButton()).toHaveText("Records (2)");
    await expect.poll(() => session.instructor.eventsOfType("twelveLeadAcquired")).toHaveLength(2);
  });

  test("L15-L12-005 AQ11 AQ12 OQ-360 OQ-361 motion pauses the acquisition and it starts over when the motion stops; an electrode off pauses it and 12-LEAD accepts the data", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await enterAgeAndFemale(device, 62);
    await device.advance(6_000);
    await setNoiseFlags(session.instructor, { motion: true });
    await expect(device.messageArea()).toContainText("Noisy data! Press 12-LEAD to accept");
    await expect(device.messageArea()).not.toContainText("Acquiring 12-Lead");
    await device.advance(2_000);
    await setNoiseFlags(session.instructor, { motion: false });
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    // The acquisition starts over with a full 11 s: the original end, 11 s after the prompts, passes.
    await device.advance(ACQUIRE_MS - SETTLE_MS);
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await device.advance(2 * SETTLE_MS);
    await expect(device.messageArea()).toContainText("Analyzing 12-Lead");
    await device.advance(ANALYZE_MS + VIEW_OPENS_MS);
    await expect(view.sheet()).toBeVisible();
    await expect(view.recordsButton()).toHaveText("Records (1)");
    await view.closeButton().click();

    await setCable(session.instructor, "twelveLead", ["V2"]);
    await device.press("12-LEAD");
    await expect(device.messageArea()).toContainText("Noisy data! Press 12-LEAD to accept");
    await device.press("12-LEAD");
    await expect(device.messageArea()).toContainText("Analyzing 12-Lead");
    await device.advance(ANALYZE_MS + VIEW_OPENS_MS);
    await expect(view.sheet()).toBeVisible();
    expect(await view.headerText()).toContain("#2");
    await expect(view.recordsButton()).toHaveText("Records (2)");
  });

  test("L15-L12-006 AQ13 noise for 30 s cancels the 12-lead: Excessive Noise - 12-Lead Cancelled, no record", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await enterAgeAndFemale(device, 62);
    await setNoiseFlags(session.instructor, { ecgNoise: true });
    await expect(device.messageArea()).toContainText("Noisy data! Press 12-LEAD to accept");
    await device.advance(PROMPT_TIMEOUT_MS - 2 * SETTLE_MS);
    await expect(device.messageArea()).toContainText("Noisy data! Press 12-LEAD to accept");
    await device.advance(3 * SETTLE_MS);
    await expect(device.messageArea()).toContainText("Excessive Noise - 12-Lead Cancelled");
    await expect(device.messageArea()).not.toContainText("Noisy data!");
    await device.advance(VIEW_OPENS_MS + ANALYZE_MS);
    await expect(view.recordsButton()).toHaveCount(0);
    await expect(view.sheet()).toHaveCount(0);
    expect(session.instructor.eventsOfType("twelveLeadAcquired")).toHaveLength(0);
  });

  test("L15-L12-013 AQ17 OQ-363 PRINT during the acquisition stops the 12-lead with 12-Lead Stopped and opens the Not Implemented panel", async ({
    page,
    session,
  }) => {
    const { device, view } = await startJourney(page, session);
    await enterAgeAndFemale(device, 62);
    await device.advance(4_000);
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await device.press("PRINT");
    await expect(device.messageArea()).toContainText("12-Lead Stopped");
    await expect(device.messageArea()).not.toContainText("Acquiring 12-Lead");
    await expect(device.menuPanel()).toContainText("Not Implemented");
    await device.advance(ACQUIRE_MS + ANALYZE_MS + VIEW_OPENS_MS);
    await expect(view.recordsButton()).toHaveCount(0);
    expect(session.instructor.eventsOfType("twelveLeadAcquired")).toHaveLength(0);
  });

  test("L15-L12-002 AQ01 AQ02 OQ-364 no ECG cable says 12-Lead ECG Unavailable, the 5-wire cable says Connect Chest Leads, and neither opens a prompt", async ({
    page,
    session,
  }) => {
    const { device } = await startJourney(page, session);
    await setCable(session.instructor, "none");
    await device.advance(3_000);
    await expect(device.messageArea()).toContainText("Connect ECG Leads");
    await device.press("12-LEAD");
    await expect(device.messageArea()).toContainText("12-Lead ECG Unavailable");
    await device.advance(3_000);
    await expect(device.messageArea()).not.toContainText("12-Lead ECG Unavailable");

    await setCable(session.instructor, "limb5");
    await expect(device.messageArea()).not.toContainText("Connect ECG Leads");
    await device.press("12-LEAD");
    await expect(device.messageArea()).toContainText("Connect Chest Leads");
    await device.advance(PROMPT_OPEN_MS + SETTLE_MS);
    await expect(device.twelveLeadPrompt()).toHaveCount(0);
    await expect(device.menuPanel()).toHaveCount(0);
  });

  test("L15-L12-007 L15-SET-083 with Auto Print off the record is only listed: no view opens, Records (1)", async ({
    page,
    session,
  }) => {
    test.setTimeout(120_000);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await session.instructor.command({ type: "startRun" });

    // The setup that the instructor builds waits for the first power on, which takes it into force.
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const tab = new DeviceTabPage(page);
    await tab.openPanel();
    const settings = new DeviceSettingsPage(page);
    await settings.open();
    await settings.openGroup("12-lead");
    await settings.field("twelveLead.autoPrint").getByRole("button").click();
    await settings.saveAndApply().click();
    await settings.saveAs("Ohne Druck");
    await expect(settings.heading()).toBeHidden();
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText(/after power-on Ohne Druck/u);

    await bootOnTwelveLeadCable(device, session.instructor);
    const view = new TwelveLeadPage(devicePage);
    await enterAgeAndFemale(device, 62);
    await device.advance(ACQUIRE_MS);
    await device.advance(ANALYZE_MS);
    await expect(device.messageArea()).not.toContainText("Analyzing 12-Lead");
    await expect(view.recordsButton()).toHaveText("Records (1)");
    await device.advance(VIEW_OPENS_MS + SETTLE_MS);
    await expect(view.sheet()).toHaveCount(0);
    await view.recordsButton().click();
    await expect(view.listRows()).toHaveCount(1);
  });
});

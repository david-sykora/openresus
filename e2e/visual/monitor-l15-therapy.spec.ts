import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";

/** The setup profile whose device starts in AED mode with a confirmation before the Manual mode (L15-SET-200). */
const AED_PROFILE_ID = "aed-training";

/** The setup profile whose device asks for the passcode before the Manual mode (OQ-318). */
const PASSCODE_PROFILE_ID = "aed-passcode";

/** Time the 200 J charge takes, in page milliseconds (L15-MAN-012). */
const CHARGE_200_MS = 5_700;

/** A fixed point inside the charge, about a third of it, at which the bar is partly filled (L15-MAN-012). */
const CHARGING_AT_MS = 2_000;

/** Time the discharge dim lasts until `Energy delivered` shows, and a margin after it (L15-MAN-021). */
const DISCHARGE_MS = 300;
const SETTLE_MS = 100;

test.beforeEach(requireVisualContainer);

/** Puts the pads on the patient, so that the CHARGE button charges. */
async function attachPads(session: TestSession): Promise<void> {
  await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
}

/** Makes the therapy cable of the device faulty once the server knows the device. */
async function breakCable(session: TestSession): Promise<void> {
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  const deviceInstanceId = session.instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device did not join the session.");
  }
  await session.instructor.command({
    type: "setTherapyCable",
    deviceInstanceId,
    connected: false,
  });
}

test.describe("MonitorL15 therapy panels at a frozen session time", () => {
  test("L15-MAN-004 energy dialog", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await attachPads(session);
    await expect(device.energyBolt()).toBeVisible();
    await device.press("ENERGY SELECT up");
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "energy-dialog");
  });

  test("L15-MAN-012 charging panel with the bar partly filled", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await attachPads(session);
    await expect(device.energyBolt()).toBeVisible();
    await device.press("CHARGE");
    await device.advance(CHARGING_AT_MS);
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "charging-panel");
  });

  test("L15-MAN-021 Energy delivered panel with the shock counter", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await attachPads(session);
    await expect(device.energyBolt()).toBeVisible();
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS + SETTLE_MS);
    await device.press("SHOCK");
    await device.advance(DISCHARGE_MS + SETTLE_MS);
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "energy-delivered-panel");
  });

  test("L15-MAN-011 Connect electrodes panel", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.press("CHARGE");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "connect-electrodes-panel");
  });

  test("L15-MAN-017 Connect cable panel with Cannot Charge", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await attachPads(session);
    await breakCable(session);
    await device.press("CHARGE");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "connect-cable-panel");
  });

  test("L15-CPR-004 CPR Metronome menu over the home screen", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.press("CPR");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "cpr-metronome-menu");
  });

  // Kept last of the visual suite: a test added earlier shifts the sampling phase of the waveforms
  // in every baseline that follows it.
  test("L15-AED-062 SC-035 Enter Manual Mode? confirmation in AED mode", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await session.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("vf") });
    await attachPads(session);
    await device.open(session.sessionCode, AED_PROFILE_ID);
    await device.boot();
    await device.press("ENERGY SELECT up");
    await expect(device.menuPanel()).toContainText("Enter Manual Mode?");
    await expectScreenshot(page, "aed-enter-manual-mode-dialog");
  });

  test("L15-AED-063 SC-036 Manual Mode passcode entry with one accepted digit", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await session.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("vf") });
    await attachPads(session);
    await device.open(session.sessionCode, PASSCODE_PROFILE_ID);
    await device.boot();
    await device.press("ENERGY SELECT up");
    await expect(device.menuPanel()).toContainText("Enter Manual Mode passcode");
    await device.turnDial(1);
    await device.pressDial();
    await device.turnDial(2);
    await expect(device.menuPanel().getByTestId("passcode-dot")).toHaveCount(1);
    await expectScreenshot(page, "aed-manual-mode-passcode-dialog");
  });
});

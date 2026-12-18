import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_SCALE_ONE_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";

import type { G1Viewport } from "../pages/monitor-g1.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** How long a device join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The server clock and the page clock move together in steps, as on a running device. */
const STEP_MS = 400;

/** The time a whole charge takes (G1-DEF-005) and the length of the asystole after a shock. */
const CHARGE_MS = 2500;
const ISOELECTRIC_PAUSE_MS = 2000;

/** The time a synchronised shock waits for a QRS (G1-SYN-006), and a margin for the scan of 50 ms. */
const SYNC_WINDOW_MS = 2000;

/** The width of the charge bar at 100 % in stage px (G1-SCR-019): the width inside the border of Charge. */
const FULL_BAR_PX: ReadonlyMap<G1Viewport, number> = new Map([
  [LANDSCAPE_VIEWPORT, 156],
  [PORTRAIT_SCALE_ONE_VIEWPORT, 163],
]);

/** The left, top and height of the charge bar in stage px; its width is the charge. */
interface BarBox {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

/** The rectangle of the charge bar at 100 % in stage px per stage (G1-SCR-019, the layout tables). */
const BAR_BOX: ReadonlyMap<G1Viewport, BarBox> = new Map([
  [LANDSCAPE_VIEWPORT, { x: 925, y: 247, height: 8 }],
  [PORTRAIT_SCALE_ONE_VIEWPORT, { x: 25, y: 619, height: 8 }],
]);

/** The colour of the sync markers as the canvas gives them (`#0b1220`). */
const SYNC_COLOUR = "rgb(11, 18, 32)";

/**
 * What a table of the journey holds for a stage. A stage without an entry is an error of the test, not a
 * check that passes: an absent value would otherwise spread into `toMatchObject` as nothing at all.
 */
function forStage<TValue>(table: ReadonlyMap<G1Viewport, TValue>, viewport: G1Viewport): TValue {
  const value = table.get(viewport);
  if (value === undefined) {
    throw new Error(
      `The table has no entry for the stage ${String(viewport.width)} x ${String(viewport.height)}`,
    );
  }
  return value;
}

/** A device page of MonitorG1 with the run started, and what the journey needs to drive it. */
interface Opened {
  readonly device: MonitorG1Page;
  readonly session: Awaited<ReturnType<typeof startMonitorG1Session>>;
  readonly serverControl: ServerControl;
}

/** Moves the server clock and the page clock together; the charge and the scan run on the page clock. */
async function runFor(opened: Opened, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await opened.serverControl.advanceClock(step);
    await opened.device.advance(step);
  }
}

/** Opens the device page of a new session with the run started, the pads on and the patient in VF. */
async function openDevice(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
): Promise<Opened> {
  const session = await startMonitorG1Session(page, serverControl, true);
  await setPart(session.instructor, "pads", true);
  await session.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("vf-coarse"),
  });
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  const opened: Opened = { device, session, serverControl };
  await expect(device.button("Charge")).toBeEnabled({ timeout: JOIN_TIMEOUT_MS });
  await runFor(opened, STEP_MS);
  return opened;
}

/** Charges to the end and waits for the button to read Disarm. */
async function chargeFully(opened: Opened): Promise<void> {
  await opened.device.button("Charge").click();
  await runFor(opened, CHARGE_MS);
  await expect(opened.device.button("Disarm")).toBeEnabled();
}

test.describe("MonitorG1 defibrillation journeys", () => {
  for (const [size, viewport] of [
    ["1280 x 720", LANDSCAPE_VIEWPORT],
    ["390 x 912", PORTRAIT_SCALE_ONE_VIEWPORT],
  ] as const) {
    test(`G1-DEF-001 G1-DEF-002 G1-DEF-004 G1-DEF-005 G1-DEF-006 G1-DEF-007 G1-DEF-010 G1-DEF-016 G1-SCR-017 G1-SCR-019 G1-PLT-011 G1-PLT-032 at ${size} the energy is chosen, the charge grows to 100 % and a shock is delivered; no rectangle moves and the armed outcome is applied`, async ({
      page,
      serverControl,
    }) => {
      const opened = await openDevice(page, serverControl, viewport);
      const { device, session } = opened;
      await session.instructor.command({
        type: "setNextShockOutcome",
        outcome: { kind: "rhythm", rhythmId: RhythmIdSchema.parse("sinus"), rateBpm: 80 },
      });
      await expect(device.region("defi.status")).toHaveText("Ready");
      await expect(device.region("defi.energyValue")).toHaveText("200 J");
      await expect(device.button("SHOCK")).toBeDisabled();
      expect(await device.shockAnimation()).toBe("none");
      const idleBoxes = await device.defiBoxes();

      await device.button("Decrease energy").click();
      await expect(device.region("defi.energyValue")).toHaveText("170 J");
      await device.button("Increase energy").click();
      await expect(device.region("defi.energyValue")).toHaveText("200 J");

      await device.button("Charge").click();
      expect(await device.textOf("defi.status")).toBe("Charging… 0 %");
      await runFor(opened, 1000);
      expect(await device.textOf("defi.status")).toBe("Charging… 40 %");
      expect(await device.chargeFillWidth()).toBe(
        Math.round((forStage(FULL_BAR_PX, viewport) * 40) / 100),
      );
      await expect(device.button("Charge")).toBeDisabled();
      await expect(device.button("Decrease energy")).toBeDisabled();
      await expect(device.button("Increase energy")).toBeDisabled();
      await expect(device.button("SHOCK")).toBeDisabled();
      expect(await device.defiBoxes()).toEqual(idleBoxes);
      expect(await device.chargeFillBox()).toMatchObject({ ...forStage(BAR_BOX, viewport) });

      await runFor(opened, CHARGE_MS - 1000);
      await expect(device.button("Disarm")).toBeEnabled();
      await expect(device.button("SHOCK")).toBeEnabled();
      await expect(device.region("defi.status")).toHaveText("");
      expect(await device.chargeFillWidth()).toBe(forStage(FULL_BAR_PX, viewport));
      expect(await device.chargeFillBox()).toMatchObject({
        ...forStage(BAR_BOX, viewport),
        width: forStage(FULL_BAR_PX, viewport),
      });
      expect(await device.shockAnimation()).not.toBe("none");
      await expect(device.button("Decrease energy")).toBeDisabled();
      expect(await device.defiBoxes()).toEqual(idleBoxes);
      expect(session.instructor.eventsOfType("defibrillate")).toHaveLength(0);

      await device.button("SHOCK").click();
      await expect(device.region("defi.status")).toHaveText("Shock delivered: 200 J");
      await expect(device.button("Charge")).toBeEnabled();
      await expect(device.button("SHOCK")).toBeDisabled();
      expect(await device.shockAnimation()).toBe("none");
      expect(await device.chargeFillWidth()).toBe(0);
      expect(await device.defiBoxes()).toEqual(idleBoxes);
      await expect
        .poll(() => session.instructor.eventsOfType("defibrillate"), { timeout: JOIN_TIMEOUT_MS })
        .toHaveLength(1);
      expect(session.instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
        energyJ: 200,
        synchronized: false,
        shockNumber: 1,
      });
      await expect
        .poll(() => session.instructor.eventsOfType("shockOutcomeApplied"), {
          timeout: JOIN_TIMEOUT_MS,
        })
        .toHaveLength(1);
      await serverControl.advanceClock(PATIENT_TICK_MS);
      await expect.poll(() => session.instructor.snapshot()?.rhythm.id).toBe("asystole");
      await serverControl.advanceClock(ISOELECTRIC_PAUSE_MS);
      await expect.poll(() => session.instructor.snapshot()?.rhythm.id).toBe("sinus");
    });
  }

  test("G1-DEF-008 G1-DEF-009 G1-DEF-011 G1-DEF-012 G1-DEF-013 G1-PLT-011 Disarm disarms without an action; the pads taken off remove a charge; without pads Charge is disabled", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await chargeFully(opened);
    await runFor(opened, 20_000);
    await expect(device.button("SHOCK")).toBeEnabled();
    await device.button("Disarm").click();
    await expect(device.region("defi.status")).toHaveText("Disarmed, no shock");
    await expect(device.button("Charge")).toBeEnabled();
    expect(await device.chargeFillWidth()).toBe(0);
    await runFor(opened, 1000);
    expect(session.instructor.eventsOfType("defibrillate")).toHaveLength(0);

    await chargeFully(opened);
    await setPart(session.instructor, "pads", false);
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await expect(device.button("Charge")).toBeDisabled();
    await expect(device.button("SHOCK")).toBeDisabled();
    expect(await device.chargeFillWidth()).toBe(0);
    await expect(device.button("Decrease energy")).toBeEnabled();
    await expect(device.button("SYNC off")).toBeEnabled();
    await runFor(opened, CHARGE_MS);
    expect(session.instructor.eventsOfType("defibrillate")).toHaveLength(0);

    await setPart(session.instructor, "pads", true);
    await expect(device.region("defi.status")).toHaveText("Ready");
    await expect(device.button("Charge")).toBeEnabled();
  });

  test("G1-SYN-001 G1-SYN-002 G1-SYN-003 G1-SYN-005 G1-SYN-008 G1-PLT-011 G1-PLT-012 SYNC draws markers on the ECG and a synchronised shock goes out at a QRS; SYNC stays on after it", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("sinus"),
    });
    await runFor(opened, STEP_MS);
    expect(await device.ecgCanvasCount()).toBe(1);

    await device.button("SYNC off").click();
    await expect(device.button("SYNC on")).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => session.instructor.eventsOfType("syncChanged"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("syncChanged")[0]?.payload).toMatchObject({ on: true });
    expect(await device.ecgCanvasCount()).toBe(2);
    await runFor(opened, 3000);
    const ink = await device.markerInk();
    expect(ink.pixels).toBeGreaterThan(0);
    expect(ink.colour).toBe(SYNC_COLOUR);
    expect(ink.top).toBe(0);
    expect(ink.bottom).toBe(10);

    await chargeFully(opened);
    await device.button("SHOCK").click();
    await expect(device.button("Disarm")).toBeEnabled();
    await runFor(opened, 1000);
    await expect(device.region("defi.status")).toHaveText("Sync shock delivered: 200 J");
    await expect(device.button("SYNC on")).toBeVisible();
    await expect
      .poll(() => session.instructor.eventsOfType("defibrillate"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      energyJ: 200,
      synchronized: true,
      shockNumber: 1,
    });

    await runFor(opened, 400);
    await device.button("SYNC on").click();
    await expect(device.button("SYNC off")).toBeVisible();
    expect(await device.ecgCanvasCount()).toBe(1);
    await expect
      .poll(() => session.instructor.eventsOfType("syncChanged"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(2);
    expect(session.instructor.eventsOfType("syncChanged")[1]?.payload).toMatchObject({ on: false });
  });

  test("G1-SYN-006 G1-SYN-007 G1-SYN-004 a synchronised shock on a rhythm without QRS is not delivered: after 2 s the charge is kept and the status reads No QRS; a toggle clears the notice", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await device.button("SYNC off").click();
    await chargeFully(opened);
    await device.button("SHOCK").click();
    await runFor(opened, SYNC_WINDOW_MS - STEP_MS);
    await expect(device.region("defi.status")).toHaveText("");
    await expect(device.button("Disarm")).toBeEnabled();
    await runFor(opened, STEP_MS);
    await expect(device.region("defi.status")).toHaveText("No QRS – shock not delivered");
    await expect(device.button("Disarm")).toBeEnabled();
    await expect(device.button("SHOCK")).toBeEnabled();
    expect(await device.chargeFillWidth()).toBe(156);
    await runFor(opened, 5000);
    await expect(device.region("defi.status")).toHaveText("No QRS – shock not delivered");
    expect(session.instructor.eventsOfType("defibrillate")).toHaveLength(0);

    await device.button("SYNC on").click();
    await expect(device.region("defi.status")).toHaveText("");
    await device.button("SHOCK").click();
    await expect(device.region("defi.status")).toHaveText("Shock delivered: 200 J");
    await expect
      .poll(() => session.instructor.eventsOfType("defibrillate"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      synchronized: false,
    });
  });
});

import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_SCALE_ONE_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { NibpGroupPage } from "../pages/nibp-group.page.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";

import type { G1Viewport } from "../pages/monitor-g1.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** How long a device join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The server clock and the page clock move together in steps, as on a running device. */
const STEP_MS = 400;

/** The patient of the journeys: the pressure the device reads and the mean the model works out from it. */
const SYSTOLIC_MMHG = 128;
const DIASTOLIC_MMHG = 82;
const MEAN_MMHG = 97;

/** A device page of MonitorG1 with the run started, and what the journey needs to drive it. */
interface Opened {
  readonly device: MonitorG1Page;
  readonly session: Awaited<ReturnType<typeof startMonitorG1Session>>;
  readonly serverControl: ServerControl;
}

/** Moves the server clock and the page clock together; the cycle of the cuff runs on the page clock. */
async function runFor(opened: Opened, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await opened.serverControl.advanceClock(step);
    await opened.device.advance(step);
  }
}

/** Opens the device page of a new session with the run started, the cuff on (unless asked not to) and the fixed pressure. */
async function openDevice(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  cuff = true,
): Promise<Opened> {
  const session = await startMonitorG1Session(page, serverControl, true);
  if (cuff) {
    await setPart(session.instructor, "nibpCuff", true);
  }
  await session.instructor.command({
    type: "setVitals",
    vitals: { systolic: SYSTOLIC_MMHG, diastolic: DIASTOLIC_MMHG },
    transitionMs: 0,
  });
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  const opened: Opened = { device, session, serverControl };
  await runFor(opened, 2 * STEP_MS);
  return opened;
}

/** The texts of the row: button, status, label, number, mean line. */
async function rowOf(device: MonitorG1Page): Promise<readonly string[]> {
  return [
    await device.textOf("nibp.button"),
    await device.textOf("nibp.status"),
    await device.textOf("nibp.label"),
    await device.textOf("nibp.number"),
    await device.textOf("nibp.mean"),
  ];
}

const IDLE_ROW = ["Measure BP", "Measured on demand only", "mmHg", "–/–", ""];
const FAILED_ROW = ["Measure BP", "Measurement failed", "mmHg", "–/–", ""];
const DONE_ROW = [
  "Measure BP",
  "Last measurement",
  "mmHg",
  `${String(SYSTOLIC_MMHG)}/${String(DIASTOLIC_MMHG)}`,
  `Mean (${String(MEAN_MMHG)})`,
];

test.describe("MonitorG1 NIBP journeys", () => {
  for (const [size, viewport, barWidth] of [
    ["1280 x 720", LANDSCAPE_VIEWPORT, 480],
    ["390 x 912", PORTRAIT_SCALE_ONE_VIEWPORT, 228],
  ] as const) {
    test(`G1-NBP-001 G1-NBP-003 G1-NBP-004 G1-NBP-005 G1-NBP-006 G1-NBP-007 G1-NBP-008 G1-NBP-010 G1-NBP-016 G1-SCR-020 G1-PLT-014 G1-PLT-034 at ${size} a measurement counts the cuff up and down, shows the pressure and reports nibpMeasured, and no rectangle moves`, async ({
      page,
      serverControl,
    }) => {
      const opened = await openDevice(page, serverControl, viewport);
      const { device, session } = opened;
      await expect(device.button("Measure BP")).toBeEnabled({ timeout: JOIN_TIMEOUT_MS });
      expect(await rowOf(device)).toEqual(IDLE_ROW);
      expect(await device.cuffFillWidth()).toBe(0);
      const idleBoxes = await device.nibpBoxes();

      await device.button("Measure BP").click();
      expect(await rowOf(device)).toEqual(["Cancel", "Inflating cuff…", "Cuff mmHg", "0", ""]);
      expect(await device.nibpBoxes()).toEqual(idleBoxes);
      await runFor(opened, 1000);
      expect(await rowOf(device)).toEqual(["Cancel", "Inflating cuff…", "Cuff mmHg", "80", ""]);
      expect(await device.cuffFillWidth()).toBe(Math.round((barWidth * 80) / 180));
      expect(await device.nibpBoxes()).toEqual(idleBoxes);
      await runFor(opened, 1100);
      expect(await rowOf(device)).toEqual(["Cancel", "Measuring…", "Cuff mmHg", "168", ""]);
      expect(await device.cuffFillWidth()).toBe(Math.round((barWidth * 168) / 180));
      await runFor(opened, 1000);
      expect(await rowOf(device)).toEqual(["Cancel", "Measuring…", "Cuff mmHg", "108", ""]);
      expect(await device.nibpBoxes()).toEqual(idleBoxes);
      expect(session.instructor.eventsOfType("nibpMeasured")).toHaveLength(0);
      await runFor(opened, 800);
      expect(await rowOf(device)).toEqual(DONE_ROW);
      expect(await device.cuffFillWidth()).toBe(0);
      expect(await device.nibpBoxes()).toEqual(idleBoxes);
      await expect
        .poll(() => session.instructor.eventsOfType("nibpMeasured"), { timeout: JOIN_TIMEOUT_MS })
        .toHaveLength(1);
      expect(session.instructor.eventsOfType("nibpMeasured")[0]?.payload).toMatchObject({
        systolic: SYSTOLIC_MMHG,
        diastolic: DIASTOLIC_MMHG,
        mean: MEAN_MMHG,
      });
      expect(session.instructor.eventsOfType("nibpFailed")).toHaveLength(0);
    });
  }

  test("G1-NBP-002 G1-NBP-009 G1-NBP-010 a cancel keeps the previous result or returns to idle, sends nothing and consumes nothing; nothing starts by itself", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await expect(device.button("Measure BP")).toBeEnabled({ timeout: JOIN_TIMEOUT_MS });
    await runFor(opened, 8000);
    expect(await rowOf(device)).toEqual(IDLE_ROW);

    await device.button("Measure BP").click();
    await runFor(opened, 1000);
    await device.button("Cancel").click();
    expect(await rowOf(device)).toEqual(IDLE_ROW);
    expect(await device.cuffFillWidth()).toBe(0);
    await runFor(opened, 6000);
    expect(await rowOf(device)).toEqual(IDLE_ROW);

    await device.button("Measure BP").click();
    await runFor(opened, 3900);
    expect(await rowOf(device)).toEqual(DONE_ROW);
    await device.button("Measure BP").click();
    await runFor(opened, 2400);
    expect((await rowOf(device))[1]).toBe("Measuring…");
    await device.button("Cancel").click();
    expect(await rowOf(device)).toEqual(DONE_ROW);
    expect(await device.cuffFillWidth()).toBe(0);
    await runFor(opened, 6000);
    expect(await rowOf(device)).toEqual(DONE_ROW);
    await expect
      .poll(() => session.instructor.eventsOfType("nibpMeasured"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("nibpFailed")).toHaveLength(0);
  });

  test("G1-NBP-014 G1-NBP-015 G1-NBP-012 G1-NBP-016 without the cuff the button is disabled and the status says so; a cuff taken off during a measurement ends it as an air leak; the boxes never move", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, false);
    const { device, session } = opened;
    await expect(device.button("Measure BP")).toBeDisabled({ timeout: JOIN_TIMEOUT_MS });
    await expect(device.region("nibp.status")).toHaveText("Attach the cuff");
    expect(await device.textOf("nibp.number")).toBe("–/–");
    const boxes = await device.nibpBoxes();
    await expect(device.button("Measure BP")).toHaveCSS("opacity", "0.35");

    await setPart(session.instructor, "nibpCuff", true);
    await expect(device.button("Measure BP")).toBeEnabled();
    await expect(device.region("nibp.status")).toHaveText("Measured on demand only");
    await device.button("Measure BP").click();
    await runFor(opened, 1000);
    expect((await rowOf(device))[3]).toBe("80");
    await setPart(session.instructor, "nibpCuff", false);
    await expect(device.button("Measure BP")).toBeDisabled();
    expect(await rowOf(device)).toEqual(["Measure BP", "Attach the cuff", "mmHg", "–/–", ""]);
    expect(await device.cuffFillWidth()).toBe(0);
    expect(await device.nibpBoxes()).toEqual(boxes);
    await expect
      .poll(() => session.instructor.eventsOfType("nibpFailed"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("airLeak");
    await runFor(opened, 5000);
    expect(session.instructor.eventsOfType("nibpMeasured")).toHaveLength(0);

    await setPart(session.instructor, "nibpCuff", true);
    await expect(device.region("nibp.status")).toHaveText("Measurement failed");
    await expect(device.button("Measure BP")).toBeEnabled();
  });

  test("G1-NBP-011 G1-NBP-012 G1-NBP-013 G1-PLT-014 G1-PLT-041 a patient without a pulse fails the measurement as a weak pulse and a failure clears the result", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await expect(device.button("Measure BP")).toBeEnabled({ timeout: JOIN_TIMEOUT_MS });
    await device.button("Measure BP").click();
    await runFor(opened, 3900);
    expect(await rowOf(device)).toEqual(DONE_ROW);

    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("vf-coarse"),
    });
    await runFor(opened, 800);
    await device.button("Measure BP").click();
    await runFor(opened, 3900);
    expect(await rowOf(device)).toEqual(FAILED_ROW);
    await expect
      .poll(() => session.instructor.eventsOfType("nibpFailed"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("weakPulse");
    expect(session.instructor.eventsOfType("nibpMeasured")).toHaveLength(1);
  });

  test("G1-NBP-011 G1-NBP-012 G1-PLT-014 G1-PLT-034 G1-PLT-041 the instructor arms a failure and fails a running measurement from the control panel", async ({
    page,
    browser,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await expect(device.button("Measure BP")).toBeEnabled({ timeout: JOIN_TIMEOUT_MS });
    // The panel gets a context of its own, whose clock runs; the device page keeps its paused clock.
    const panelContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
    try {
      const panelPage = await panelContext.newPage();
      await panelPage.setViewportSize({ width: 1180, height: 820 });
      await new ControlPanelPage(panelPage).open(
        session.created.sessionId,
        session.created.instructorToken,
      );
      const nibp = new NibpGroupPage(panelPage);
      await nibp.open();
      await expect(nibp.failNow()).toBeDisabled();

      await nibp.armSelect().selectOption({ label: "Motion" });
      await expect(nibp.armSelect()).toHaveValue("motion");
      await device.button("Measure BP").click();
      await expect(nibp.measuringLine()).toBeVisible();
      await expect(nibp.failNow()).toBeEnabled();
      await runFor(opened, 3800);
      expect((await rowOf(device))[1]).toBe("Measuring…");
      await runFor(opened, 100);
      expect(await rowOf(device)).toEqual(FAILED_ROW);
      await expect
        .poll(() => session.instructor.eventsOfType("nibpFailed"), { timeout: JOIN_TIMEOUT_MS })
        .toHaveLength(1);
      expect(session.instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("motion");
      await expect(nibp.armSelect()).toHaveValue("none");
      await expect(nibp.measuringLine()).toHaveCount(0);
      await expect(nibp.failNow()).toBeDisabled();

      await device.button("Measure BP").click();
      await runFor(opened, 1000);
      await expect(nibp.failNow()).toBeEnabled();
      await nibp.failNow().click();
      await nibp.dialogKind().selectOption({ label: "Air leak" });
      await nibp.dialogFail().click();
      await expect(nibp.dialog()).toHaveCount(0);
      await expect
        .poll(
          async () => {
            await runFor(opened, STEP_MS);
            return session.instructor.eventsOfType("nibpFailed").length;
          },
          { timeout: JOIN_TIMEOUT_MS },
        )
        .toBe(2);
      expect(session.instructor.eventsOfType("nibpFailed")[1]?.payload.kind).toBe("airLeak");
      expect(await rowOf(device)).toEqual(FAILED_ROW);
      expect(await device.cuffFillWidth()).toBe(0);
      await expect(nibp.failNow()).toBeDisabled();
      expect(session.instructor.eventsOfType("nibpMeasured")).toHaveLength(0);
    } finally {
      await panelContext.close();
    }
  });
});

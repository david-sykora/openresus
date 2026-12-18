import { expect, test } from "../fixtures/test.js";
import { advanceInSteps, attachD3Pads, openD3WithInstructor } from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";
import type { InstructorConnection } from "../support/instructor-connection.js";

/** The start-up: the splash lasts 2.0 s, the lamp test 2 x 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;

/** A time well away from the whole seconds of the clock. */
const OFF_EDGE_MS = 400;

/** The sweeps are drawn in steps, as on a running device. */
const STEP_MS = 400;

/** The decision follows 6.0 s after the start of the analysis (D3-AED-033). */
const ANALYSIS_MS = 6000;

/** Charging starts 2.6 s after the decision and takes 2.9 s at 200 J (D3-AED-041, D3-MAN-029). */
const CHARGE_START_MS = 2600;
const CHARGE_200_J_MS = 2900;

/** The metronome starts 3.0 s after the CPR status (D3-AED-081). */
const METRONOME_START_MS = 3000;

type ServerControl = Parameters<typeof advanceInSteps>[1];

/** Switches the device on into AED mode with the pads on a patient in a rhythm and runs 0.4 s past the start-up. */
async function aedWithPatient(
  device: MonitorD3Page,
  instructor: InstructorConnection,
  serverControl: ServerControl,
  rhythmId: string,
): Promise<void> {
  await attachD3Pads(instructor, rhythmId);
  await device.turnTo("AED");
  await advanceInSteps(device, serverControl, BOOT_MS + OFF_EDGE_MS, STEP_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
}

test.describe("MonitorD3 AED journeys", () => {
  test("D3-AED-032 D3-AED-035 D3-AED-034 D3-AED-048 D3-AED-082 D3-AED-083 D3-AED-080 with a VF patient and the forced decision shock the session log receives analysisStarted, analysisDecided shock, defibrillate 200 J and, 3 s into the CPR status, cprMetronome on; Resume Analyzing sends cprMetronome off and a new analysisStarted", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await instructor.command({ type: "setNextAnalysisOverride", decision: "shock" });
    await aedWithPatient(device, instructor, serverControl, "vf");
    await expect.poll(() => instructor.eventsOfType("analysisStarted")).toHaveLength(1);
    await expect(device.part("therapy-line-prompt")).toHaveText([
      "Analyzing,",
      "Do Not Touch Patient!",
    ]);

    await advanceInSteps(device, serverControl, ANALYSIS_MS, STEP_MS);
    await expect.poll(() => instructor.eventsOfType("analysisDecided")).toHaveLength(1);
    expect(instructor.eventsOfType("analysisDecided")[0]?.payload).toMatchObject({
      decision: "shock",
    });
    await expect(device.part("therapy-line-prompt")).toHaveText("Shock Advised!");
    await expect(device.part("therapy-line-subPrompt")).toHaveText("Charging to 200 J");

    await advanceInSteps(
      device,
      serverControl,
      CHARGE_START_MS + CHARGE_200_J_MS + OFF_EDGE_MS,
      STEP_MS,
    );
    await expect(device.part("therapy-line-prompt")).toHaveText([
      "Do Not Touch Patient!",
      "Press Shock Button",
    ]);
    await device.pressKey("Shock");
    await expect.poll(() => instructor.eventsOfType("defibrillate")).toHaveLength(1);
    expect(instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      energyJ: 200,
      synchronized: false,
      shockNumber: 1,
    });
    await expect(device.part("therapy-line-prompt")).toHaveText("Shock Delivered");
    await expect(device.part("therapy-line-note")).toHaveText("200.0 J Delivered");

    await advanceInSteps(device, serverControl, 1200 + OFF_EDGE_MS, STEP_MS);
    await expect(device.part("therapy-line-prompt")).toHaveText([
      "Paused,",
      "If Needed, Begin CPR",
    ]);
    expect(instructor.eventsOfType("cprMetronome")).toHaveLength(0);
    await advanceInSteps(device, serverControl, METRONOME_START_MS, STEP_MS);
    await expect.poll(() => instructor.eventsOfType("cprMetronome")).toHaveLength(1);
    expect(instructor.eventsOfType("cprMetronome")[0]?.payload).toMatchObject({
      on: true,
      ratio: "30:2",
      patient: "adult",
    });

    await device.pressKey("Soft key 1");
    await expect.poll(() => instructor.eventsOfType("cprMetronome")).toHaveLength(2);
    expect(instructor.eventsOfType("cprMetronome")[1]?.payload).toMatchObject({ on: false });
    await expect.poll(() => instructor.eventsOfType("analysisStarted")).toHaveLength(2);
    await expect(device.part("therapy-line-prompt")).toHaveText([
      "Analyzing,",
      "Do Not Touch Patient!",
    ]);
  });

  test("D3-AED-034 D3-AED-035 D3-AED-065 D3-AED-066 with the forced decision noShock the log shows analysisDecided noShock and no defibrillate, and the CPR status follows", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await instructor.command({ type: "setNextAnalysisOverride", decision: "noShock" });
    await aedWithPatient(device, instructor, serverControl, "vf");
    await advanceInSteps(device, serverControl, ANALYSIS_MS, STEP_MS);
    await expect.poll(() => instructor.eventsOfType("analysisDecided")).toHaveLength(1);
    expect(instructor.eventsOfType("analysisDecided")[0]?.payload).toMatchObject({
      decision: "noShock",
    });
    await expect(device.part("therapy-line-prompt")).toHaveText("No Shock Advised!");
    await advanceInSteps(device, serverControl, 2000 + OFF_EDGE_MS, STEP_MS);
    await expect(device.part("therapy-line-prompt")).toHaveText([
      "Paused,",
      "If Needed, Begin CPR",
    ]);
    expect(instructor.eventsOfType("defibrillate")).toHaveLength(0);
  });
});

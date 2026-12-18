import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MANUAL_ENTRY_MS } from "../pages/monitor-c3.page.js";
import { joinC3, openDevicesTab, startSession } from "../support/monitor-c3-journey-steps.js";
import {
  NEONATE_RESULT_MS,
  PACING_CURRENT_MA,
  attachEcg,
  attachPads,
  forceShockDecision,
  openDevice,
  selectNeonate,
  startManualScene,
  startNibpScene,
  startPacer,
  startPacingScene,
} from "../support/monitor-c3-steps.js";

import type { MonitorC3Page } from "../pages/monitor-c3.page.js";
import type { StartedSession } from "../support/monitor-c3-journey-steps.js";
import type { OpenedDevice } from "../support/monitor-c3-steps.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** Page time after the Charge press at which 200 J is charged (C3-MAN-029) and a little more for the screen to read the state. */
const CHARGED_AFTER_MS = 5_400;

/** The time the Shock key is held until the energy is delivered in Async mode and in AED mode (C3-MAN-041, C3-AED-049). */
const SHOCK_HOLD_MS = 200;

/** The time the Shock key is held in Sync and Auto Sync mode: longer than the 800 ms between two QRS complexes at 75 /min, and past the 1 s of Auto Sync (C3-SYN-009, C3-SYN-011). */
const SYNC_HOLD_MS = 1_100;

/** Time without a QRS the device needs before the QRS detection reads "no QRS": the last QRS must be older than 2 s (C3-SYN-006, OQ-708). */
const NO_QRS_WAIT_MS = 2_500;

/** Detents of the jog dial in the sync menu from `Auto Sync.` up to `Sync.` and to `Async.` (counter-clockwise, C3-SYN-003). */
const DETENTS_TO_SYNC = -1;
const DETENTS_TO_ASYNC = -2;

/** Detents of the jog dial from the row `Off` up to `Adult 30:2` (counter-clockwise, C3-CPR-003). */
const DETENTS_TO_ADULT_30_2 = -1;

/** Page time that lets the session log a device action of its own session time: it logs one action per type for each session time (C3-PAC-096), and a voice prompt starts 0.5 s after its state (C3-SND-011). */
const SETTLE_MS = 100;
const VOICE_OFFSET_MS = 700;

/** Page time after the Analyse press at which a forced shock is ready: charging from t0 + 5.2 s takes 5.3 s (C3-AED-036). */
const READY_AFTER_MS = 10_600;

/** Page time after the Analyse press at which a negative result has been shown for a moment: the decision comes at t0 + 8.6 s (C3-AED-035). */
const NO_SHOCK_AFTER_MS = 8_800;

/** Time the pacer needs to deliver pulses that show in the curves, in page ms. */
const FIRST_PULSES_MS = 4_000;

/** Time the sinus rhythm needs for the HR to show a number and for `STIM` to turn steady after the start (C3-ECG-018, C3-PAC-042). */
const INHIBITED_SETTLE_MS = 9_000;

/** The frequency OVERDRIVE sets from the HR of 75 /min: ten less, rounded down to a multiple of 5 (C3-PAC-033). */
const OVERDRIVE_RATE_BPM = 65;

/** The time the control panel gets to show a state the device reported, in real ms. */
const PANEL_WAIT_MS = 20_000;

/** The name of a MonitorC3 in a row of the Debriefing: the model name and the last four hex digits of the instance id. */
const DEVICE_NAME = /MonitorC3 [0-9a-f]{4}/u;

/** Opens the sync menu with softkey 2, moves the highlight by whole detents and applies it with a jog press (C3-SYN-001, C3-SYN-003). */
async function chooseSyncMode(device: MonitorC3Page, detents: number): Promise<void> {
  await device.advance(SETTLE_MS);
  await device.press("Softkey 2");
  await device.turnDial(detents);
  await device.pressDial();
  await expect(device.softkeyMenu()).toHaveCount(0);
}

/** Charges the energy and waits for `Ready for shock` (C3-MAN-029, C3-MAN-031). */
async function chargeUntilReady(device: MonitorC3Page): Promise<void> {
  await device.press("Charge");
  await device.advance(CHARGED_AFTER_MS);
  await expect(device.instructionLine().getByText("Ready for shock")).toBeVisible();
}

test.describe("MonitorC3 manual therapy through the session server", () => {
  test("C3-MAN-029 C3-MAN-031 C3-MAN-041 C3-MAN-064 C3-CPR-001 C3-CPR-020 C3-SYN-017 a manual shock with the metronome running: Async, 200 J, the shock is logged", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await startManualScene({ device, instructor });

    await device.press("Softkey 1");
    await device.turnDial(DETENTS_TO_ADULT_30_2);
    await device.pressDial();
    await expect(device.screen().getByText("Metronome: Adult 30:2")).toBeVisible();
    await expect
      .poll(() => instructor.eventsOfType("cprMetronome").at(-1)?.payload)
      .toMatchObject({ on: true, ratio: "30:2", patient: "adult" });

    await chooseSyncMode(device, DETENTS_TO_ASYNC);
    await expect
      .poll(() => instructor.eventsOfType("syncChanged").at(-1)?.payload)
      .toMatchObject({ on: false });

    await chargeUntilReady(device);
    await device.hold("Shock", SHOCK_HOLD_MS);
    await expect(device.instructionLine().getByText("Shock performed - Perform CPR")).toBeVisible();
    await expect(device.counter(1)).toContainText("1");
    await expect
      .poll(() => instructor.eventsOfType("defibrillate").map((entry) => entry.payload))
      .toMatchObject([{ energyJ: 200, synchronized: false, shockNumber: 1 }]);
  });

  test("C3-SYN-004 C3-SYN-009 C3-SYN-012 C3-SYN-017 C3-SYN-018 the Sync mode: the held Shock key releases the energy on a QRS and the shock is logged as synchronised", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await startManualScene({ device, instructor });

    await chooseSyncMode(device, DETENTS_TO_SYNC);
    await expect
      .poll(() => instructor.eventsOfType("syncChanged").at(-1)?.payload)
      .toMatchObject({ on: true, mode: "sync" });
    await chargeUntilReady(device);
    await expect(device.screen().getByTestId("sync-sync")).toHaveAttribute("data-filled", "true");
    await device.hold("Shock", SYNC_HOLD_MS);
    await expect(device.instructionLine().getByText("Shock performed - Perform CPR")).toBeVisible();
    await expect
      .poll(() => instructor.eventsOfType("defibrillate").map((entry) => entry.payload))
      .toMatchObject([{ energyJ: 200, synchronized: true, shockNumber: 1 }]);
  });

  test("C3-SYN-011 C3-SYN-015 C3-SYN-017 Auto Sync, the mode of the first manual entry: with a QRS the held Shock key releases a synchronised shock", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await startManualScene({ device, instructor });
    await expect
      .poll(() => instructor.eventsOfType("syncChanged").at(-1)?.payload)
      .toMatchObject({ on: true, mode: "autoSync" });

    await chargeUntilReady(device);
    await expect(device.screen().getByTestId("sync-sync")).toHaveAttribute("data-filled", "true");
    await device.hold("Shock", SYNC_HOLD_MS);
    await expect(device.instructionLine().getByText("Shock performed - Perform CPR")).toBeVisible();
    await expect
      .poll(() => instructor.eventsOfType("defibrillate").map((entry) => entry.payload))
      .toMatchObject([{ energyJ: 200, synchronized: true, shockNumber: 1 }]);
  });

  test("C3-SYN-006 C3-SYN-011 Auto Sync without a QRS (ventricular fibrillation): the shock is released asynchronously after 1 s", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await startManualScene({ device, instructor });
    await instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("vf") });
    await device.advance(NO_QRS_WAIT_MS);

    await chargeUntilReady(device);
    await expect(device.screen().getByTestId("sync-async")).toHaveAttribute("data-filled", "true");
    await device.hold("Shock", SYNC_HOLD_MS);
    await expect(device.instructionLine().getByText("Shock performed - Perform CPR")).toBeVisible();
    await expect
      .poll(() => instructor.eventsOfType("defibrillate").map((entry) => entry.payload))
      .toMatchObject([{ energyJ: 200, synchronized: false, shockNumber: 1 }]);
  });
});

/** The file names of requested voice prompts without the content hash of the bundler. */
function promptFiles(urls: readonly string[]): readonly string[] {
  return urls.map((url) => (url.split("/").at(-1) ?? url).replace(/-[\w-]{8}\.mp3$/u, ".mp3"));
}

test.describe("MonitorC3 AED mode through the session server", () => {
  test("C3-AED-019 C3-AED-036 C3-AED-045 C3-AED-049 C3-AED-085 C3-SND-011 C3-SND-024 an AED cycle with a shockable analysis: analysis, charge, Deliver shock, shock, the verified prompts are requested", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await device.bootInAed();
    await attachEcg(instructor);
    await attachPads(instructor);
    await forceShockDecision(instructor);
    await expect(device.screen().getByText("DEauto", { exact: true })).toBeVisible();
    await expect(device.instructionLine().getByText("Press Analyse")).toBeVisible();
    await device.advance(VOICE_OFFSET_MS);

    await device.press("Analyse");
    await expect(device.instructionLine().getByText("Do not touch patient")).toBeVisible();
    await device.advance(READY_AFTER_MS);
    await expect(device.instructionLine().getByText("Deliver shock")).toBeVisible();
    await device.advance(VOICE_OFFSET_MS);
    await device.hold("Shock", SHOCK_HOLD_MS);
    await expect(device.instructionLine().getByText("Shock performed - Perform CPR")).toBeVisible();
    await device.advance(VOICE_OFFSET_MS);

    await expect
      .poll(() => instructor.eventsOfType("analysisDecided").map((entry) => entry.payload.decision))
      .toEqual(["shock"]);
    await expect
      .poll(() => instructor.eventsOfType("defibrillate").map((entry) => entry.payload))
      .toMatchObject([{ energyJ: 200, synchronized: false, shockNumber: 1 }]);
    // Every prompt is verified, so each one is requested once (C3-SND-024, FD-02).
    expect(promptFiles(device.voicePrompts())).toEqual([
      "voice-press-analyse.mp3",
      "voice-do-not-touch-analysing.mp3",
      "voice-deliver-shock.mp3",
      "voice-shock-performed.mp3",
    ]);
  });

  test("C3-AED-035 C3-AED-055 C3-SND-011 C3-SND-024 an AED cycle with a non-shockable analysis: Shock not recommended, no shock", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await device.bootInAed();
    await attachEcg(instructor);
    await attachPads(instructor);
    await expect(device.screen().getByText("DEauto", { exact: true })).toBeVisible();

    await device.press("Analyse");
    await device.advance(NO_SHOCK_AFTER_MS);
    await expect(device.instructionLine().getByText("Shock not recommended")).toBeVisible();
    await device.advance(VOICE_OFFSET_MS);
    await expect
      .poll(() => instructor.eventsOfType("analysisDecided").map((entry) => entry.payload.decision))
      .toEqual(["noShock"]);
    expect(instructor.eventsOfType("defibrillate")).toHaveLength(0);
    expect(promptFiles(device.voicePrompts())).toEqual([
      "voice-do-not-touch-analysing.mp3",
      "voice-shock-not-recommended.mp3",
    ]);
  });
});

/** A session whose monitor is a MonitorC3 that has joined, with the run started. */
interface C3Run {
  readonly opened: OpenedDevice;
  readonly started: StartedSession;
}

async function startC3Run(page: Page, serverControl: ServerControl): Promise<C3Run> {
  const started = await startSession(page, serverControl);
  const opened = await joinC3(page, started);
  return { opened, started };
}

test.describe("MonitorC3 pacer through the session server", () => {
  test("C3-PAC-022 C3-PAC-031 C3-PAC-038 C3-PAC-045 C3-PAC-096 C3-PAC-102 pacing in DEMAND with capture: the control panel sees the capture", async ({
    page,
    serverControl,
  }) => {
    const { opened, started } = await startC3Run(page, serverControl);
    const { device, instructor } = opened;
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await device.advance(FIRST_PULSES_MS);
    await expect(device.instructionLine().getByText("Pacing")).toBeVisible();
    await expect(device.pacerSpikes().first()).toBeVisible();
    expect(instructor.eventsOfType("pacingChanged").at(-1)?.payload).toMatchObject({
      on: true,
      rateBpm: 70,
      currentMa: PACING_CURRENT_MA,
      mode: "demand",
      paused: false,
    });

    const devices = await openDevicesTab(page, started);
    await expect(devices.controlledRow().getByText("DEMAND 70/50")).toBeVisible({
      timeout: PANEL_WAIT_MS,
    });
    await expect(
      page.getByRole("button", { name: /^Pacing · captured, 70\/min · 50 mA$/u }),
    ).toBeVisible({ timeout: PANEL_WAIT_MS });
  });

  test("C3-PAC-050 C3-PAC-051 the pause stops the stimulation and Continue pacing resumes it", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    const opened = { device, instructor };
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await device.advance(FIRST_PULSES_MS);

    await device.press("Softkey 6");
    await expect(device.instructionLine().getByText("Pause pacing?")).toBeVisible();
    await device.press("Softkey 3");
    await expect(device.instructionLine().getByText("Pause", { exact: true })).toBeVisible();
    await expect(device.stimMarker()).toHaveCount(0);
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload)
      .toMatchObject({ on: true, paused: true, pauseKind: "stopped" });

    await device.advance(SETTLE_MS);
    await device.press("Softkey 4");
    await expect(device.instructionLine().getByText("Continue pacing?")).toBeVisible();
    await device.press("Softkey 3");
    await expect(device.instructionLine().getByText("Pacing", { exact: true })).toBeVisible();
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload)
      .toMatchObject({ on: true, paused: false });
  });

  test("C3-PAC-055 C3-PAC-056 C3-PAC-082 lead II lost in DEMAND: the FIX prompt, and Yes continues the pacing in FIX", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    const opened = { device, instructor };
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await device.advance(FIRST_PULSES_MS);

    await instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb5", off: ["LL"] },
    });
    await expect(device.instructionLine().getByText("Switch pacer to FIX mode?")).toBeVisible();
    await expect(device.screen().getByText("DEauto", { exact: true })).toBeVisible();
    await expect(device.pacerSpikes()).toHaveCount(0);

    await device.advance(SETTLE_MS);
    await device.press("Softkey 3");
    await expect(device.instructionLine().getByText("Pacing", { exact: true })).toBeVisible();
    await expect(device.pacerPanel()).toContainText("FIX");
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload)
      .toMatchObject({ on: true, mode: "nonDemand", paused: false });
  });

  test("C3-PAC-029 C3-PAC-033 C3-PAC-035 CC-14 OVERDRIVE and the stopped pause are rows of the run record with the model of the device", async ({
    page,
    serverControl,
  }) => {
    const { opened, started } = await startC3Run(page, serverControl);
    const { device, instructor } = opened;
    await startPacingScene(opened, "sinus");
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await device.advance(INHIBITED_SETTLE_MS);

    await device.press("Softkey 4");
    await expect(device.instructionLine().getByText("Select mode")).toBeVisible();
    await device.press("Softkey 5");
    await expect(device.pacerPanel()).toContainText("OVERDRIVE");
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload)
      .toMatchObject({ on: true, mode: "demand", overdrive: true, rateBpm: OVERDRIVE_RATE_BPM });

    await device.advance(SETTLE_MS);
    await device.press("Softkey 6");
    await device.press("Softkey 3");
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload)
      .toMatchObject({ paused: true, pauseKind: "stopped", overdrive: true });

    await openDevicesTab(page, started);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(debriefing.entry("Pacing started · Demand · 70/min · 10 mA")).toContainText(
      DEVICE_NAME,
    );
    await expect(
      debriefing.entry(`Pacing changed · OVERDRIVE · ${String(OVERDRIVE_RATE_BPM)}/min · 50 mA`),
    ).toContainText(DEVICE_NAME);
    await expect(
      debriefing.entry(
        `Pacing paused · stopped · OVERDRIVE · ${String(OVERDRIVE_RATE_BPM)}/min · 50 mA`,
      ),
    ).toContainText(DEVICE_NAME);
  });
});

test.describe("MonitorC3 device-state rows of the run record", () => {
  test("C3-AED-033 C3-AED-055 C3-SYN-015 C3-SYN-017 CC-14 the analysis and the Auto Sync and Sync modes are rows of the run record", async ({
    page,
    serverControl,
  }) => {
    const { opened, started } = await startC3Run(page, serverControl);
    const { device, instructor } = opened;
    await device.bootInAed();
    await attachEcg(instructor);
    await attachPads(instructor);
    await expect(device.screen().getByText("DEauto", { exact: true })).toBeVisible();
    await device.press("Analyse");
    await device.advance(NO_SHOCK_AFTER_MS);
    await expect(device.instructionLine().getByText("Shock not recommended")).toBeVisible();

    await device.press("Manual");
    await device.advance(MANUAL_ENTRY_MS);
    await expect(device.therapyPanel()).toBeVisible();
    await chooseSyncMode(device, DETENTS_TO_SYNC);
    await expect
      .poll(() => instructor.eventsOfType("syncChanged").map((entry) => entry.payload))
      .toMatchObject([{ mode: "autoSync" }, { mode: "sync" }]);

    await openDevicesTab(page, started);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    // "Sync on" must not match the row "Auto Sync on" (the entry filter is a substring match).
    for (const text of [
      "Analysis started",
      "Analysis: no shock advised",
      "Auto Sync on",
      /(?<!Auto )Sync on/u,
    ]) {
      await expect(debriefing.entry(text).first()).toContainText(DEVICE_NAME);
    }
  });

  test("C3-NBP-009 CC-14 a NIBP result is a row of the run record", async ({
    page,
    serverControl,
  }) => {
    const { opened, started } = await startC3Run(page, serverControl);
    await startNibpScene(opened);
    await selectNeonate(opened.device);
    await opened.device.press("Softkey 6");
    await opened.device.advance(NEONATE_RESULT_MS);
    await expect(
      opened.device.nibpInterface().getByText("123 / 83", { exact: true }),
    ).toBeVisible();

    await openDevicesTab(page, started);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(debriefing.entry("NIBP 123/83 (96)")).toContainText(DEVICE_NAME);
  });
});

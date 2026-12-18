import { expect, test } from "../fixtures/test.js";
import {
  PACING_CURRENT_MA,
  attachEcg,
  attachPads,
  openDevice,
  startPacer,
  startPacingScene,
} from "../support/monitor-c3-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { OpenedDevice } from "../support/monitor-c3-steps.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-c3";

/** Detents of the jog dial from 200 J to 185 J (C3-MAN-021): the box shows the energy being edited. */
const ENERGY_DETENTS_DOWN = -3;

/** Page time after the Charge press at which the bar stands at about a third: 200 J charges in 5.3 s (C3-MAN-029). */
const CHARGING_FRAME_AFTER_MS = 1_200;

/** Page time after the Charge press at which 200 J is charged (C3-MAN-029) and a little more for the screen to read the state. */
const CHARGED_AFTER_MS = 5_400;

/**
 * The time the Shock key is held until the energy is delivered in Async mode (C3-MAN-041). Under the
 * start value Auto Sync a hold of 0.2 s ends before a QRS and delivers nothing (C3-SYN-011, SY13),
 * so the test chooses Async first.
 */
const SHOCK_HOLD_MS = 200;

/** Detents of the jog dial in the sync menu from `Auto Sync.` up to `Sync.` and to `Async.` (counter-clockwise, C3-SYN-003). */
const DETENTS_TO_SYNC = -1;
const DETENTS_TO_ASYNC = -2;

/** Detents of the jog dial from the row `Off` up to `Adult 30:2` (counter-clockwise, C3-CPR-003). */
const DETENTS_TO_ADULT_30_2 = -1;

/** Detents from the row `Off` up to `Child 15:2`: Adult 30:2, Adult cont., Child 30:2, Child 15:2 (C3-CPR-001). */
const DETENTS_TO_CHILD_15_2 = -4;

/** Detents of the jog dial that raise the intensity from 0 mA to {@link PACING_CURRENT_MA} are in the steps; this is the time the HR field needs to settle on the paced rate (C3-ECG-018, C3-PAC-039). */
const PACED_HR_SETTLE_MS = 12_000;

/** The frequency of the running baseline in /min: slow enough that the large lozenge, which stands for half the RR interval of the HR, is still on when `STIM` has gone out (C3-PAC-042, C3-PAC-044). */
const SLOW_RATE_BPM = 35;

/** Time the sinus rhythm needs for the HR to show and for `STIM` to turn steady after the start (C3-ECG-018, C3-PAC-042). */
const INHIBITED_SETTLE_MS = 9_000;

/** Time the pacer needs to deliver pulses for the baselines that show the spikes, in page ms. */
const FIRST_PULSES_MS = 4_000;

test.beforeEach(requireVisualContainer);

/**
 * Switches the device on with the Manual key, puts the ECG cable and the pads on the patient and
 * waits until the device shows the pads lead, so that the impedance is `OK` and curve field 1 reads
 * `DEauto` (C3-MAN-010, C3-MAN-060). The page clock is paused, so only after this the traces do
 * not depend on when the snapshots arrived (TE-03).
 */
async function startManual(opened: OpenedDevice): Promise<void> {
  await opened.device.bootInManual();
  await attachEcg(opened.instructor);
  await attachPads(opened.instructor);
  await expect(opened.device.screen().getByText("DEauto", { exact: true })).toBeVisible();
  await expect(opened.device.therapyPanel()).toBeVisible();
}

test.describe("MonitorC3 manual therapy at a frozen session time", () => {
  test("C3-MAN-061 manual mode at its entry: Assess heart rhythm with the jog symbol, the energy box highlighted", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await expect(opened.device.instructionLine().getByText("Assess heart rhythm")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "manual-entry", PREFIX);
  });

  test("C3-MAN-021 the energy being edited with the jog dial: the inverted energy box and the jog symbol before the instruction", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.turnDial(ENERGY_DETENTS_DOWN);
    await expect(opened.device.screen().getByText("185", { exact: true })).toBeVisible();
    await expect(
      opened.device.instructionLine().getByText("Select energy / Charge energy"),
    ).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "manual-energy-edit", PREFIX);
  });

  test("C3-MAN-028 charging: Charging, the bar filling and Cancel in position 7", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.press("Charge");
    await opened.device.advance(CHARGING_FRAME_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Charging")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Charging")).toBeVisible();
    await expectScreenshot(page, "manual-charging", PREFIX);
  });

  test("C3-MAN-031 ready: Ready for shock without the jog symbol, the bar full", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.press("Charge");
    await opened.device.advance(CHARGED_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Ready for shock")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Ready for shock")).toBeVisible();
    await expectScreenshot(page, "manual-ready", PREFIX);
  });

  test("C3-MAN-041 C3-SYN-004 after the shock in Async mode: Shock performed - Perform CPR, the counter at 1, the CPR timer restarted and the pie with its radius line", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.press("Softkey 2");
    await opened.device.turnDial(DETENTS_TO_ASYNC);
    await opened.device.pressDial();
    await expect(opened.device.screen().getByTestId("softkey-menu")).toHaveCount(0);
    await opened.device.press("Charge");
    await opened.device.advance(CHARGED_AFTER_MS);
    await opened.device.hold("Shock", SHOCK_HOLD_MS);
    await expect(
      opened.device.instructionLine().getByText("Shock performed - Perform CPR"),
    ).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(
      opened.device.instructionLine().getByText("Shock performed - Perform CPR"),
    ).toBeVisible();
    await expectScreenshot(page, "manual-after-shock", PREFIX);
  });

  test("C3-CPR-001 C3-SCR-057 the metronome menu with the running mode Adult 30:2 highlighted and the row Volume 10 with the jog dial symbol", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.press("Softkey 1");
    await opened.device.turnDial(DETENTS_TO_ADULT_30_2);
    await opened.device.pressDial();
    await expect(opened.device.screen().getByText("Metronome: Adult 30:2")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await opened.device.press("Softkey 1");
    await expect(opened.device.screen().getByTestId("softkey-menu")).toBeVisible();
    await opened.device.releaseFocus();
    await expect(opened.device.screen().getByText("Volume 10")).toBeVisible();
    await expectScreenshot(page, "metronome-menu", PREFIX);
  });

  test("C3-MAN-007 the panel line Metronome: Child 15:2 while the metronome runs", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.press("Softkey 1");
    await opened.device.turnDial(DETENTS_TO_CHILD_15_2);
    await opened.device.pressDial();
    await expect(opened.device.screen().getByTestId("softkey-menu")).toHaveCount(0);
    await expect(opened.device.screen().getByText("Metronome: Child 15:2")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.screen().getByText("Metronome: Child 15:2")).toBeVisible();
    await expectScreenshot(page, "metronome-running", PREFIX);
  });

  test("C3-SYN-001 C3-SCR-057 the sync menu over softkey 2 with the rows Async., Sync. and Auto Sync., the active mode Auto Sync. highlighted", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await opened.device.press("Softkey 2");
    await expect(opened.device.screen().getByTestId("softkey-menu")).toBeVisible();
    await opened.device.releaseFocus();
    await expect(
      opened.device.screen().getByTestId("softkey-menu").getByText("Auto Sync.", { exact: true }),
    ).toBeVisible();
    await expectScreenshot(page, "sync-menu", PREFIX);
  });

  test("C3-SYN-018 C3-SYN-006 C3-SYN-007 Sync mode charged to Ready for shock: SYNC filled and the QRS markers on the sinus rhythm", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManual(opened);
    await opened.device.press("Softkey 2");
    await opened.device.turnDial(DETENTS_TO_SYNC);
    await opened.device.pressDial();
    await expect(opened.device.screen().getByTestId("softkey-menu")).toHaveCount(0);
    await opened.device.press("Charge");
    await opened.device.advance(CHARGED_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Ready for shock")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Ready for shock")).toBeVisible();
    await expect(opened.device.screen().getByTestId("sync-sync")).toHaveAttribute(
      "data-filled",
      "true",
    );
    await expectScreenshot(page, "sync-ready", PREFIX);
  });
});

test.describe("MonitorC3 pacer at a frozen session time", () => {
  test("C3-PAC-003 C3-PAC-004 C3-PAC-083 the electrode placement picture at the first entry to pacer mode: the window over the curves and the panel, Recommended electrode placement and OK", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await opened.device.press("Pacer");
    await expect(opened.device.placementPicture()).toBeVisible();
    await expect(
      opened.device.instructionLine().getByText("Recommended electrode placement"),
    ).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "pacer-placement", PREFIX);
  });

  test("C3-PAC-009 C3-PAC-016 C3-PAC-015 the inactive panel: Pacer, DEMAND, 0mA and 70/min, Select intensity/frequency and the tabs Intens. and Freq.", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await opened.device.press("Pacer");
    await opened.device.press("Softkey 4");
    await expect(opened.device.pacerPanel()).toBeVisible();
    await expect(
      opened.device.instructionLine().getByText("Select intensity/frequency"),
    ).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "pacer-idle", PREFIX);
  });

  test("C3-PAC-017 C3-PAC-045 C3-PAC-046 C3-PAC-044 the running pacer at 35 /min on a captured rhythm: Pacing, the spikes, the small lozenges and the large lozenge in the heart row", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA, { rateBpm: SLOW_RATE_BPM });
    await opened.device.advance(PACED_HR_SETTLE_MS);
    await expect(opened.device.instructionLine().getByText("Pacing")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.pacerSpikes().first()).toBeVisible();
    await expect(opened.device.largeLozenge()).toBeVisible();
    await expectScreenshot(page, "pacer-running", PREFIX);
  });

  test("C3-PAC-019 C3-PAC-015 C3-PAC-042 C3-PAC-040 the intensity selected while the sinus rhythm inhibits the pacer: STIM steady, the inverted box, the jog symbol, Select intensity, plain labels with Intens. greyed and OK", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened, "sinus");
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await opened.device.advance(INHIBITED_SETTLE_MS);
    await opened.device.press("Softkey 3");
    await expect(opened.device.instructionLine().getByText("Select intensity")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Select intensity")).toBeVisible();
    await expect(opened.device.stimMarker()).toBeVisible();
    await expect(opened.device.pacerSpikes()).toHaveCount(0);
    await expectScreenshot(page, "pacer-intensity-selected", PREFIX);
  });

  test("C3-PAC-050 C3-PAC-015 the paused pacer: Pause, no STIM, Continue pacing as a wide tab and Off", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await opened.device.advance(FIRST_PULSES_MS);
    await opened.device.press("Softkey 6");
    await expect(opened.device.instructionLine().getByText("Pause pacing?")).toBeVisible();
    await opened.device.press("Softkey 3");
    await expect(opened.device.instructionLine().getByText("Pause", { exact: true })).toBeVisible();
    await expect(opened.device.stimMarker()).toHaveCount(0);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Pause", { exact: true })).toBeVisible();
    await expectScreenshot(page, "pacer-paused", PREFIX);
  });

  test("C3-PAC-055 C3-PAC-082 SC-173 lead II lost in DEMAND: the prompt Switch pacer to FIX mode? in the instruction line, Yes and No, curve field 1 DEauto and no spikes", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await opened.device.advance(FIRST_PULSES_MS);
    await opened.instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb5", off: ["LL"] },
    });
    await expect(
      opened.device.instructionLine().getByText("Switch pacer to FIX mode?"),
    ).toBeVisible();
    await expect(opened.device.screen().getByText("DEauto", { exact: true })).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(
      opened.device.instructionLine().getByText("Switch pacer to FIX mode?"),
    ).toBeVisible();
    await expect(opened.device.pacerSpikes()).toHaveCount(0);
    await expectScreenshot(page, "pacer-ecg-lost", PREFIX);
  });

  test("C3-PAC-029 C3-PAC-033 SC-164 the mode selection: Select mode, FIX and DEMAND with the current mode greyed, OVR greyed without a heart rate", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await opened.device.press("Pacer");
    await opened.device.press("Softkey 4");
    await expect(opened.device.pacerPanel()).toBeVisible();
    await opened.device.press("Softkey 4");
    await expect(opened.device.instructionLine().getByText("Select mode")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Select mode")).toBeVisible();
    await expectScreenshot(page, "pacer-mode-selection", PREFIX);
  });

  test("C3-PAC-033 C3-PAC-084 SC-165 OVERDRIVE selected from the heart rate 75 /min: the left column with (OVERDRIVE) and the frequency 65 /min", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened, "sinus");
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await opened.device.advance(INHIBITED_SETTLE_MS);
    await opened.device.press("Softkey 4");
    await opened.device.press("Softkey 5");
    await expect(opened.device.pacerPanel()).toContainText("OVERDRIVE");
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.pacerPanel()).toContainText("OVERDRIVE");
    await expectScreenshot(page, "pacer-overdrive", PREFIX);
  });

  test("C3-PAC-050 C3-PAC-054 SC-169 the prompt Pause pacing? in the instruction line with Yes and No, the pacer running", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened, "sinus");
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await opened.device.advance(INHIBITED_SETTLE_MS);
    await opened.device.press("Softkey 6");
    await expect(opened.device.instructionLine().getByText("Pause pacing?")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Pause pacing?")).toBeVisible();
    await expectScreenshot(page, "pacer-pause-prompt", PREFIX);
  });

  test("C3-PAC-051 C3-PAC-054 SC-170 the prompt Continue pacing? in the instruction line with Yes and No, the pacer paused", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);
    await opened.device.advance(FIRST_PULSES_MS);
    await opened.device.press("Softkey 6");
    await opened.device.press("Softkey 3");
    await expect(opened.device.instructionLine().getByText("Pause", { exact: true })).toBeVisible();
    await opened.device.press("Softkey 4");
    await expect(opened.device.instructionLine().getByText("Continue pacing?")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Continue pacing?")).toBeVisible();
    await expectScreenshot(page, "pacer-continue-prompt", PREFIX);
  });

  test("C3-PAC-091 C3-PAC-041 C3-PAC-045 monitoring mode while the pacer runs in the background at 35 /min: the spikes in the ECG curves, STIM, the large lozenge and the small lozenges in curve field 1, no pacer panel", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA, { rateBpm: SLOW_RATE_BPM });
    await opened.device.press("Monitor");
    await expect(opened.device.pacerPanel()).toHaveCount(0);
    await opened.device.advance(PACED_HR_SETTLE_MS);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.pacerSpikes().first()).toBeVisible();
    await expect(opened.device.stimMarker()).toBeVisible();
    await expect(opened.device.largeLozenge()).toBeVisible();
    await expectScreenshot(page, "pacer-background", PREFIX);
  });
});

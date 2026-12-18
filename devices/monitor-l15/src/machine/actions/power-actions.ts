import { assertEvent } from "xstate";

import { initialMonitoring } from "../../monitoring/index.js";
import { base } from "../base-setup.js";
import { NIBP_READY_MS, SPO2_READY_MS } from "../constants.js";
import { newRecordId, settingsFromProfile } from "../context.js";
import { messageTimerId } from "../message-state.js";
import { initialPacer } from "../pacer-context.js";
import { sessionTimeOf } from "../session-time.js";
import { modeOfStartEvent, startModeOf } from "../start-mode.js";
import { freshPatientRecord } from "../twelve-lead-context.js";

import type { MachineContext } from "../context.js";
import type { StartEvent } from "../events.js";

/** What changes in the context when the boot sequence ends. */
function bootFinished(context: MachineContext, failed: boolean): Partial<MachineContext> {
  const now = context.clock.now();
  return {
    lampTest: false,
    selfTestFailed: failed,
    lastDrainAtMs: now,
    modules: { spo2AtMs: now + SPO2_READY_MS, nibpAtMs: now + NIBP_READY_MS, co2AtMs: undefined },
  };
}

/** What a power-on sets before the boot sequence starts: the time, and the monitoring that starts again at every power-on. */
function poweredOn(context: MachineContext, lampTest: boolean): Partial<MachineContext> {
  return {
    lampTest,
    poweredOnAtMs: context.clock.now(),
    /** L15-ECG-003, L15-ECG-008, L15-SET-212, OQ-260: size, QRS volume and the SpO2 tone volume start again at every power on. */
    monitoring: initialMonitoring(
      context.settings.channel1,
      context.setup.monitoring.spo2Tone,
      context.setup.simulation.qrsVolumeAtPowerOn,
      context.clock.now(),
    ),
  };
}

/** Actions of the top level and the power sequence (TOP01 to TOP18). */
export const powerActions = {
  /**
   * Takes the setup profile chosen last into force (L15-SET-001). Only a power-on
   * after 30 s, or the first power-on, runs this action.
   */
  applyPendingSetup: base.assign(({ context }) => {
    const setup = context.pendingSetup;
    return {
      setup,
      setupProfileId: context.pendingSetupProfileId ?? context.setupProfileId,
      pendingSetupProfileId: undefined,
      alarmVolume: setup.alarms.alarmVolume,
      language: setup.general.language,
      pacer: initialPacer(setup),
    };
  }),

  /** TOP02: the settings come from the setup profile, the shock counter and the AED level are 0, `afterShock` is off and a new record starts (L15-AED-033) without the stored age and sex of a 12-lead (L15-L12-003). */
  startFreshSession: base.assign(({ context }) => ({
    settings: settingsFromProfile(context.setup),
    shockCount: 0,
    afterShock: false,
    aedLevel: 0,
    recordId: newRecordId(context.wallClock),
    twelveLead: freshPatientRecord(context.twelveLead),
  })),

  /** TOP01, TOP02: the key LEDs light for 1.1 s. */
  startLampTest: base.assign(({ context }) => poweredOn(context, true)),

  /** TOP17, TOP18: an instant start has no lamp test and no boot sequence (L15-PWR-042). */
  startInstant: base.assign(({ context }) => poweredOn(context, false)),

  /** TOP05: the key LEDs go off. */
  endLampTest: base.assign({ lampTest: false }),

  /** TOP06: the self-test passed; the modules start their clocks (L15-PWR-008). */
  finishBootPassed: base.assign(({ context }) => bootFinished(context, false)),

  /** TOP07: the self-test failed; the service LED stays lit and the device stays usable. */
  finishBootFailed: base.assign(({ context }) => bootFinished(context, true)),

  /** TOP06, TOP07: raises the start event of the mode that results from the setup (L15-PWR-010). */
  raiseStartMode: base.raise(({ context }): StartEvent => {
    const mode = startModeOf(context.setup);
    return { type: `start.${mode}` };
  }),

  /** The therapy region records the start mode (`TH001` to `TH006`). */
  setStartMode: base.assign(({ event }) => {
    assertEvent(event, ["start.manual", "start.aed", "start.advisory"]);
    return { mode: modeOfStartEvent(event) };
  }),

  /** TOP09, TOP11, TOP12: the device goes off. */
  markOff: base.assign(({ context }) => ({ offSince: context.wallClock.nowEpochMs() })),

  /** TOP11, TOP12: clears everything that belongs to the running device (L15-PWR-006). */
  clearOnPowerOff: base.assign({
    poweredOnAtMs: undefined,
    lampTest: false,
    selfTestFailed: false,
    mode: undefined,
    modules: { spo2AtMs: undefined, nibpAtMs: undefined, co2AtMs: undefined },
    chargingSinceMs: undefined,
    announcedWell: undefined,
    announcedFailure: undefined,
    messages: { active: [], counter: 0 },
    outline: undefined,
    menu: undefined,
  }),

  /** TOP11, TOP12: stops the timers of all active messages (MS05). */
  cancelMessageTimers: base.enqueueActions(({ context, enqueue }) => {
    for (const message of context.messages.active) {
      enqueue.cancel(messageTimerId(message.key));
    }
  }),

  /** TOP11, TOP12: stops the timers of the monitoring regions. */
  cancelMonitoringTimers: base.enqueueActions(({ enqueue }) => {
    for (const id of ["hrFirst", "hrUpdate", "apnea", "apneaTick", "openLead"]) {
      enqueue.cancel(id);
    }
  }),

  /** The device reports that it is on (`send:powerChanged`). */
  sendPowerOn: base.emit(({ context }) => ({
    type: "sendAction",
    action: { type: "powerChanged", on: true, at: sessionTimeOf(context.clock) },
  })),

  /** The device reports that it is off (`send:powerChanged`). */
  sendPowerOff: base.emit(({ context }) => ({
    type: "sendAction",
    action: { type: "powerChanged", on: false, at: sessionTimeOf(context.clock) },
  })),
};

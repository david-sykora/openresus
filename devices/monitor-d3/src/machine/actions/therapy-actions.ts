import { assertEvent } from "xstate";

import {
  pauseForCpr,
  enterAed,
  electrodesChanged,
  leaveAed,
  resumeAnalyzing,
  snapshotChanged,
} from "../../aed/aed-step.js";
import { syncConfirmDialog, syncSourceDialog } from "../../dialogs/sync-dialogs.js";
import { patientSizeOf, patternOf } from "../../metronome/metronome-pattern.js";
import { advanceMetronome, startMetronome, stopMetronome } from "../../metronome/metronome-step.js";
import { isRwave, rwavePeakMs } from "../../sync/rwave.js";
import { releaseShock, rwaveDetected } from "../../sync/sync-shock.js";
import { confirmSync, exitSync } from "../../sync/sync-step.js";
import {
  cableUnplugged,
  categoryChanged,
  enterManual,
  leaveManual,
  pressCharge,
  pressDisarm,
  pressEnergy,
  releaseEnergy,
} from "../../therapy/manual-step.js";
import { pressShock } from "../../therapy/shock-step.js";
import { advanceTherapy } from "../../therapy/therapy-advance.js";
import { unchanged } from "../../therapy/therapy-model.js";
import { base } from "../base-setup.js";
import { therapyInputOf } from "../therapy-selectors.js";
import { storeMetronome, storeTherapy } from "../therapy-store.js";
import { closedAssign } from "./ui-actions.js";

import type { TherapyInput, TherapyState, TherapyStep } from "../../therapy/therapy-model.js";
import type { MachineContext } from "../context.js";
import type { TherapyQueue } from "../therapy-store.js";
import type { PatientCategory } from "../trainee-settings.js";

/** A change of the therapy: a pure step from the state, the setup and the clock time. */
type TherapyCommand = (state: TherapyState, input: TherapyInput, nowMs: number) => TherapyStep;

/**
 * Runs one command on the therapy at the time of the clock. Events that are due at or before this
 * moment happen first, under the conditions in force before the command (a charge done, a message
 * end, the end of an AED state), so a key, a setting, a cable or a mode change at the exact moment
 * of a due event sees it done.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before.
 * @param command - The change.
 * @param inputOverride - What the command sees besides the context: the change that is about to be stored (a category, the cable, the patient).
 */
export function runTherapyCommand(
  queue: TherapyQueue,
  context: MachineContext,
  command: TherapyCommand,
  inputOverride: Partial<TherapyInput> = {},
): void {
  const nowMs = context.clock.now();
  const before = therapyInputOf(context);
  const input = { ...before, ...inputOverride };
  const settled = advanceTherapy(context.therapy, before, nowMs);
  const step = command(settled.state, input, nowMs);
  storeTherapy(
    queue,
    context,
    { state: step.state, effects: [...settled.effects, ...step.effects] },
    nowMs,
  );
}

/** An action that runs one command on the therapy. */
function therapyAction(command: TherapyCommand): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    runTherapyCommand(enqueue, context, command);
  });
}

/**
 * The patient category was replaced in the trainee settings (MA08, D3-MAN-020, D3-MAN-024): the
 * therapy selects the default energy of the new category.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before the change.
 * @param category - The new category.
 */
export function storeCategoryChange(
  queue: TherapyQueue,
  context: MachineContext,
  category: PatientCategory,
): void {
  if (context.traineeSettings.category !== category) {
    runTherapyCommand(queue, context, (state, input) => categoryChanged(state, input), {
      category,
    });
  }
}

/** The exit of AED mode stops the metronome, ends the AED state and removes its charge silently (AE34, D3-AED-007, D3-CPR-009). */
function stopAedTherapy(queue: TherapyQueue, context: MachineContext): void {
  const nowMs = context.clock.now();
  storeMetronome(queue, context, stopMetronome(context.metronome, nowMs), nowMs);
  runTherapyCommand(queue, context, (state) => leaveAed(state));
}

/** The actions of the therapy, sync and the metronome (07, 08). */
export const therapyActions = {
  /** MA01, D3-MAN-001 to D3-MAN-004: the entry into Manual Defib mode. */
  therapyEnterManual: therapyAction((state, input) => enterManual(state, input)),

  /** MA16, SY13, D3-MAN-007, D3-SYN-019: the exit from Manual Defib mode. */
  therapyLeaveManual: base.enqueueActions(({ context, enqueue }) => {
    runTherapyCommand(enqueue, context, (state, _input, nowMs) => leaveManual(state, nowMs));
  }),

  /** AE01 to AE04, D3-AED-001 to D3-AED-004: the entry into AED mode starts the protocol. */
  therapyEnterAed: therapyAction((state, input, nowMs) => enterAed(state, input, nowMs)),

  /** AE34, D3-AED-007, D3-CPR-009, D3-MAN-007: the exit from AED mode. */
  therapyLeaveAed: base.enqueueActions(({ context, enqueue }) => {
    stopAedTherapy(enqueue, context);
  }),

  /** The next event is due: charge done, the auto disarm, a repeat, the end of a message, a synchronised delivery. */
  therapyWake: therapyAction((state) => ({ state, effects: [] })),

  /** MA02, MA03, MA07, D3-MAN-017 to D3-MAN-023: `energyUp`. */
  energyUpKey: therapyAction((state, _input, nowMs) => pressEnergy(state, 1, nowMs)),
  /** MA02, MA03, MA07: `energyDown`. */
  energyDownKey: therapyAction((state, _input, nowMs) => pressEnergy(state, -1, nowMs)),
  /** D3-MAN-019: the release of `energyUp` ends the repeat. */
  energyUpRelease: therapyAction((state) => releaseEnergy(state, 1)),
  /** D3-MAN-019: the release of `energyDown` ends the repeat. */
  energyDownRelease: therapyAction((state) => releaseEnergy(state, -1)),

  /** MA04, MA05, MA15, D3-MAN-025 to D3-MAN-032: `charge`. */
  chargeKey: therapyAction((state, input, nowMs) => pressCharge(state, input, nowMs)),

  /** MA12, MA13, MA17, SY09, D3-MAN-042, D3-SYN-013: `shock` pressed. */
  shockKey: therapyAction((state, input, nowMs) => pressShock(state, input, nowMs)),
  /** SY11, D3-SYN-014: `shock` released. */
  shockRelease: therapyAction((state) => releaseShock(state)),

  /** MA09, D3-MAN-038: the `Disarm` soft key. */
  disarmPress: therapyAction((state, _input, nowMs) => pressDisarm(state, nowMs)),

  /**
   * MA11, D3-MAN-039, AE05 to AE07, AE09, AE19: the pads cable was plugged in or out. It runs before the
   * cable is stored, so the events due at this moment happen under the old cable and the command
   * sees the new one.
   */
  cableChanged: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "server.setTherapyCable");
    if (event.connected === context.therapyCable) {
      return;
    }
    runTherapyCommand(
      enqueue,
      context,
      (state, input, nowMs) => {
        const unplugged = event.connected ? unchanged(state) : cableUnplugged(state, nowMs);
        const electrodes = electrodesChanged(unplugged.state, input, nowMs);
        return { state: electrodes.state, effects: [...unplugged.effects, ...electrodes.effects] };
      },
      { therapyCable: event.connected },
    );
  }),

  /** AE05 to AE07, AE09, AE16, AE19, AE29: a patient snapshot arrived (the pads, the rhythm); it runs before the snapshot is stored. */
  aedPatientChanged: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.updated");
    if (context.therapy.aed === undefined) {
      return;
    }
    runTherapyCommand(
      enqueue,
      context,
      (state, input, nowMs) => {
        const electrodes = electrodesChanged(state, input, nowMs);
        const analysed = snapshotChanged(electrodes.state, input, nowMs);
        return { state: analysed.state, effects: [...electrodes.effects, ...analysed.effects] };
      },
      { patient: event.snapshot, padsOn: event.snapshot.attachments.pads },
    );
  }),

  /** AE13, AE18, AE25, D3-AED-090: the `Pause for CPR` soft key. */
  aedPauseForCpr: therapyAction((state, input, nowMs) => pauseForCpr(state, input, nowMs)),

  /** AE31, AE32, D3-AED-080: the `Resume Analyzing` soft key. */
  aedResumeAnalyzing: therapyAction((state, input, nowMs) => resumeAnalyzing(state, input, nowMs)),

  /** D3-AED-034: the instructor's forced decision is kept by the device in every power state. */
  storeDecisionOverride: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "server.forceDecision");
    runTherapyCommand(enqueue, context, (state) => ({
      state: { ...state, override: event.decision },
      effects: [],
    }));
  }),

  /** SY01, SY04, D3-SYN-001, D3-SYN-021: `Enter Sync` opens the confirmation or the source dialog; no effect while sync is on. */
  syncEnter: base.assign(({ context }) => {
    const { manual } = context.therapy;
    if (manual === undefined || manual.sync.on) {
      return {};
    }
    const dialog = context.profile.manual.remoteSync ? syncSourceDialog() : syncConfirmDialog();
    return { dialog, panel: undefined, edit: undefined };
  }),

  /** SY02, SY05, D3-SYN-002, D3-SYN-022: `Confirm` or `Local` closes the dialog and switches sync on. */
  syncConfirmed: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(closedAssign(context, context.mode));
    runTherapyCommand(enqueue, context, (state, _input, nowMs) => confirmSync(state, nowMs));
  }),

  /** SY06, D3-SYN-022: `Remote` closes the dialog with sync off and shows the Not Implemented notice. */
  syncRemote: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(closedAssign(context, context.mode));
    enqueue.raise({ type: "notice.show" });
  }),

  /** SY08, D3-SYN-007: `Exit Sync`. */
  syncExit: therapyAction((state, _input, nowMs) => exitSync(state, nowMs)),

  /** SY10, SY14, D3-SYN-008, D3-SYN-010: a QRS of the server rhythm on a valid `wave1` source is an R wave. */
  syncQrs: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.qrs");
    if (isRwave(context.monitoring.running, context.monitoring.ecg.valid1)) {
      const peakMs = rwavePeakMs(event.at, event.qrsMs);
      runTherapyCommand(enqueue, context, (state, input, nowMs) =>
        rwaveDetected(state, input, peakMs, nowMs),
      );
    }
  }),

  /** CP01, CP02, D3-CPR-001 to D3-CPR-003, D3-CPR-008: a start request, in AED mode only (MD-22, D3-MAN-009). */
  metronomeStart: base.enqueueActions(({ context, enqueue }) => {
    if (context.mode !== "aed") {
      return;
    }
    const { cpr, aed } = context.profile;
    const category = context.traineeSettings.category;
    const nowMs = context.clock.now();
    const step = startMetronome(
      context.metronome,
      {
        enabled: cpr.metronome,
        prompts: aed.voicePrompts,
        pattern: patternOf(category === "adult" ? cpr.modeAdu : cpr.modePed),
        patient: patientSizeOf(category),
      },
      nowMs,
    );
    storeMetronome(enqueue, context, step, nowMs);
  }),

  /** CP06, D3-CPR-009: a stop request. */
  metronomeStop: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMetronome(enqueue, context, stopMetronome(context.metronome, nowMs), nowMs);
  }),

  /** CP03 to CP05: the next beat is due. */
  metronomeWake: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMetronome(enqueue, context, advanceMetronome(context.metronome, nowMs), nowMs);
  }),
};

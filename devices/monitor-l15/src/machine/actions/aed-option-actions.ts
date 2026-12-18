import {
  PROMPTS_AFTER_CPR,
  PROMPTS_AFTER_NO_SHOCK,
  promptsAfterShock,
  pulsePromptsApplyAfter,
} from "../aed-options.js";
import { base } from "../base-setup.js";
import { aedChargeStart } from "../charge-start.js";
import { CHARGED_SOUNDS_ID } from "../constants.js";
import { withTherapy } from "../therapy-assign.js";

import type { MachineContext } from "../context.js";
import type { VoiceId } from "../effects.js";
import type { PulsePrompt } from "../therapy-context.js";

/** The voice that is said with each prompt of the pulse check (L15-AED-053). */
const PULSE_VOICES: ReadonlyMap<PulsePrompt, VoiceId> = new Map<PulsePrompt, VoiceId>([
  ["checkForPulse", "voice-check-pulse"],
  ["ifNoPulseStartCpr", "voice-if-no-pulse-start-cpr"],
  ["ifNoPulsePushAnalyze", "voice-if-no-pulse-push-analyze"],
]);

/**
 * What an analysis decision changes in the therapy context: the decision is counted, the pulse
 * check prompts that follow it are known, and a decision of no shock ends the stack of stacked
 * shocks (L15-AED-053, L15-AED-054).
 *
 * @param context - The context before the decision.
 * @param shock - The decision is a shock.
 * @returns The part of the machine context to assign.
 */
export function decisionBookkeeping(
  context: MachineContext,
  shock: boolean,
): Partial<MachineContext> {
  return withTherapy(context, {
    analysesDecided: context.therapy.analysesDecided + 1,
    pulsePromptsApply: pulsePromptsApplyAfter(context, shock),
    stackCount: shock ? context.therapy.stackCount : 0,
    noShockAfterCpr: false,
  });
}

/** Starts a charge that is neither shown nor heard (TH125, TH128, OQ-048): the event `Shock advised` is logged. */
const silentCharge = base.enqueueActions(({ context, enqueue }) => {
  enqueue.assign(withTherapy(context, { ...aedChargeStart(context), silentCharge: true }));
  enqueue.emit({ type: "logEvent", text: "Shock advised", atMs: context.clock.now() });
});

/** Actions of the special setup options of the AED protocol (06-aed, L15-AED-050 to L15-AED-055; 13-statechart, TH005, TH120 to TH131). */
export const aedOptionActions = {
  /** TH002, TH003: the initial CPR (CPR first) waits for the cable and the pads (TH123, OQ-049). */
  armInitialCpr: base.assign(({ context }) =>
    withTherapy(context, { initialCprPending: context.setup.aed.initialCpr === "cprFirst" }),
  ),

  /** TH005, TH123, TH125: the CPR interval is the initial CPR. */
  cprInitial: base.assign(({ context }) =>
    withTherapy(context, { cprReason: "initial", initialCprPending: false }),
  ),

  /** TH124: the initial CPR after a first analysis of no shock; `No shock advised` follows its end. */
  cprInitialAfterNoShock: base.assign(({ context }) =>
    withTherapy(context, { cprReason: "initial", noShockAfterCpr: true }),
  ),

  /** Exit of `aed.noShockAdvised`: the panel of the initial CPR's analysis is over. */
  clearNoShockAfterCpr: base.assign(({ context }) =>
    withTherapy(context, { noShockAfterCpr: false }),
  ),

  /** TH125: the charge of the first analysis runs silently during the initial CPR. */
  beginSilentCharge: silentCharge,

  /** TH128: pre-shock CPR: `Start CPR` and the metronome, the charge runs silently (L15-AED-052). */
  beginPreShockCpr: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(
      withTherapy(context, {
        ...aedChargeStart(context),
        silentCharge: true,
        cprReason: "preShock",
        panelSinceMs: context.clock.now(),
      }),
    );
    enqueue.emit({ type: "logEvent", text: "Shock advised", atMs: context.clock.now() });
    enqueue.emit({ type: "playVoice", id: "voice-start-cpr" });
    enqueue.raise({ type: "metronome.start" });
  }),

  /** TH126, TH127, TH129: the charge is done; `Shock advised.` is said and the charged prompt follows (L15-AED-051, L15-AED-052). */
  announceShockCharge: base.assign(({ context }) => withTherapy(context, { announceShock: true })),

  /** TH126, TH127: the voice "Stand clear!" and the charged tone, 1.0 s after the voice that announced the shock. */
  playChargedSounds: base.enqueueActions(({ context, enqueue }) => {
    enqueue.emit({ type: "playVoice", id: "voice-stand-clear-shock" });
    if (context.setup.manual.shockTone) {
      enqueue.emit({ type: "playTone", id: "tone-charged" });
    }
  }),

  /** Exit of `aed.charged`: the sounds that are still due are cancelled, and a silent charge is a normal one from here. */
  leaveCharged: base.enqueueActions(({ context, enqueue }) => {
    enqueue.cancel(CHARGED_SOUNDS_ID);
    enqueue.assign(withTherapy(context, { announceShock: false, silentCharge: false }));
  }),

  /** TH130: the prompts after a shock. */
  queuePromptsAfterShock: base.assign(({ context }) =>
    withTherapy(context, {
      pulsePrompts: promptsAfterShock(context),
      afterPulse: "cprStart",
    }),
  ),

  /** TH130: the prompts after no shock advised. */
  queuePromptsAfterNoShock: base.assign(({ context }) =>
    withTherapy(context, { pulsePrompts: PROMPTS_AFTER_NO_SHOCK, afterPulse: "cprStart" }),
  ),

  /** TH130: the prompt at the end of a CPR interval. */
  queuePromptsAfterCpr: base.assign(({ context }) =>
    withTherapy(context, { pulsePrompts: PROMPTS_AFTER_CPR, afterPulse: "pushAnalyze" }),
  ),

  /** Entry of `aed.pulseCheck` (SC-034): the voice that goes with the prompt (L15-AED-053). */
  showPulsePrompt: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { panelSinceMs: context.clock.now() }));
    const prompt = context.therapy.pulsePrompts.at(0);
    const id = prompt === undefined ? undefined : PULSE_VOICES.get(prompt);
    if (id !== undefined) {
      enqueue.emit({ type: "playVoice", id });
    }
  }),

  /** TH130: the next prompt of the pulse check. */
  nextPulsePrompt: base.assign(({ context }) =>
    withTherapy(context, { pulsePrompts: context.therapy.pulsePrompts.slice(1) }),
  ),

  /** TH131, TH130: the stack of stacked shocks is over. */
  endStack: base.assign(({ context }) => withTherapy(context, { stackCount: 0 })),
};

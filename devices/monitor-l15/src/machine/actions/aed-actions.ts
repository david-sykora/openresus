import { levelAfterDecision } from "../../therapy/index.js";
import { base } from "../base-setup.js";
import { aedChargeStart } from "../charge-start.js";
import {
  ANALYSIS_MS,
  AED_DISARM_MS,
  CHARGE_READY_MS,
  CHARGED_SOUNDS_ID,
  CONNECT_ELECTRODES_VOICE_REPEAT_MS,
  PUSH_ANALYZE_VOICE_REPEAT_MS,
} from "../constants.js";
import { sessionTimeOf } from "../session-time.js";
import { recordShock } from "../shock-record.js";
import { withTherapy } from "../therapy-assign.js";
import { decisionBookkeeping } from "./aed-option-actions.js";

import type { MachineContext } from "../context.js";
import type { SendActionEffect, VoiceId } from "../effects.js";

/** The ID of the delayed `timer.voiceRepeat`, so that it can be cancelled. */
const VOICE_REPEAT_ID = "voiceRepeat";

/** A voice prompt that repeats: the voice now and the next repetition after `delayMs`. */
const voiceThatRepeats = (id: VoiceId, delayMs: number): ReturnType<typeof base.enqueueActions> =>
  base.enqueueActions(({ enqueue }) => {
    enqueue.emit({ type: "playVoice", id });
    enqueue.raise({ type: "timer.voiceRepeat" }, { id: VOICE_REPEAT_ID, delay: delayMs });
  });

/** A line of the event log at the time of the action. */
const logged = (text: string): ReturnType<typeof base.emit> =>
  base.emit(({ context }) => ({ type: "logEvent", text, atMs: context.clock.now() }));

/** `analysisDecided` for the server (L15-AED-045): every decision is reported. */
function reportDecision(context: MachineContext, decision: "shock" | "noShock"): SendActionEffect {
  return {
    type: "sendAction",
    action: { type: "analysisDecided", decision, at: sessionTimeOf(context.clock) },
  };
}

/** `analysisStarted` for the server (L15-AED-077): a new shock advisory analysis began. */
function reportAnalysisStart(context: MachineContext): SendActionEffect {
  return {
    type: "sendAction",
    action: { type: "analysisStarted", at: sessionTimeOf(context.clock) },
  };
}

/** Actions of the prompts and the analysis of the AED mode (06-aed, A01 to A21). */
export const aedActions = {
  /** Entry of `aed.pushAnalyze` (A03, TH004): the voice, repeated every 20 s while the prompt stays (L15-AED-012). */
  promptPushAnalyze: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { panelSinceMs: context.clock.now() }));
    enqueue.emit({ type: "playVoice", id: "voice-push-analyze" });
    enqueue.raise(
      { type: "timer.voiceRepeat" },
      { id: VOICE_REPEAT_ID, delay: PUSH_ANALYZE_VOICE_REPEAT_MS },
    );
  }),

  /** TH024: the voice "Push analyze." repeats. */
  repeatPushAnalyzeVoice: voiceThatRepeats("voice-push-analyze", PUSH_ANALYZE_VOICE_REPEAT_MS),

  /** Entry of `aed.connectElectrodes` (A02): the voice and the event, repeated every 15 s (L15-AED-010, OQ-041). */
  promptConnectElectrodes: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { panelSinceMs: context.clock.now() }));
    enqueue.emit({ type: "playVoice", id: "voice-connect-electrodes" });
    enqueue.emit({ type: "logEvent", text: "Connect electrodes", atMs: context.clock.now() });
    enqueue.raise(
      { type: "timer.voiceRepeat" },
      { id: VOICE_REPEAT_ID, delay: CONNECT_ELECTRODES_VOICE_REPEAT_MS },
    );
  }),

  /** TH023: the voice "Connect electrodes." repeats. */
  repeatConnectElectrodesVoice: voiceThatRepeats(
    "voice-connect-electrodes",
    CONNECT_ELECTRODES_VOICE_REPEAT_MS,
  ),

  /** Exit of the states with a repeating voice prompt. */
  cancelVoiceRepeat: base.cancel(VOICE_REPEAT_ID),

  /** Entry of `aed.connectCable` (A01): no voice, no tone; the arrow flashes from now (L15-AED-011). */
  promptConnectCable: base.assign(({ context }) =>
    withTherapy(context, { panelSinceMs: context.clock.now() }),
  ),

  /**
   * TH014, TH030, TH050, TH121, TH131: the analysis starts with its whole time; the voice, the
   * event (L15-AED-013) and `analysisStarted` for the server (L15-AED-077). The resume after
   * motion (TH032) has its own action and sends nothing.
   */
  startAnalysis: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(
      withTherapy(context, {
        analysisRemainingMs: ANALYSIS_MS,
        analysisSegmentAtMs: context.clock.now(),
        panelSinceMs: context.clock.now(),
        motionIgnored: false,
      }),
    );
    enqueue.emit({ type: "playVoice", id: "voice-analyzing" });
    enqueue.emit({ type: "logEvent", text: "Analysis", atMs: context.clock.now() });
    enqueue.emit(reportAnalysisStart(context));
  }),

  /** TH031: the motion prompt pauses the analysis; what is left of its time is kept (L15-AED-014). */
  pauseAnalysis: base.assign(({ context }) =>
    withTherapy(context, {
      analysisRemainingMs: Math.max(
        0,
        context.therapy.analysisRemainingMs -
          (context.clock.now() - context.therapy.analysisSegmentAtMs),
      ),
    }),
  ),

  /** TH032: the analysis goes on with the time that was left. */
  resumeAnalysis: base.assign(({ context }) =>
    withTherapy(context, { analysisSegmentAtMs: context.clock.now() }),
  ),

  /** TH032: after the 10 s of the motion prompt motion is ignored until the decision (L15-AED-014). */
  ignoreMotion: base.assign(({ context }) => withTherapy(context, { motionIgnored: true })),

  /** Entry of `aed.motion` (A11): voice, then the warning tone, and the event (L15-AED-014, OQ-128). */
  promptMotion: base.enqueueActions(({ context, enqueue }) => {
    enqueue.emit({ type: "playVoice", id: "voice-motion" });
    enqueue.emit({ type: "playTone", id: "tone-alert" });
    enqueue.emit({ type: "logEvent", text: "Motion", atMs: context.clock.now() });
  }),

  /** TH027, TH033: the analysis ended without a decision (L15-AED-015). */
  logAnalysisStopped: logged("Analysis stopped"),

  /** TH034: a shock is advised; the level steps up after a delivered shock and the override is used (L15-AED-031, L15-AED-045). */
  applyShockDecision: base.enqueueActions(({ context, enqueue }) => {
    const levelCount = context.setup.aed.energyProtocolJ.length;
    enqueue.assign({
      aedLevel: levelAfterDecision(context.aedLevel, context.afterShock, true, levelCount),
      afterShock: false,
      decisionOverride: "auto",
      ...decisionBookkeeping(context, true),
    });
    enqueue.emit(reportDecision(context, "shock"));
  }),

  /** TH035: no shock is advised (L15-AED-031, L15-AED-045). */
  applyNoShockDecision: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({
      afterShock: false,
      decisionOverride: "auto",
      ...decisionBookkeeping(context, false),
    });
    enqueue.emit(reportDecision(context, "noShock"));
  }),

  /** Entry of `aed.shockAdvised` (A14): the charge to the protocol energy starts, with voice, tone and event (L15-AED-016). */
  beginAedCharge: base.enqueueActions(({ context, enqueue }) => {
    const now = context.clock.now();
    enqueue.assign(withTherapy(context, { ...aedChargeStart(context), panelSinceMs: now }));
    enqueue.emit({ type: "playVoice", id: "voice-shock-advised" });
    enqueue.emit({ type: "playTone", id: "tone-charging" });
    enqueue.emit({ type: "logEvent", text: "Shock advised", atMs: now });
  }),

  /** Entry of `aed.charged` (A17): the voice, then the charged tone; the triangle and the SHOCK LED flash from now (L15-AED-017). */
  completeAedCharge: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { chargedAtMs: context.clock.now() }));
    if (context.therapy.announceShock) {
      enqueue.emit({ type: "playVoice", id: "voice-shock-advised" });
      enqueue.raise(
        { type: "timer.chargedSounds" },
        { id: CHARGED_SOUNDS_ID, delay: CHARGE_READY_MS },
      );
      return;
    }
    enqueue.emit({ type: "playVoice", id: "voice-stand-clear-shock" });
    if (context.setup.manual.shockTone) {
      enqueue.emit({ type: "playTone", id: "tone-charged" });
    }
  }),

  /** Entry of `aed.disarming` (A19): the event, and `Disarming...` in the message area for 3 s (L15-AED-019). */
  beginAedDisarm: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(
      withTherapy(context, {
        chargeStartedAtMs: undefined,
        chargedAtMs: undefined,
        panelSinceMs: context.clock.now(),
        silentCharge: false,
        announceShock: false,
        stackCount: 0,
        cprReason: undefined,
      }),
    );
    enqueue.emit({ type: "logEvent", text: "Charge removed", atMs: context.clock.now() });
    enqueue.raise({ type: "msg.add", key: "disarming", durationMs: AED_DISARM_MS });
  }),

  /** Exit of `aed.disarming`: the message goes with the panel. */
  removeDisarmingMessage: base.raise({ type: "msg.remove", key: "disarming" }),

  /** TH042 (A22): the shock is delivered at once and reported; the counter grows (L15-AED-018, L15-AED-025). */
  deliverAedShock: base.enqueueActions(({ context, enqueue }) => {
    const record = recordShock(context, context.therapy.chargeTargetJ);
    const stackCount = context.setup.aed.stackedShocks ? context.therapy.stackCount + 1 : 0;
    enqueue.assign({ afterShock: true, therapy: { ...record.therapy, stackCount } });
    enqueue.raise({ type: "therapy.shockCount", count: record.shockNumber });
    enqueue.raise({ type: "shock.delivered" });
    enqueue.emit({ type: "sendAction", action: record.action });
    enqueue.emit({ type: "logEvent", text: record.logText, atMs: record.atMs });
  }),

  /** Entry of `aed.noShockAdvised` (A15): the voice and the event (L15-AED-021). */
  announceNoShock: base.enqueueActions(({ context, enqueue }) => {
    enqueue.emit({ type: "playVoice", id: "voice-no-shock-advised" });
    enqueue.emit({ type: "logEvent", text: "No shock advised", atMs: context.clock.now() });
  }),
};

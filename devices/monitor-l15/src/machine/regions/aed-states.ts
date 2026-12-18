import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";
import {
  afterEnergyDelivered,
  afterNoShock,
  analysisDecision,
  analysisInterrupts,
  analyzeInCpr,
  chargeCauses,
  cprCountdownTick,
  pushAnalyzeCascade,
  silentChargeLost,
} from "./aed-rows.js";
import { manualAccessRequests } from "./manual-access-rows.js";

/** The ID of `advisory.monitoring`, the target of LEAD in the AED protocol that was entered from it (TH063). */
const ADVISORY_MONITORING = "#monitorL15.on.therapy.advisory.monitoring";

/**
 * The states of the AED protocol (13-statechart, `therapy.aed`, TH002 to TH050, TH063, TH120 to
 * TH131; 06-aed, A01 to A28, A41). The dialogs of the Manual access (`manualConfirm`,
 * `manualPasscode`) are not states of it, see `manual-access-rows.ts`.
 */
export const aedStates = machineSetup.createStateConfig({
  initial: "pushAnalyze",
  entry: "enterAed",
  on: {
    /** TH027, A09: the cable is lost in any state that has no rule of its own: `Connect cable`, the interval's metronome stops. */
    "patient.cableOff": { target: ".connectCable", actions: "stopIntervalMetronome" },
    /** TH063, A41: LEAD returns to advisory monitoring when the protocol was entered from there. */
    "press.lead": [
      { guard: "dialogOpen" },
      { guard: "enteredFromAdvisory", target: ADVISORY_MONITORING, actions: "returnToAdvisory" },
    ],
    /** TH115, L15-AED-002: SYNC has no effect. */
    "press.sync": {},
    /** TH051 to TH054 */
    ...manualAccessRequests,
  },
  states: {
    /** `aed.connectCable` (SC-020): channel 1 shows the dashed baseline; no voice (A01). */
    connectCable: {
      entry: "promptConnectCable",
      on: {
        /** TH020, TH021 */
        "patient.cableOn": [
          /** TH123 */
          {
            guard: and(["padsOn", "initialCprPending"]),
            target: "cprStart",
            actions: "cprInitial",
          },
          { guard: "padsOn", target: "pushAnalyze" },
          { target: "connectElectrodes" },
        ],
        "patient.cableOff": {},
      },
    },
    /** `aed.connectElectrodes` (SC-021): voice on entry and every 15 s (A02, A07). */
    connectElectrodes: {
      entry: "promptConnectElectrodes",
      exit: "cancelVoiceRepeat",
      on: {
        /** TH022 */
        "patient.padsOn": [
          /** TH123 */
          { guard: "initialCprPending", target: "cprStart", actions: "cprInitial" },
          { target: "pushAnalyze" },
        ],
        /** TH023 */
        "timer.voiceRepeat": { actions: "repeatConnectElectrodesVoice" },
      },
    },
    /** `aed.pushAnalyze` (SC-022): voice on entry and every 20 s; the ANALYZE LED flashes (A03). */
    pushAnalyze: {
      entry: "promptPushAnalyze",
      exit: "cancelVoiceRepeat",
      on: {
        /** TH030 */
        "press.analyze": [
          { guard: "dialogOpen" },
          { target: "analyzing", actions: ["switchToPaddles", "startAnalysis"] },
        ],
        /** TH025 */
        "patient.padsOff": { target: "connectElectrodes" },
        /** TH024 */
        "timer.voiceRepeat": { actions: "repeatPushAnalyzeVoice" },
      },
    },
    /** `aed.analyzing` (SC-023): the decision comes 5.4 s after ANALYZE; motion pauses the time (A10, A14, A15). */
    analyzing: {
      /** TH031: motion detection on and the patient moves, also when the analysis starts with motion. */
      always: { guard: "motionBlocksAnalysis", target: "motion", actions: "pauseAnalysis" },
      after: {
        /** TH034, TH035, TH124, TH125, TH128 */
        analysis: analysisDecision,
      },
      on: analysisInterrupts,
    },
    /** `aed.motion` (SC-024): the analysis pauses until the motion stops, at most 10 s (A11, A12). */
    motion: {
      entry: "promptMotion",
      after: {
        /** TH032: after the 10 s motion is ignored until the decision. */
        motionMax: { target: "analyzing", actions: ["ignoreMotion", "resumeAnalysis"] },
      },
      on: {
        "patient.motionStop": { target: "analyzing", actions: "resumeAnalysis" },
        ...analysisInterrupts,
      },
    },
    /** `aed.shockAdvised` (SC-025): the charge runs to the protocol energy (A14, A16). */
    shockAdvised: {
      entry: "beginAedCharge",
      exit: "stopChargingTone",
      after: { aedCharge: { target: "chargeComplete" } },
      on: chargeCauses,
    },
    /** `aed.chargeComplete` (SC-026): `<E>J Available` for 1.0 s (A16, A17). */
    chargeComplete: {
      after: { aedChargeReady: { target: "charged" } },
      on: chargeCauses,
    },
    /** `aed.charged` (SC-027): voice, the charged tone, the flashing triangle and SHOCK LED; 60 s after charge complete the charge is removed (A17, A19, A22). */
    charged: {
      entry: "completeAedCharge",
      exit: ["stopChargedTone", "leaveCharged"],
      after: { aedAutoDisarm: { target: "disarming" } },
      on: {
        ...chargeCauses,
        /** TH126, TH127: the sounds of a charge that was silent follow the voice that announces the shock. */
        "timer.chargedSounds": { actions: "playChargedSounds" },
        /** TH042 */
        "press.shock": [
          { guard: "dialogOpen" },
          { target: "energyDelivered", actions: "deliverAedShock" },
        ],
      },
    },
    /** `aed.disarming` (SC-028): `Disarming...` for 3 s, then the prompt that follows from the pads and the cable (A19, A21). */
    disarming: {
      entry: "beginAedDisarm",
      exit: "removeDisarmingMessage",
      after: {
        aedDisarm: pushAnalyzeCascade,
      },
      /** TH028: pads or cable lost during the sequence only change the prompt that follows. */
      on: { "patient.padsOff": {}, "patient.cableOff": {} },
    },
    /** `aed.energyDelivered` (SC-029): 2.5 s after the shock, the first 0.3 s dimmed (A22, A23). */
    energyDelivered: {
      entry: "startGreyTiles",
      after: { energyDelivered: afterEnergyDelivered },
    },
    /** `aed.noShockAdvised` (SC-030): 2.3 s (A15, A24). */
    noShockAdvised: {
      entry: "announceNoShock",
      exit: "clearNoShockAfterCpr",
      after: { noShock: afterNoShock },
    },
    /** `aed.pulseCheck` (SC-034): one prompt of the pulse check for 3 s, each with its voice (L15-AED-053, OQ-309). */
    pulseCheck: {
      entry: "showPulsePrompt",
      after: {
        pulsePrompt: [
          /** TH130 */
          {
            guard: "morePulsePrompts",
            target: "pulseCheck",
            reenter: true,
            actions: "nextPulsePrompt",
          },
          { guard: "pulseThenCpr", target: "cprStart" },
          ...pushAnalyzeCascade,
        ],
      },
      on: {
        /** TH050: ANALYZE ends the prompts and starts the analysis. */
        "press.analyze": analyzeInCpr,
        /** TH130: the pads and the cable have no effect before the end of the prompts. */
        "patient.padsOff": {},
        "patient.cableOff": {},
      },
    },
    /** `aed.cprStart` (SC-031): `Start CPR` without the countdown for 0.4 s; the metronome starts (A23, A25). */
    cprStart: {
      entry: "beginCprInterval",
      after: { cprStart: { target: "cprCountdown" } },
      on: {
        ...silentChargeLost,
        /** TH046 */
        "press.cpr": [{ guard: "dialogOpen" }, { actions: "toggleMetronomeSilence" }],
        /** TH050, TH126 */
        "press.analyze": analyzeInCpr,
      },
    },
    /** `aed.cprCountdown` (SC-032): the countdown to the end of the interval (A25 to A28). */
    cprCountdown: {
      entry: "beginCprCountdown",
      exit: "endCprCountdown",
      on: {
        "timer.cprSecond": cprCountdownTick,
        ...silentChargeLost,
        /** TH046 */
        "press.cpr": [{ guard: "dialogOpen" }, { actions: "toggleMetronomeSilence" }],
        /** TH050, TH121, TH126 */
        "press.analyze": analyzeInCpr,
      },
    },
  },
});

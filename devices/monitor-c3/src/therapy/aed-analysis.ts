import { DEFAULT_DECISION_SETTINGS, decideShock } from "@openresus/device-sdk/shock-advisory";

import {
  enterDeliverShock,
  enterPreShock,
  preShockCompressions,
  scheduleCharge,
} from "./aed-charge.js";
import { dischargeAed } from "./aed-discharge.js";
import { changeAed } from "./aed-draft.js";
import { toNote } from "./aed-phases.js";
import { startCprIfStopped } from "./clocks.js";
import { emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { analysisResultText, ANALYSIS_STARTED_TEXT } from "./therapy-log.js";
import { FIRST_BLOCK_MS, NEXT_BLOCK_MS, VOICE_ANALYSIS_DELAY_MS } from "./therapy-times.js";

import type { AedStart } from "./aed-model.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/** The number of blocks after which the result is final even when the blocks differ (C3-AED-035). */
const LAST_BLOCK = 3;

/**
 * The result of one block: the rhythm current at the block end, classified by the shared
 * shockable decision, or the forced decision of the instructor (C3-AED-037, C3-AED-085). The
 * criteria of the device itself are not used (OQ-650). Without a patient snapshot the rhythm is
 * not shockable.
 */
function blockResult(input: TherapyInput): boolean {
  const { patient, decisionOverride } = input;
  return (
    patient !== undefined &&
    decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, decisionOverride).shock
  );
}

/**
 * The analysis starts (AE11, AE12, AE34, C3-AED-033, C3-AED-034, C3-AED-081): `t0` is now, the
 * energy selection ends, the CPR timer starts if it is stopped and the first block ends after
 * 4.6 s. With the Analyse key the voice follows after 0.9 s and the metronome pauses; after the
 * warning of Autostart both have happened already.
 *
 * @param draft - The draft in AED mode, with no charge held.
 * @param input - What the step looks at.
 * @param by - How the analysis started.
 * @returns The draft in `aed.analysing`.
 */
export function startAnalysis(draft: Draft, input: TherapyInput, by: AedStart): Draft {
  const key: readonly TherapyEffect[] =
    by === "key"
      ? [
          { kind: "voice", id: "voice-do-not-touch-analysing", delayMs: VOICE_ANALYSIS_DELAY_MS },
          { kind: "raise", event: "metronome.pause" },
        ]
      : [];
  const started = changeAed(draft, {
    phase: "analysing",
    startedBy: by,
    t0Ms: input.nowMs,
    blocks: [],
    energySelecting: false,
  });
  return startCprIfStopped(
    emit(
      started,
      stopTherapyTimer("note"),
      stopTherapyTimer("autoWarning"),
      startTherapyTimer("block", FIRST_BLOCK_MS),
      ...key,
      { kind: "analysisStarted" },
      { kind: "log", text: ANALYSIS_STARTED_TEXT },
    ),
  );
}

/**
 * The result is final: two equal blocks decide, and after block 3 the last block decides
 * (C3-AED-035).
 *
 * @param blocks - The results so far.
 * @returns The decision, or `undefined` when another block follows.
 */
function decisionOf(blocks: readonly boolean[]): boolean | undefined {
  if (blocks.length >= LAST_BLOCK) {
    return blocks.at(LAST_BLOCK - 1);
  }
  return blocks.length === 2 && blocks[0] === blocks[1] ? blocks[1] : undefined;
}

/**
 * A non-shockable result (AE18, C3-AED-038, C3-AED-055): a running or complete charge is
 * discharged and `Shock not recommended` shows.
 */
function noShockResult(draft: Draft, input: TherapyInput): Draft {
  return toNote(dischargeAed(draft, input), input, "noShock");
}

/**
 * A shockable result (AE15, AE16, AE17, C3-AED-045 to C3-AED-047, C3-AED-077): the preShock CPR
 * when it is configured, otherwise `Deliver shock` when the charge is complete and the charge
 * state while it runs.
 */
function shockableResult(draft: Draft, input: TherapyInput): Draft {
  const scheduled = changeAed(scheduleCharge(draft), { t0Ms: undefined, blocks: [] });
  const compressions = preShockCompressions(input);
  if (compressions !== undefined) {
    return enterPreShock(scheduled, input, compressions);
  }
  return scheduled.state.aed?.charge === "charged"
    ? enterDeliverShock(scheduled)
    : changeAed(scheduled, { phase: "charging" });
}

/**
 * The analysis decided (AE15 to AE18, C3-AED-042, C3-AED-082): the action and the event log
 * entry come at the decision time.
 */
function decide(draft: Draft, input: TherapyInput, shock: boolean): Draft {
  const reported = emit(
    draft,
    { kind: "analysisDecided", decision: shock ? "shock" : "noShock" },
    { kind: "log", text: analysisResultText(shock) },
  );
  return shock ? shockableResult(reported, input) : noShockResult(reported, input);
}

/**
 * A block of the analysis ends (AE13, AE14, C3-AED-035, C3-AED-043): the result of the block is
 * kept; the first shockable block schedules the charge; the decision follows at the end of block 2
 * when blocks 1 and 2 agree, otherwise at the end of block 3.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft; unchanged outside the analysis.
 */
export function onBlock(draft: Draft, input: TherapyInput): Draft {
  const { aed } = draft.state;
  if (aed?.phase !== "analysing") {
    return draft;
  }
  const result = blockResult(input);
  const blocks = [...aed.blocks, result];
  const counted = changeAed(draft, { blocks });
  const charged = result ? scheduleCharge(counted) : counted;
  const decision = decisionOf(blocks);
  return decision === undefined
    ? emit(charged, startTherapyTimer("block", NEXT_BLOCK_MS))
    : decide(charged, input, decision);
}

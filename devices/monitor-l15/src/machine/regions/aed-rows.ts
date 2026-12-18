import { and, not } from "xstate";

import { analyzeFromCpr } from "./analyze-entry.js";

/**
 * The shared transition rows of the AED states (13-statechart, TH025 to TH050, TH120 to TH131):
 * what interrupts an analysis or a charge, the rows of the end of an analysis and of the CPR
 * intervals with the special setup options, and the prompt that follows a disarm. The targets are
 * the siblings of the AED states that use them.
 */

/** What ends an analysis or a motion prompt before the decision (L15-AED-015, TH027, TH033): the pads come off, or the cable is lost. */
export const analysisInterrupts = {
  "patient.padsOff": { target: "connectElectrodes", actions: "logAnalysisStopped" },
  "patient.cableOff": { target: "connectCable", actions: "logAnalysisStopped" },
} as const;

/**
 * What disarms a charge that is running or done (TH026, TH038, TH040): the speed dial while no menu
 * and no dialog is open over it, pads off, or the cable lost.
 */
export const chargeCauses = {
  "dial.press": { guard: and(["menuClosed", not("dialogOpen")]), target: "disarming" },
  "patient.padsOff": { target: "disarming" },
  "patient.cableOff": { target: "disarming" },
} as const;

/**
 * TH125, TH124, TH128, TH034, TH035: the decision at the end of the analysis. The first analysis
 * with initial CPR analyse first and the pre-shock CPR change what follows the decision.
 */
export const analysisDecision = [
  {
    guard: and(["decisionIsShock", "initialCprAfterAnalysis"]),
    target: "cprStart",
    actions: ["applyShockDecision", "beginSilentCharge", "cprInitial"],
  },
  {
    guard: and(["decisionIsShock", "preShockCprApplies"]),
    target: "cprCountdown",
    actions: ["applyShockDecision", "beginPreShockCpr"],
  },
  { guard: "decisionIsShock", target: "shockAdvised", actions: "applyShockDecision" },
  {
    guard: "initialCprAfterAnalysis",
    target: "cprStart",
    actions: ["applyNoShockDecision", "cprInitialAfterNoShock"],
  },
  { target: "noShockAdvised", actions: "applyNoShockDecision" },
] as const;

/**
 * ANALYZE in a CPR interval or in the pulse check (TH050, TH121, TH126): no effect while a dialog
 * is open or in the pre-shock CPR (A26); with a silent charge it ends the CPR and gives the
 * charged prompt; otherwise the interval ends and the analysis starts.
 */
export const analyzeInCpr = [
  { guard: "dialogOpen" },
  { guard: "preShockCpr" },
  {
    guard: "silentCharge",
    target: "charged",
    actions: ["stopIntervalMetronome", "announceShockCharge"],
  },
  ...analyzeFromCpr,
] as const;

/** The prompt that follows when the pulse check or a stack of shocks is over (TH022, TH023, TH021). */
export const pushAnalyzeCascade = [
  { guard: "cableFault", target: "connectCable" },
  { guard: "cableOkPadsOff", target: "connectElectrodes" },
  { target: "pushAnalyze" },
] as const;

/**
 * TH043, TH130, TH131: after `Energy delivered` the next analysis of a stack of stacked shocks
 * follows (by itself with auto analyze), or the pulse check, or the CPR interval.
 */
export const afterEnergyDelivered = [
  {
    guard: and(["autoAnalyzeNext", "cableOkPadsOn"]),
    target: "analyzing",
    actions: ["switchToPaddles", "startAnalysis"],
  },
  { guard: and(["stackContinues", "cableFault"]), target: "connectCable" },
  { guard: and(["stackContinues", "cableOkPadsOff"]), target: "connectElectrodes" },
  { guard: "stackContinues", target: "pushAnalyze" },
  {
    guard: "pulsePromptsApply",
    target: "pulseCheck",
    actions: ["endStack", "cprAfterShock", "queuePromptsAfterShock"],
  },
  { target: "cprStart", actions: ["endStack", "cprAfterShock"] },
] as const;

/**
 * TH044, TH130: after `No shock advised` the pulse check or the CPR interval follows; after the
 * analysis of the initial CPR (TH124) the CPR is over, so the pulse check prompt or `Push ANALYZE`
 * follows.
 */
export const afterNoShock = [
  {
    guard: and(["noShockAfterCpr", "pulsePromptsApply"]),
    target: "pulseCheck",
    actions: "queuePromptsAfterCpr",
  },
  { guard: and(["noShockAfterCpr", "cableFault"]), target: "connectCable" },
  { guard: and(["noShockAfterCpr", "cableOkPadsOff"]), target: "connectElectrodes" },
  { guard: "noShockAfterCpr", target: "pushAnalyze" },
  {
    guard: "pulsePromptsApply",
    target: "pulseCheck",
    actions: ["cprAfterNoShock", "queuePromptsAfterNoShock"],
  },
  { target: "cprStart", actions: "cprAfterNoShock" },
] as const;

/**
 * The end of the countdown of a CPR interval and the seconds before it (TH047 to TH049, TH122,
 * TH124, TH127, TH129, TH130): the silent charge is complete, or `No shock advised` shows, or the
 * pulse check prompt shows, or the pads decide the prompt.
 */
export const cprCountdownTick = [
  {
    guard: and(["cprIntervalOver", "silentCharge"]),
    target: "charged",
    actions: ["stopIntervalMetronome", "announceShockCharge"],
  },
  {
    guard: and(["cprIntervalOver", "noShockAfterCpr"]),
    target: "noShockAdvised",
    actions: "stopIntervalMetronome",
  },
  {
    guard: and(["cprIntervalOver", "pulsePromptsApply"]),
    target: "pulseCheck",
    actions: ["stopIntervalMetronome", "queuePromptsAfterCpr"],
  },
  {
    guard: and(["cprIntervalOver", "padsOn"]),
    target: "pushAnalyze",
    actions: "stopIntervalMetronome",
  },
  {
    guard: "cprIntervalOver",
    target: "connectElectrodes",
    actions: "stopIntervalMetronome",
  },
  { actions: "tickCprCountdown" },
] as const;

/** A silent charge is lost with the pads or the cable (TH038 to TH040 in the CPR interval); the metronome stops. */
export const silentChargeLost = {
  "patient.padsOff": {
    guard: "silentCharge",
    target: "disarming",
    actions: "stopIntervalMetronome",
  },
  "patient.cableOff": {
    guard: "silentCharge",
    target: "disarming",
    actions: "stopIntervalMetronome",
  },
} as const;

import type { ReportId } from "@openresus/protocol";

import { clockTextOf, dateTextOf } from "./clock-text.js";
import { savedRowsOf } from "./saved-reports.js";
import {
  DEFAULT_AGE_YEARS,
  DEFAULT_SEX,
  L12_ANALYSIS_MS,
  L12_COLLECT_MS,
} from "./twelve-lead-constants.js";
import { viewKeyFocusId } from "./twelve-lead-ids.js";
import { keysOf } from "./twelve-lead-keys.js";
import { isLeadSetComplete } from "./twelve-lead-messages.js";

import type { StepEnv, ViewEffect, ViewStep } from "./twelve-lead-events.js";
import type { OpenedFrom, TwelveLeadModel, TwelveLeadViewState } from "./twelve-lead-state.js";

/** A step that changes nothing. */
export function unchanged(model: TwelveLeadModel): ViewStep {
  return { model, effects: [], focus: undefined };
}

/** A step that replaces the open view. */
export function withView(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  effects: readonly ViewEffect[] = [],
  focus?: string,
): ViewStep {
  return { model: { ...model, view }, effects, focus };
}

/**
 * The focus the first enabled key of the view takes when the view or a state opens (B8-SCR-081).
 *
 * @param model - The workflow.
 * @param view - The open view.
 * @param env - The cable and the setting.
 * @returns The focus id; `undefined` when no key is enabled.
 */
export function firstKeyFocus(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  env: StepEnv,
): string | undefined {
  const first = keysOf(model, view, env).find((key) => key.enabled);
  return first === undefined ? undefined : viewKeyFocusId(first.id);
}

/**
 * B8-L12-003, B8-L12-004, B8-L12-013: the view opens in the real-time state; the 10 s count starts
 * now when the lead set is complete already. The focus goes to the first enabled key.
 *
 * @param model - The workflow, without a view.
 * @param from - The menu the view comes from.
 * @param env - The clock, the cable and the setting.
 * @returns The step; unchanged when a view is open already.
 */
export function openStep(model: TwelveLeadModel, from: OpenedFrom, env: StepEnv): ViewStep {
  if (model.view !== undefined) {
    return unchanged(model);
  }
  const complete = isLeadSetComplete(env.leads);
  const view: TwelveLeadViewState = {
    phase: "realTime",
    openedFrom: from,
    originMs: env.nowMs,
    completeSinceMs: complete ? env.nowMs : undefined,
    collected: false,
    shownRecordId: undefined,
    stabilizeBaseline: true,
    resume: "realTime",
    analysis: undefined,
    settings: undefined,
    selectedRow: 0,
  };
  const effects: readonly ViewEffect[] = complete
    ? [{ kind: "startTimer", timer: "ready", delayMs: L12_COLLECT_MS }]
    : [];
  return withView(model, view, effects, firstKeyFocus(model, view, env));
}

/**
 * B8-L12-013: a new patient snapshot starts the 10 s count when the lead set has become complete and
 * ends it when it is not any more; a snapshot that changes nothing does not restart it.
 *
 * @param model - The workflow.
 * @param env - The clock, the cable and the setting.
 * @returns The step.
 */
export function observeLeads(model: TwelveLeadModel, env: StepEnv): ViewStep {
  const { view } = model;
  const complete = isLeadSetComplete(env.leads);
  if (view === undefined || complete === (view.completeSinceMs !== undefined)) {
    return unchanged(model);
  }
  const next: TwelveLeadViewState = {
    ...view,
    completeSinceMs: complete ? env.nowMs : undefined,
    collected: false,
  };
  return withView(
    model,
    next,
    complete
      ? [{ kind: "startTimer", timer: "ready", delayMs: L12_COLLECT_MS }]
      : [{ kind: "cancelTimer", timer: "ready" }],
  );
}

/** B8-L12-013: the 10 s are over; the timer of a count that was reset in the meantime changes nothing. */
export function readyStep(model: TwelveLeadModel): ViewStep {
  const { view } = model;
  return view?.completeSinceMs === undefined || view.collected
    ? unchanged(model)
    : withView(model, { ...view, collected: true });
}

/**
 * B8-L12-015: `12 Lead Now` takes the 10 s that end at the press and starts the analysis of 0.8 s.
 *
 * @param model - The workflow.
 * @param view - The open view, in the real-time state.
 * @param env - The clock.
 * @returns The step.
 */
export function startAnalysis(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  env: StepEnv,
): ViewStep {
  const next: TwelveLeadViewState = {
    ...view,
    phase: "analysing",
    analysis: { pressMs: env.nowMs, windowStartMs: env.nowMs - L12_COLLECT_MS },
  };
  return withView(model, next, [
    { kind: "startTimer", timer: "analysis", delayMs: L12_ANALYSIS_MS },
  ]);
}

/** The record id of an analysis and what is recorded with it (B8-L12-016, B8-L12-025). */
function recordFor(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  env: StepEnv,
  reportId: ReportId,
): ViewEffect {
  const { sex, ageYears } = model.patient;
  return {
    kind: "record",
    effect: {
      type: "recordTwelveLead",
      reportId,
      at: Math.round(env.nowMs),
      windowStartMs: view.analysis?.windowStartMs ?? env.nowMs - L12_COLLECT_MS,
      ageYears: ageYears ?? DEFAULT_AGE_YEARS,
      ageDefaulted: ageYears === undefined,
      sex: sex ?? DEFAULT_SEX,
      sexDefaulted: sex === undefined,
      clockText: clockTextOf(env.localMs),
    },
  };
}

/**
 * B8-L12-016: at the end of the analysis the device makes the record, reports it (once) and shows
 * the report state, and asks the host to open the shared view with the record. A lead that came
 * off during the analysis does not stop it (B8-L12-019).
 *
 * @param model - The workflow.
 * @param env - The clock and the source of the record ids.
 * @returns The step; unchanged when no analysis runs.
 */
export function analysisEndStep(model: TwelveLeadModel, env: StepEnv): ViewStep {
  const { view } = model;
  if (view?.phase !== "analysing") {
    return unchanged(model);
  }
  const reportId = env.newReportId();
  const next: TwelveLeadViewState = {
    ...view,
    phase: "report",
    analysis: undefined,
    shownRecordId: reportId,
  };
  const record = {
    reportId,
    clockText: clockTextOf(env.localMs),
    dateText: dateTextOf(env.localMs),
  };
  const records = [...model.records, record];
  const kept: TwelveLeadModel = { ...model, view: next, records };
  return {
    model: kept,
    effects: [recordFor(model, view, env, reportId), { kind: "openShared", reportId }],
    focus: firstKeyFocus(kept, next, env),
  };
}

/** The record `Print` opens: the shown one in the report state, the newest in the real-time state (B8-L12-020). */
export function printTarget(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
): ReportId | undefined {
  return view.phase === "report" ? view.shownRecordId : model.records.at(-1)?.reportId;
}

/** The record `View` opens: the selected row of `Saved Reports` (B8-L12-023). */
export function viewTarget(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
): ReportId | undefined {
  return savedRowsOf(model.records).at(view.selectedRow)?.reportId;
}

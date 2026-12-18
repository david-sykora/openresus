import type { ReportId } from "@openresus/protocol";

import { savedRowsOf } from "./saved-reports.js";
import { keysOf, readinessOf } from "./twelve-lead-keys.js";

import type { MessageKey } from "../messages/message-catalogue.js";
import type { ViewFacts, ViewKey } from "./twelve-lead-keys.js";
import type {
  AnalysisWindow,
  OpenedFrom,
  RecordSummary,
  SettingsDraft,
  TwelveLeadModel,
  TwelveLeadPatient,
  ViewPhase,
} from "./twelve-lead-state.js";

/** The open 12-lead view as the screen draws it and the input pipeline reads it (10, "States"). */
export interface TwelveLeadScreenView {
  readonly phase: ViewPhase;
  readonly openedFrom: OpenedFrom;
  /** The keys of the state with their state, top to bottom. */
  readonly keys: readonly ViewKey[];
  /** The message of the field; `undefined` for none, and in the states that have no field (B8-L12-012, OQ-1495). */
  readonly message: MessageKey | undefined;
  /** The values being entered in the settings panel. */
  readonly settings: SettingsDraft | undefined;
  /** The confirmed sex and age. */
  readonly patient: TwelveLeadPatient;
  /** `twelveLead.patientDataRequired` is on: an unset field of the settings panel is red (B8-L12-024). */
  readonly patientDataRequired: boolean;
  /** The rows of `Saved Reports`, newest first (B8-L12-023). */
  readonly rows: readonly RecordSummary[];
  readonly selectedRow: number;
  /** The record the report state shows. */
  readonly shownRecordId: ReportId | undefined;
  /** The window of the running analysis. */
  readonly analysis: AnalysisWindow | undefined;
  /** The clock time at which the live traces start at the left edge. */
  readonly originMs: number;
}

/**
 * The open view as the screen and the focus targets read it.
 *
 * @param model - The workflow.
 * @param facts - The cable of the patient and the setting.
 * @returns The view; `undefined` while no view is open.
 */
export function screenViewOfTwelveLead(
  model: TwelveLeadModel,
  facts: ViewFacts,
): TwelveLeadScreenView | undefined {
  const { view } = model;
  if (view === undefined) {
    return undefined;
  }
  const live = view.phase === "realTime" || view.phase === "analysing";
  return {
    phase: view.phase,
    openedFrom: view.openedFrom,
    keys: keysOf(model, view, facts),
    message: live ? readinessOf(model, view, facts).message : undefined,
    settings: view.settings,
    patient: model.patient,
    patientDataRequired: facts.patientDataRequired,
    rows: savedRowsOf(model.records),
    selectedRow: view.selectedRow,
    shownRecordId: view.shownRecordId,
    analysis: view.analysis,
    originMs: view.originMs,
  };
}

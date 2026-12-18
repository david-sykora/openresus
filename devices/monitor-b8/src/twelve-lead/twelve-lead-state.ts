import type { TwelveLeadSex } from "@openresus/device-sdk/twelve-lead";
import type { ReportId } from "@openresus/protocol";

/** The menu the view was opened from; `Previous Menu` returns to it (B8-L12-026, OQ-1314). */
export type OpenedFrom = "procedures" | "ecgMenu";

/** The states of the view while it is open (10, "States"). */
export type ViewPhase = "realTime" | "analysing" | "report" | "settings" | "savedReports";

/** The state that `Settings` and `Saved Reports` return to (B8-L12-023, B8-L12-024). */
export type ResumePhase = "realTime" | "report";

/** The way the `12 Lead Settings` panel takes input: PANEL, an open list or the edit state of the spinner (B8-SCR-083). */
export type SettingsMode = "panel" | "list" | "edit";

/** The two fields of the `12 Lead Settings` panel. */
export type SettingsField = "gender" | "age";

/** The values being entered in `12 Lead Settings`; `Confirm` takes them, `Cancel` drops them (B8-L12-024). */
export interface SettingsDraft {
  /** `undefined` shows `---`. */
  readonly sex: TwelveLeadSex | undefined;
  /** `undefined` shows `---`. */
  readonly ageYears: number | undefined;
  readonly mode: SettingsMode;
  /** The field whose list is open or whose value is edited; `undefined` in PANEL. */
  readonly field: SettingsField | undefined;
  /** The highlighted row of the open `Gender` list. */
  readonly highlight: number;
}

/** The 10 s window an analysis takes (B8-L12-015). */
export interface AnalysisWindow {
  /** The session time of the press of `12 Lead Now`. */
  readonly pressMs: number;
  /** The start of the window: the press minus 10 000 ms. */
  readonly windowStartMs: number;
}

/** The confirmed sex and age; they live until the next switch-on with the button (B8-L12-025, B8-PWR-006). */
export interface TwelveLeadPatient {
  /** `undefined` while no sex was confirmed. */
  readonly sex: TwelveLeadSex | undefined;
  /** `undefined` while no age was confirmed. */
  readonly ageYears: number | undefined;
}

/** What the device remembers of a record for `Saved Reports` (B8-L12-023); the record itself lives on the device page (TL-02). */
export interface RecordSummary {
  readonly reportId: ReportId;
  /** The acquisition time as the device clock shows it, `HH:MM:SS`. */
  readonly clockText: string;
  /** The local date of the acquisition, `YYYY-MM-DD`. */
  readonly dateText: string;
}

/** The open 12-lead view (10, "States", "Context"). */
export interface TwelveLeadViewState {
  readonly phase: ViewPhase;
  readonly openedFrom: OpenedFrom;
  /** The clock time at which the live traces start at the left edge: the opening or the last return to the real-time view (B8-L12-010). */
  readonly originMs: number;
  /** The time from which the lead set has been complete; `undefined` while it is not (B8-L12-013). */
  readonly completeSinceMs: number | undefined;
  /** The 10 s since {@link completeSinceMs} have passed (B8-L12-013). */
  readonly collected: boolean;
  /** The record the report state shows. */
  readonly shownRecordId: ReportId | undefined;
  /** The check box `Stabilize Baseline`: checked at every opening, toggles without effect (B8-L12-022, OQ-1309). */
  readonly stabilizeBaseline: boolean;
  readonly resume: ResumePhase;
  /** The window of the running analysis. */
  readonly analysis: AnalysisWindow | undefined;
  /** The values entered in the settings panel; `undefined` outside it. */
  readonly settings: SettingsDraft | undefined;
  /** The row of `Saved Reports` that `View` opens (B8-L12-023, OQ-1491). */
  readonly selectedRow: number;
}

/**
 * What the machine keeps of the 12-lead workflow: the view while it is open, the confirmed sex and
 * age and the records the device made. Only the view starts fresh at every switch-on; the confirmed
 * values start fresh at a switch-on that takes the profile and the records never (B8-PWR-006,
 * B8-PWR-045, B8-L12-031).
 */
export interface TwelveLeadModel {
  readonly view: TwelveLeadViewState | undefined;
  readonly patient: TwelveLeadPatient;
  /** Every record the device made, oldest first. */
  readonly records: readonly RecordSummary[];
}

/** The model of a new device: no view, nothing confirmed, no record. */
export const INITIAL_TWELVE_LEAD: TwelveLeadModel = {
  view: undefined,
  patient: { sex: undefined, ageYears: undefined },
  records: [],
};

/**
 * The model without its view: switch-off, mains loss and the start of every power-up close the
 * view and keep the rest (B8-PWR-006, B8-PWR-025).
 *
 * @param model - The model.
 * @returns The model with the view closed.
 */
export function withoutView(model: TwelveLeadModel): TwelveLeadModel {
  return { ...model, view: undefined };
}

/**
 * The model for a switch-on that takes the profile: the confirmed sex and age are gone, the records
 * stay (B8-PWR-005, B8-PWR-006, B8-L12-025).
 *
 * @param model - The model.
 * @returns The model with nothing confirmed.
 */
export function withoutPatient(model: TwelveLeadModel): TwelveLeadModel {
  return { ...model, patient: INITIAL_TWELVE_LEAD.patient };
}

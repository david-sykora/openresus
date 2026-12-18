import { savedRowsOf } from "./saved-reports.js";
import { unchanged, withView } from "./twelve-lead-flow.js";
import { savedRowFocusId, settingsFieldFocusId, viewKeyFocusId } from "./twelve-lead-ids.js";
import {
  chooseRow,
  closeList,
  detentOf,
  draftOf,
  enterAgeEdit,
  leaveAgeEdit,
  openGenderList,
  patientOf,
  pressOf,
  stepAge,
} from "./twelve-lead-settings.js";

import type { SettingsViewEvent, StepEnv, ViewStep } from "./twelve-lead-events.js";
import type { TwelveLeadKeyId } from "./twelve-lead-keys.js";
import type { SettingsDraft, TwelveLeadModel, TwelveLeadViewState } from "./twelve-lead-state.js";

/** B8-L12-024: `Settings` opens `12 Lead Settings` in place of the view with the confirmed values. */
export function openSettings(model: TwelveLeadModel, view: TwelveLeadViewState): ViewStep {
  const resume = view.phase === "report" ? "report" : "realTime";
  return withView(
    model,
    { ...view, phase: "settings", resume, settings: draftOf(model.patient) },
    [],
    settingsFieldFocusId("gender"),
  );
}

/** B8-L12-023: `Saved Reports` opens the list in place of the view; the newest row is selected. */
export function openSavedReports(model: TwelveLeadModel, view: TwelveLeadViewState): ViewStep {
  const resume = view.phase === "report" ? "report" : "realTime";
  const next: TwelveLeadViewState = { ...view, phase: "savedReports", resume, selectedRow: 0 };
  const first =
    savedRowsOf(model.records).length > 0 ? savedRowFocusId(0) : viewKeyFocusId("previousMenu");
  return withView(model, next, [], first);
}

/** The key a panel returns with: the one that opened it (B8-SCR-077). */
function returnKeyOf(view: TwelveLeadViewState): TwelveLeadKeyId {
  return view.phase === "settings" ? "settings" : "savedReports";
}

/**
 * B8-L12-023, B8-L12-024: `Previous Menu` of `Saved Reports`, `Confirm` and `Cancel` return to the
 * view in the state it had; `Confirm` takes the values of the draft, `Cancel` leaves them.
 *
 * @param model - The workflow.
 * @param view - The open view, in `settings` or `savedReports`.
 * @param confirm - Whether the values of the draft are taken.
 * @param env - The clock, the cable and the setting.
 * @returns The step.
 */
export function leavePanel(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  confirm: boolean,
  env: StepEnv,
): ViewStep {
  const patient = confirm && view.settings !== undefined ? patientOf(view.settings) : model.patient;
  const next: TwelveLeadViewState = {
    ...view,
    phase: view.resume,
    settings: undefined,
    originMs: env.nowMs,
  };
  const kept: TwelveLeadModel = { ...model, patient };
  return {
    model: { ...kept, view: next },
    effects: [],
    focus: viewKeyFocusId(returnKeyOf(view)),
  };
}

/** The draft after an event of the settings panel (B8-SCR-083 to B8-SCR-087). */
function draftAfter(draft: SettingsDraft, event: SettingsViewEvent): SettingsDraft {
  switch (event.kind) {
    case "field":
      return event.field === "gender" ? openGenderList(draft) : enterAgeEdit(draft);
    case "step":
      return stepAge(draft, event.delta);
    case "listRow":
      return chooseRow(draft, event.row);
    case "listDismiss":
      return closeList(draft);
    case "detent":
      return detentOf(draft, event.delta);
    case "press":
      return pressOf(draft);
    case "leaveEdit":
      return leaveAgeEdit(draft);
  }
}

/** B8-L12-023: a touch or a knob press on a row of `Saved Reports` selects it; a row that does not exist changes nothing. */
export function selectRow(model: TwelveLeadModel, row: number): ViewStep {
  const { view } = model;
  return view?.phase === "savedReports" && row < savedRowsOf(model.records).length
    ? withView(model, { ...view, selectedRow: row })
    : unchanged(model);
}

/**
 * An event of the settings panel: the list `Gender`, the spinner `Age` and the knob in them; it
 * changes the draft only while the panel is open (B8-SCR-083 to B8-SCR-087).
 *
 * @param model - The workflow.
 * @param event - The event.
 * @returns The step.
 */
export function settingsStep(model: TwelveLeadModel, event: SettingsViewEvent): ViewStep {
  const { view } = model;
  const draft = view?.phase === "settings" ? view.settings : undefined;
  if (view === undefined || draft === undefined) {
    return unchanged(model);
  }
  const focus = event.kind === "field" ? settingsFieldFocusId(event.field) : undefined;
  return withView(model, { ...view, settings: draftAfter(draft, event) }, [], focus);
}

import type { ReportId } from "@openresus/protocol";

import {
  analysisEndStep,
  observeLeads,
  openStep,
  printTarget,
  readyStep,
  startAnalysis,
  unchanged,
  viewTarget,
  withView,
  firstKeyFocus,
} from "./twelve-lead-flow.js";
import { keysOf } from "./twelve-lead-keys.js";
import {
  leavePanel,
  openSavedReports,
  openSettings,
  selectRow,
  settingsStep,
} from "./twelve-lead-panels.js";

import type { SettingsViewEvent, StepEnv, ViewEvent, ViewStep } from "./twelve-lead-events.js";
import type { TwelveLeadKeyId } from "./twelve-lead-keys.js";
import type { TwelveLeadModel, TwelveLeadViewState } from "./twelve-lead-state.js";

/** The step of a key that opens the shared view with a record, or does nothing without one (B8-L12-020, B8-L12-023). */
function openShared(model: TwelveLeadModel, reportId: ReportId | undefined): ViewStep {
  return reportId === undefined
    ? unchanged(model)
    : { model, effects: [{ kind: "openShared", reportId }], focus: undefined };
}

/** B8-L12-026: `Previous Menu` of the view closes it and opens the menu it came from. */
function closeToMenu(model: TwelveLeadModel, view: TwelveLeadViewState): ViewStep {
  return {
    model: { ...model, view: undefined },
    effects: [{ kind: "menu", menu: view.openedFrom }],
    focus: undefined,
  };
}

/** B8-L12-018: `Real-time View` returns to the live traces; the record stays. */
function backToRealTime(model: TwelveLeadModel, view: TwelveLeadViewState, env: StepEnv): ViewStep {
  const next: TwelveLeadViewState = { ...view, phase: "realTime", originMs: env.nowMs };
  return withView(model, next, [], firstKeyFocus(model, next, env));
}

/** The notice of `Delete` and `Filter` (B8-L12-022). */
function showNotice(model: TwelveLeadModel): ViewStep {
  return { model, effects: [{ kind: "notice" }], focus: undefined };
}

/** B8-L12-020: `Print` opens the shared view with the shown record (report) or the newest one (real-time). */
function printKey(model: TwelveLeadModel, view: TwelveLeadViewState): ViewStep {
  return openShared(model, printTarget(model, view));
}

/** B8-L12-022: `Stabilize Baseline` toggles its check mark without any effect on the traces. */
function stabilizeKey(model: TwelveLeadModel, view: TwelveLeadViewState): ViewStep {
  return withView(model, { ...view, stabilizeBaseline: !view.stabilizeBaseline });
}

/** B8-L12-024: `Confirm` takes the values of the settings panel. */
function confirmKey(model: TwelveLeadModel, view: TwelveLeadViewState, env: StepEnv): ViewStep {
  return leavePanel(model, view, true, env);
}

/** B8-L12-024: `Cancel` leaves the settings panel without the values. */
function cancelKey(model: TwelveLeadModel, view: TwelveLeadViewState, env: StepEnv): ViewStep {
  return leavePanel(model, view, false, env);
}

/** B8-L12-023: `View` opens the selected row of `Saved Reports` in the shared view. */
function viewKey(model: TwelveLeadModel, view: TwelveLeadViewState): ViewStep {
  return openShared(model, viewTarget(model, view));
}

/** B8-L12-023, B8-L12-026: `Previous Menu` returns from `Saved Reports` and closes the view in its other states. */
function previousMenu(model: TwelveLeadModel, view: TwelveLeadViewState, env: StepEnv): ViewStep {
  return view.phase === "savedReports"
    ? leavePanel(model, view, false, env)
    : closeToMenu(model, view);
}

/** What a key does in the open view. */
type KeyHandler = (model: TwelveLeadModel, view: TwelveLeadViewState, env: StepEnv) => ViewStep;

/**
 * The keys of the real-time and report states (B8-L12-009 to B8-L12-022, B8-L12-026) and of the two
 * panels (B8-L12-023, B8-L12-024). `Send to Server` and `Server + Print` have none (B8-L12-021).
 */
const KEY_HANDLERS: ReadonlyMap<TwelveLeadKeyId, KeyHandler> = new Map<TwelveLeadKeyId, KeyHandler>(
  [
    ["settings", openSettings],
    ["now", startAnalysis],
    ["realTimeView", backToRealTime],
    ["print", printKey],
    ["delete", showNotice],
    ["filter", showNotice],
    ["stabilize", stabilizeKey],
    ["savedReports", openSavedReports],
    ["previousMenu", previousMenu],
    ["confirm", confirmKey],
    ["cancel", cancelKey],
    ["view", viewKey],
  ],
);

/**
 * A key acts if the control matrix of 10 has it for the state, enabled: a greyed key, a key of
 * another state and `Send to Server` and `Server + Print` have no effect (B8-L12-014, B8-L12-021).
 */
function keyStep(model: TwelveLeadModel, key: TwelveLeadKeyId, env: StepEnv): ViewStep {
  const { view } = model;
  const entry = view === undefined ? undefined : keysOf(model, view, env).find((k) => k.id === key);
  const handler = KEY_HANDLERS.get(key);
  return view === undefined || entry?.enabled !== true || handler === undefined
    ? unchanged(model)
    : handler(model, view, env);
}

/** The events of the settings panel that are not keys. */
const SETTINGS_KINDS: ReadonlySet<string> = new Set([
  "field",
  "step",
  "listRow",
  "listDismiss",
  "detent",
  "press",
  "leaveEdit",
]);

function isSettingsEvent(event: ViewEvent): event is SettingsViewEvent {
  return SETTINGS_KINDS.has(event.kind);
}

/**
 * The next state of the 12-lead workflow (10, "States" and "Control matrix"): a pure function of the
 * model, the event and what the machine reads (the clock, the cable, the setting and the source of
 * the record ids). The effects are what the machine does besides keeping the model.
 *
 * @param model - The workflow.
 * @param event - What happened.
 * @param env - The clock, the cable, the setting and the source of the record ids.
 * @returns The new model, the effects and the focus.
 */
export function stepTwelveLead(model: TwelveLeadModel, event: ViewEvent, env: StepEnv): ViewStep {
  if (isSettingsEvent(event)) {
    return settingsStep(model, event);
  }
  switch (event.kind) {
    case "open":
      return openStep(model, event.from, env);
    case "leads":
      return observeLeads(model, env);
    case "ready":
      return readyStep(model);
    case "analysisEnd":
      return analysisEndStep(model, env);
    case "key":
      return keyStep(model, event.key, env);
    case "row":
      return selectRow(model, event.row);
  }
}

import type { TranslationKey } from "@openresus/i18n";
import type { EcgLeads } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { savedRowsOf } from "./saved-reports.js";
import { isLeadSetComplete, twelveLeadMessageOf } from "./twelve-lead-messages.js";

import type { MessageKey } from "../messages/message-catalogue.js";
import type { TwelveLeadModel, TwelveLeadViewState } from "./twelve-lead-state.js";

/** The keys of the view and of its two panels (B8-L12-009, B8-L12-017, B8-L12-023, B8-L12-024). */
export type TwelveLeadKeyId =
  | "settings"
  | "now"
  | "realTimeView"
  | "sendToServer"
  | "print"
  | "serverPrint"
  | "delete"
  | "stabilize"
  | "filter"
  | "savedReports"
  | "previousMenu"
  | "view"
  | "confirm"
  | "cancel";

/** A key as the view draws it. */
export interface ViewKey {
  readonly id: TwelveLeadKeyId;
  readonly labelKey: TranslationKey;
  /** A greyed key takes no input and the knob skips it (B8-SCR-075). */
  readonly enabled: boolean;
  /** The chevron of a key that opens a panel or a menu (B8-SCR-073). */
  readonly chevron: boolean;
  /** The check box `Stabilize Baseline` (B8-L12-022). */
  readonly checkbox: boolean;
  readonly checked: boolean;
  /** The place in the key column, 0 at the top (OQ-1488). */
  readonly slot: number;
}

/** What the keys and the message field read besides the view (10, "Server interface"). */
export interface ViewFacts {
  /** The cable and the electrodes that are off; `undefined` before the first patient snapshot. */
  readonly leads: EcgLeads | undefined;
  /** `twelveLead.patientDataRequired` of the settings in force (B8-SET-350). */
  readonly patientDataRequired: boolean;
}

/** The slot of the key that leaves a state: the last place of the key column (OQ-1488). */
export const EXIT_KEY_SLOT = 8;

const LABELS = {
  settings: "device.monitorB8.twelveLead.key.settings",
  now: "device.monitorB8.twelveLead.key.now",
  realTimeView: "device.monitorB8.twelveLead.key.realTimeView",
  sendToServer: "device.monitorB8.twelveLead.key.sendToServer",
  print: "device.monitorB8.twelveLead.key.print",
  serverPrint: "device.monitorB8.twelveLead.key.serverPrint",
  delete: "device.monitorB8.twelveLead.key.delete",
  stabilize: "device.monitorB8.twelveLead.key.stabilizeBaseline",
  filter: "device.monitorB8.twelveLead.key.filter",
  savedReports: "device.monitorB8.twelveLead.key.savedReports",
  previousMenu: "device.monitorB8.menu.exit.previousMenu",
  view: "device.monitorB8.twelveLead.key.view",
  confirm: "device.monitorB8.twelveLead.key.confirm",
  cancel: "device.monitorB8.twelveLead.key.cancel",
} as const satisfies Readonly<Record<TwelveLeadKeyId, TranslationKey>>;

/** The message of the field and whether `12 Lead Now` is active (B8-L12-012, B8-L12-014). */
export interface Readiness {
  /** The message the field shows; `undefined` for none. */
  readonly message: MessageKey | undefined;
  /** `12 Lead Now` is active. */
  readonly canAnalyse: boolean;
}

/**
 * What the message field shows and whether `12 Lead Now` is active (B8-L12-012 to B8-L12-014): the
 * button is greyed while a message shows, and while the patient data is required and the sex and
 * age are not both confirmed; otherwise it is active and the field is empty.
 *
 * @param model - The workflow.
 * @param view - The open view.
 * @param input - The cable and the setting.
 * @returns The message and the state of the button.
 */
export function readinessOf(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  input: ViewFacts,
): Readiness {
  const { sex, ageYears } = model.patient;
  const message = twelveLeadMessageOf({
    leads: input.leads,
    patientDataRequired: input.patientDataRequired,
    sexConfirmed: sex !== undefined,
    collecting: isLeadSetComplete(input.leads) && !view.collected,
  });
  const dataMissing = input.patientDataRequired && (sex === undefined || ageYears === undefined);
  return { message, canAnalyse: message === undefined && !dataMissing };
}

function key(
  id: TwelveLeadKeyId,
  slot: number,
  options: Partial<Pick<ViewKey, "enabled" | "chevron" | "checkbox" | "checked">> = {},
): ViewKey {
  return {
    id,
    labelKey: entryOf(LABELS, id),
    enabled: options.enabled ?? true,
    chevron: options.chevron ?? false,
    checkbox: options.checkbox ?? false,
    checked: options.checked ?? false,
    slot,
  };
}

/** The keys of the real-time state, top to bottom; every key is greyed while the analysis runs (B8-L12-009, B8-L12-015). */
function realTimeKeys(view: TwelveLeadViewState, canAnalyse: boolean): readonly ViewKey[] {
  const idle = view.phase !== "analysing";
  return [
    key("settings", 0, { enabled: idle, chevron: true }),
    key("now", 1, { enabled: idle && canAnalyse }),
    key("sendToServer", 2, { enabled: false }),
    key("print", 3, { enabled: idle }),
    key("serverPrint", 4, { enabled: false }),
    key("delete", 5, { enabled: idle }),
    key("stabilize", 6, { enabled: idle, checkbox: true, checked: view.stabilizeBaseline }),
    key("savedReports", 7, { enabled: idle, chevron: true }),
    key("previousMenu", EXIT_KEY_SLOT, { enabled: idle }),
  ];
}

/** The keys of the report state, top to bottom; `Send to Server` and `Server + Print` stay greyed (B8-L12-017, B8-L12-021). */
function reportKeys(): readonly ViewKey[] {
  return [
    key("settings", 0, { chevron: true }),
    key("realTimeView", 1),
    key("sendToServer", 2, { enabled: false }),
    key("print", 3),
    key("serverPrint", 4, { enabled: false }),
    key("delete", 5),
    key("filter", 6, { chevron: true }),
    key("savedReports", 7, { chevron: true }),
    key("previousMenu", EXIT_KEY_SLOT),
  ];
}

/**
 * The keys of the open view in the state it is in, top to bottom (the control matrix of 10): the
 * real-time keys, the same greyed while the analysis runs, the report keys, `Confirm` and `Cancel`
 * of the settings panel, and `View` and `Previous Menu` of `Saved Reports`, which is greyed with no
 * record (B8-L12-023).
 *
 * @param model - The workflow.
 * @param view - The open view.
 * @param input - The cable and the setting.
 * @returns The keys.
 */
export function keysOf(
  model: TwelveLeadModel,
  view: TwelveLeadViewState,
  input: ViewFacts,
): readonly ViewKey[] {
  switch (view.phase) {
    case "realTime":
    case "analysing":
      return realTimeKeys(view, readinessOf(model, view, input).canAnalyse);
    case "report":
      return reportKeys();
    case "settings":
      return [key("confirm", 0), key("cancel", EXIT_KEY_SLOT)];
    case "savedReports":
      return [
        key("view", 0, { enabled: savedRowsOf(model.records).length > 0 }),
        key("previousMenu", EXIT_KEY_SLOT),
      ];
  }
}

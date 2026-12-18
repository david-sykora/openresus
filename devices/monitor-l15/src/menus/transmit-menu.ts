import { createMenuState, currentLevel, menuValue } from "@openresus/device-sdk";
import type { MenuChoice, MenuDefinition, MenuState, MenuValue } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

/** The IDs of the rows of the `Transmit` menu (SC-160). */
export const TRANSMIT_ROWS = {
  send: "send",
  report: "report",
  site: "site",
  cancel: "cancel",
} as const;

/** The reports a transmission can send: the 12-lead and the Event Summary (L15-REP-020). */
export type TransmitReport = "twelveLead" | "eventSummary";

/** The entries of the `Report` row in the order of the drop-down (SC-161). */
export const TRANSMIT_REPORT_ORDER: readonly TransmitReport[] = ["twelveLead", "eventSummary"];

/** The values the `Transmit` menu shows when it opens. */
export interface TransmitMenuValues {
  /** The report the next `Send` sends. */
  readonly report: TransmitReport;
  /** The site the next `Send` sends to; `undefined` while the profile has no site. */
  readonly site: string | undefined;
  /** The sites of the setup profile, in the order of the drop-down (SC-162). */
  readonly sites: readonly string[];
  /** A 12-lead of the current patient record exists: without one `Send` is not selectable for the 12-lead (L15-REP-021, OQ-379). */
  readonly twelveLeadAvailable: boolean;
}

/** The translation key of the text of a report entry. */
function reportLabelKey(report: TransmitReport): TranslationKey {
  switch (report) {
    case "twelveLead":
      return "device.monitorL15.menu.transmit.value.twelveLead";
    case "eventSummary":
      return "device.monitorL15.menu.transmit.value.eventSummary";
  }
}

/** The entries of the `Site` row: the sites of the profile, else one empty entry that is not chosen (the row is disabled). */
function siteChoices(sites: readonly string[]): readonly MenuChoice[] {
  const names = sites.length === 0 ? [""] : sites;
  return names.map((name) => ({
    value: name,
    labelKey: "device.monitorL15.menu.transmit.value.site",
  }));
}

/**
 * The `Transmit` menu (SC-160, L15-REP-020): `Send` is an action row; `Report` and `Site` open a
 * drop-down (TX11); `Cancel...` is an action row. It opens on `Send`. `Send` is not selectable
 * for a 12-lead without an acquired 12-lead; that depends on the `Report` row, which can change
 * while the menu is open, so it is worked out by {@link transmitSendBlocked}, not by the definition.
 *
 * @param values - The report, the site and the sites in force.
 * @returns The menu definition.
 */
export function transmitMenu(values: TransmitMenuValues): MenuDefinition {
  return {
    id: "transmit",
    titleKey: "device.monitorL15.menu.transmit.title",
    items: [
      {
        id: TRANSMIT_ROWS.send,
        kind: "action",
        labelKey: "device.monitorL15.menu.transmit.row.send",
      },
      {
        id: TRANSMIT_ROWS.report,
        kind: "valueChoice",
        labelKey: "device.monitorL15.menu.transmit.row.report",
        choices: TRANSMIT_REPORT_ORDER.map((report) => ({
          value: report,
          labelKey: reportLabelKey(report),
        })),
        initialValue: values.report,
      },
      {
        id: TRANSMIT_ROWS.site,
        kind: "valueChoice",
        labelKey: "device.monitorL15.menu.transmit.row.site",
        choices: siteChoices(values.sites),
        initialValue: values.site ?? values.sites.at(0) ?? "",
        disabled: values.sites.length === 0,
      },
      {
        id: TRANSMIT_ROWS.cancel,
        kind: "action",
        labelKey: "device.monitorL15.menu.transmit.row.cancel",
      },
    ],
  };
}

/**
 * The `Transmit` menu with the values in force.
 *
 * @param values - The report, the site and the sites in force.
 * @returns The open menu state with `Send` highlighted (also when it is not selectable: the row is greyed, OQ-379, SC-160).
 */
export function transmitMenuState(values: TransmitMenuValues): MenuState {
  return createMenuState(
    transmitMenu(values),
    new Map<string, MenuValue>([
      [TRANSMIT_ROWS.report, values.report],
      [TRANSMIT_ROWS.site, values.site ?? values.sites.at(0) ?? ""],
    ]),
  );
}

/** The `Send` row was pressed (TX02, TX03). */
export interface TransmitSendSelection {
  readonly row: "send";
}

/** The `Report` row chose a value (TX11). */
export interface TransmitReportSelection {
  readonly row: "report";
  readonly report: TransmitReport;
}

/** The `Site` row chose a value (TX11). */
export interface TransmitSiteSelection {
  readonly row: "site";
  readonly site: string;
}

/** The `Cancel...` row was pressed (TX09). */
export interface TransmitCancelSelection {
  readonly row: "cancel";
}

/** What a select intent of the `Transmit` menu does. */
export type TransmitSelection =
  TransmitSendSelection | TransmitReportSelection | TransmitSiteSelection | TransmitCancelSelection;

/**
 * Reads what a select intent of the `Transmit` menu does.
 *
 * @param address - The address of the row.
 * @param value - The value of the intent.
 * @returns The selection; `undefined` for another row or a value the row does not allow.
 */
export function transmitSelectionOf(
  address: string,
  value: MenuValue | undefined,
): TransmitSelection | undefined {
  switch (address) {
    case TRANSMIT_ROWS.send:
      return { row: "send" };
    case TRANSMIT_ROWS.cancel:
      return { row: "cancel" };
    case TRANSMIT_ROWS.report: {
      const report = TRANSMIT_REPORT_ORDER.find((entry) => entry === value);
      return report === undefined ? undefined : { row: "report", report };
    }
    case TRANSMIT_ROWS.site:
      return typeof value === "string" && value !== "" ? { row: "site", site: value } : undefined;
    default:
      return undefined;
  }
}

/**
 * The report the menu shows now.
 *
 * @param state - The state of the `Transmit` menu.
 * @returns The value of the `Report` row.
 */
export function transmitReportOf(state: MenuState): TransmitReport {
  const item = currentLevel(state).menu.items.find((entry) => entry.id === TRANSMIT_ROWS.report);
  const value = item?.kind === "valueChoice" ? menuValue(state, item) : undefined;
  return TRANSMIT_REPORT_ORDER.find((entry) => entry === value) ?? "twelveLead";
}

/**
 * Whether `Send` is greyed and not selectable: the 12-lead is the report and the current patient
 * record has no 12-lead (L15-REP-021, OQ-379).
 *
 * @param state - The state of the `Transmit` menu.
 * @param twelveLeadAvailable - A 12-lead of the current patient record exists.
 * @returns `true` while `Send` cannot be selected.
 */
export function transmitSendBlocked(state: MenuState, twelveLeadAvailable: boolean): boolean {
  return transmitReportOf(state) === "twelveLead" && !twelveLeadAvailable;
}

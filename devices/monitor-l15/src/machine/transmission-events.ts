import type { TransmitReport } from "../menus/index.js";

/** The `Send` row of the `Transmit` menu (`tx.send`, TX02, TX03; raised by the menu row). */
export interface TransmitSendEvent {
  readonly type: "tx.send";
}

/** A transmission of a report to a site starts without the menu (`tx.start`, TX03; the automatic transmission of a 12-lead, L15-SET-080). */
export interface TransmitStartEvent {
  readonly type: "tx.start";
  readonly report: TransmitReport;
  readonly site: string;
}

/** `Cancel...` of the `Transmit` menu (`tx.cancel`, TX09; raised by the menu row). */
export interface TransmitCancelEvent {
  readonly type: "tx.cancel";
}

/** The `Report` row of the `Transmit` menu changed (`ui.transmitReport`, TX11; raised by the menu row). */
export interface TransmitReportEvent {
  readonly type: "ui.transmitReport";
  readonly report: TransmitReport;
}

/** The `Site` row of the `Transmit` menu changed (`ui.transmitSite`, TX11; raised by the menu row). */
export interface TransmitSiteEvent {
  readonly type: "ui.transmitSite";
  readonly site: string;
}

/** The progress of a transmission is due (`timer.tx.percent`, TX10). */
export interface TransmitPercentEvent {
  readonly type: "timer.tx.percent";
}

/** Every event of the transmission region and of the `Transmit` menu rows. */
export type TransmissionEvent =
  | TransmitSendEvent
  | TransmitStartEvent
  | TransmitCancelEvent
  | TransmitReportEvent
  | TransmitSiteEvent
  | TransmitPercentEvent;

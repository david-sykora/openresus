/**
 * The shared 12-lead view of the device page (ADR 0018): the signal history recorder, the
 * 12-lead record, the re-sampler, the heart rate, the sheet and the records button with their
 * list. This is a subpath entry (`@openresus/device-sdk/twelve-lead`) because it contains Solid
 * components; the package root stays free of JSX and exports only the contract types.
 *
 * @packageDocumentation
 */
export { fixturePublication, fixtureRecords } from "./fixture-records.js";
export type { TwelveLeadFixtureState } from "./fixture-records.js";
export { heartRateOf, qrsOnsetsOf } from "./heart-rate.js";
export { recordIdFrom } from "./record.js";
export { RecordsButton } from "./RecordsButton.js";
export type { RecordsButtonProps, TwelveLeadEntry } from "./RecordsButton.js";
export { resampleRecord, resampleSignal } from "./resample.js";
export type { DashedInterval, ResampleRange, ResampledLead, ResampledSignal } from "./resample.js";
export { SHEET_COLOURS, SHEET_STROKES } from "./sheet-theme.js";
export type { SheetColours, SheetStrokes } from "./sheet-theme.js";
export { createSignalHistory } from "./signal-history.js";
export type { SignalHistory, SignalHistoryOptions } from "./signal-history.js";
export { TwelveLeadError } from "./twelve-lead-error.js";
export type { TwelveLeadErrorCode } from "./twelve-lead-error.js";
export { TwelveLeadSheet } from "./TwelveLeadSheet.js";
export type { TwelveLeadSheetProps } from "./TwelveLeadSheet.js";
export { TwelveLeadView } from "./TwelveLeadView.js";
export type { TwelveLeadViewProps } from "./TwelveLeadView.js";
export {
  MIN_HISTORY_RETENTION_MS,
  PULSE_LOOKBACK_MS,
  RECORD_SAMPLE_RATE_HZ,
  SHOCK_LOOKBACK_MS,
  TWELVE_LEAD_WINDOW_MS,
} from "./twelve-lead-types.js";
export type {
  LeadOffInterval,
  MainsHz,
  PacePulse,
  TwelveLeadCpr,
  TwelveLeadInputs,
  TwelveLeadRecord,
  TwelveLeadSegment,
  TwelveLeadSex,
  TwelveLeadSignal,
} from "./twelve-lead-types.js";
export type { TwelveLeadOpenRequest, TwelveLeadPublication } from "../contract/contract-types.js";

import type { TwelveLeadSex } from "@openresus/device-sdk/twelve-lead";
import type { ReportId } from "@openresus/protocol";

/**
 * The analysis ended: the device keeps a record and reports `twelveLeadAcquired` once (B8-L12-016,
 * B8-L12-030). The machine decides the values; the runtime freezes the window from the signal
 * history and publishes the record.
 */
export interface RecordTwelveLeadEffect {
  readonly type: "recordTwelveLead";
  /** The record id, drawn from the injected random source (TL-01). */
  readonly reportId: ReportId;
  /** The session time of the end of the analysis, in whole milliseconds. */
  readonly at: number;
  /** The session time of the start of the 10 s window: the press minus 10 000 ms (B8-L12-015). */
  readonly windowStartMs: number;
  readonly ageYears: number;
  readonly ageDefaulted: boolean;
  readonly sex: TwelveLeadSex;
  readonly sexDefaulted: boolean;
  /** The acquisition time as the device clock shows it, `HH:MM:SS` (B8-L12-023). */
  readonly clockText: string;
}

/** The device asks the host to open the shared 12-lead view for a record (B8-L12-016, B8-L12-020, B8-L12-023, TL-12). */
export interface OpenTwelveLeadViewEffect {
  readonly type: "openTwelveLeadView";
  readonly reportId: ReportId;
}

/** The effects of the 12-lead view that the runtime carries out. */
export type TwelveLeadEffect = RecordTwelveLeadEffect | OpenTwelveLeadViewEffect;

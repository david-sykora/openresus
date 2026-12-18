import type { ParaRowId } from "../alarm/alarm-catalogue.js";

/** `Auto Limits` of the `Para. Alarm` table: new limits for the rows of the open table from the displayed values (D3-ALM-200 to D3-ALM-206). */
export interface AlarmAutoLimitsEvent {
  readonly type: "alarm.autoLimits";
  readonly rows: readonly ParaRowId[];
}

/** The `Alm Volume` item of the `Alarm Setup` menu sets the session volume (D3-ALM-150; the profile keeps its own). */
export interface AlarmVolumeSetEvent {
  readonly type: "alarm.volumeSet";
  readonly volume: number;
}

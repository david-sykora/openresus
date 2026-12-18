import type { StageOrientation, StageSize } from "@openresus/device-sdk/stage";

/**
 * A rectangle in whole stage px: `x` and `y` of its top left corner from the top left corner of the
 * stage, then its `width` and `height`.
 */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The name of a region of the layout tables of `docs/devices/monitor-g1/01-stage-and-layout.md`
 * (G1-STG-010). Both stages have a rectangle for every name.
 */
export type RegionName =
  | "stage"
  | "vitalsColumn"
  | "controlsColumn"
  | "ecg.row"
  | "ecg.name"
  | "ecg.leadPads"
  | "ecg.leadII"
  | "ecg.trace"
  | "ecg.label"
  | "ecg.number"
  | "spo2.row"
  | "spo2.name"
  | "spo2.trace"
  | "spo2.label"
  | "spo2.number"
  | "spo2.pulse"
  | "co2.row"
  | "co2.name"
  | "co2.trace"
  | "co2.label"
  | "co2.number"
  | "co2.resp"
  | "nibp.row"
  | "nibp.name"
  | "nibp.button"
  | "nibp.status"
  | "nibp.bar"
  | "nibp.label"
  | "nibp.number"
  | "nibp.mean"
  | "defi.block"
  | "defi.title"
  | "defi.sync"
  | "defi.well"
  | "defi.energyDown"
  | "defi.energyLabel"
  | "defi.energyValue"
  | "defi.energyUp"
  | "defi.charge"
  | "defi.chargeBar"
  | "defi.shock"
  | "defi.status"
  | "pace.block"
  | "pace.title"
  | "pace.state"
  | "pace.rateWell"
  | "pace.rateLabel"
  | "pace.rateDown"
  | "pace.rateValue"
  | "pace.rateUp"
  | "pace.curWell"
  | "pace.curLabel"
  | "pace.curDown"
  | "pace.curValue"
  | "pace.curUp"
  | "pace.button";

/** The layout of one stage: its size and the rectangle of every region (G1-STG-010). */
export interface StageLayout {
  /** The orientation of the stage. */
  readonly orientation: StageOrientation;
  /** The size of the stage in stage px (G1-STG-002). */
  readonly stage: StageSize;
  /**
   * Stage px per millimetre of the screen, the constant of the stage from which every sweep speed and
   * every ECG gain follows (G1-STG-005); it never follows the window or the scale of the stage.
   */
  readonly pxPerMm: number;
  /** The rectangle of every region in stage px. */
  readonly regions: Readonly<Record<RegionName, Rect>>;
}

/**
 * Builds a rectangle.
 *
 * @param x - Left edge in stage px.
 * @param y - Top edge in stage px.
 * @param width - Width in stage px.
 * @param height - Height in stage px.
 * @returns The rectangle.
 */
export function rect(x: number, y: number, width: number, height: number): Rect {
  return { x, y, width, height };
}

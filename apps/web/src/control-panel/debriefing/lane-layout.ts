import { CHAR_WIDTH } from "./timeline-scale.js";

import type { TimelineModel } from "./timeline-model.js";

/** Height of a lane. */
export const LANE_HEIGHT = 34;
/** Height of the bar of a span. */
export const BAR_HEIGHT = 26;
/** Height of the axis under the lanes. */
export const AXIS_HEIGHT = 24;
/** Room above the lanes for the label of ROSC. */
export const TOP_MARGIN = 16;

/** The lanes of the run timeline, top to bottom (CR-26, DB-01). */
export type LaneKey = "phases" | "rhythm" | "cpr" | "shocks" | "drugs";

const RUN_LANES: readonly LaneKey[] = ["rhythm", "cpr", "shocks", "drugs"];

/**
 * The lanes the model shows: Phases first when the run has a scenario, then Rhythm, CPR, Shocks and
 * Drugs. A run without a scenario has the four lanes it always had.
 *
 * @param model - The lanes of the run.
 */
export function lanesOf(model: TimelineModel): readonly LaneKey[] {
  return model.phases.length > 0 ? ["phases", ...RUN_LANES] : RUN_LANES;
}

/**
 * Where a lane begins.
 *
 * @param lanes - The lanes shown.
 * @param key - A lane.
 */
export function laneTop(lanes: readonly LaneKey[], key: LaneKey): number {
  return Math.max(0, lanes.indexOf(key)) * LANE_HEIGHT;
}

/**
 * The height of all lanes.
 *
 * @param lanes - The lanes shown.
 */
export function lanesHeight(lanes: readonly LaneKey[]): number {
  return lanes.length * LANE_HEIGHT;
}

/** Room a label needs besides its characters: the padding of the bar. */
const LABEL_PADDING = 10;

/** The fewest characters, with the ellipsis, a cut label keeps; a bar that cannot hold them has no label. */
const MIN_CUT_CHARS = 4;

/**
 * The label of a bar of a given width: the whole title when it fits, else its beginning with an
 * ellipsis, else nothing (the tooltip of the bar has the title).
 *
 * @param title - The title of the phase.
 * @param widthPx - The width of the bar in drawing units.
 */
export function fittedLabel(title: string, widthPx: number): string {
  const room = Math.floor((widthPx - LABEL_PADDING) / CHAR_WIDTH);
  if (title.length <= room) {
    return title;
  }
  return room < MIN_CUT_CHARS ? "" : `${title.slice(0, room - 1).trimEnd()}…`;
}

import { isFlashHidden } from "../alarm/alarm-flash.js";
import { entryOf } from "../lookup.js";
import { NO_FLASH_HIDE } from "./block-model.js";

import type { FlashingNumeric } from "../alarm/alarm-flash.js";
import type { FlashHide } from "./block-model.js";
import type { BlockId } from "./mode-layout.js";

/** The block and the part of it that each flashing numeric hides (D3-ALM-106); `limits` says the block draws the limits of that row. */
interface HideTarget {
  readonly block: BlockId;
  readonly part: "value" | "awrr" | "fi" | "sys" | "mean" | "dia";
  readonly limits: boolean;
}

const HIDE_TARGETS: Readonly<Record<FlashingNumeric["target"], HideTarget>> = {
  hr: { block: "ecgBlock", part: "value", limits: true },
  pr: { block: "prBlock", part: "value", limits: true },
  spo2: { block: "spo2Block", part: "value", limits: true },
  etco2: { block: "co2Block", part: "value", limits: true },
  awrr: { block: "co2Block", part: "awrr", limits: false },
  fico2: { block: "co2Block", part: "fi", limits: false },
  nibpSys: { block: "nibpBlock", part: "sys", limits: true },
  nibpMean: { block: "nibpBlock", part: "mean", limits: false },
  nibpDia: { block: "nibpBlock", part: "dia", limits: false },
};

/** The part of a block that a flashing numeric hides in its not drawn phase. */
function addHidden(hide: FlashHide, id: BlockId, item: FlashingNumeric): FlashHide {
  const target = entryOf(HIDE_TARGETS, item.target);
  if (target.block !== id) {
    return hide;
  }
  return {
    ...hide,
    [target.part]: true,
    high: hide.high || (target.limits && item.side === "high"),
    low: hide.low || (target.limits && item.side === "low"),
  };
}

/**
 * What the not drawn phase hides in a block at a time (D3-ALM-105 to D3-ALM-107): the numeric of
 * each flashing alarm of the block and, for a limit alarm, the violated limit (the limits the block
 * draws are those of `HR`, `PR`, `SpO2`, `EtCO2` and `NIBP-Sys`, D3-SCR-040).
 *
 * @param id - The block.
 * @param flashing - The flashing numerics.
 * @param nowMs - The session clock.
 * @returns The parts to leave out; none while every flash is in its drawn phase.
 */
export function flashHideOf(
  id: BlockId,
  flashing: readonly FlashingNumeric[],
  nowMs: number,
): FlashHide {
  return flashing
    .filter((item) => isFlashHidden(item, nowMs))
    .reduce((hide, item) => addHidden(hide, id, item), NO_FLASH_HIDE);
}

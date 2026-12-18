import type { TimelineItem } from "@openresus/timeline";

/**
 * The number each shock of the timeline carries (the number the device counted), by the `seq` of
 * its `defibrillate` entry, so that the entry about the outcome of a shock can name the shock.
 *
 * @param items - The items of the timeline.
 * @returns The shock number by `seq`; empty without a shock.
 */
export function shockNumbersBySeq(items: readonly TimelineItem[]): ReadonlyMap<number, number> {
  const numbers = new Map<number, number>();
  for (const { entry } of items) {
    if (entry.type === "defibrillate") {
      numbers.set(entry.seq, entry.payload.shockNumber);
    }
  }
  return numbers;
}

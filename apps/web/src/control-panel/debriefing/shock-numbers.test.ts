import { describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "@openresus/protocol";
import { foldTimeline } from "@openresus/timeline";

import { shockNumbersBySeq } from "./shock-numbers.js";

function entry(seq: number, type: string, payload: object): unknown {
  return { seq, type, payload, sessionTimeMs: seq * 1000, source: "device" };
}

describe("shockNumbersBySeq", () => {
  it("maps the seq of each shock to its number and ignores other entries", () => {
    const items = foldTimeline([
      EventLogEntrySchema.parse(
        entry(4, "defibrillate", { energyJ: 150, synchronized: false, shockNumber: 1, at: 4000 }),
      ),
      EventLogEntrySchema.parse(entry(5, "powerChanged", { on: true, at: 5000 })),
      EventLogEntrySchema.parse(
        entry(9, "defibrillate", { energyJ: 200, synchronized: false, shockNumber: 2, at: 9000 }),
      ),
    ]);

    expect([...shockNumbersBySeq(items)]).toEqual([
      [4, 1],
      [9, 2],
    ]);
  });

  it("returns an empty map without a shock", () => {
    expect(shockNumbersBySeq([]).size).toBe(0);
  });
});

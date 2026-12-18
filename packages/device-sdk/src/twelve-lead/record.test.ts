import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";
import { ReportIdSchema } from "@openresus/protocol";

import { recordIdFrom } from "./record.js";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("record id", () => {
  it("TL-01 is a UUID version 4 drawn from the injected Rng, a valid report id", () => {
    const rng = createSeededRng(7);
    for (let draw = 0; draw < 200; draw += 1) {
      const id = recordIdFrom(rng);
      expect(id).toMatch(UUID_V4);
      expect(ReportIdSchema.safeParse(id).success).toBe(true);
    }
  });

  it("TL-01 gives the same ids for the same seed and different ids for different seeds", () => {
    const first = [recordIdFrom(createSeededRng(7)), recordIdFrom(createSeededRng(8))];
    const again = [recordIdFrom(createSeededRng(7)), recordIdFrom(createSeededRng(8))];
    expect(first).toEqual(again);
    expect(first[0]).not.toBe(first[1]);
  });

  it("TL-01 gives a new id at every call of the same Rng", () => {
    const rng = createSeededRng(7);
    expect(recordIdFrom(rng)).not.toBe(recordIdFrom(rng));
  });
});

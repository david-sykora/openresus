import { describe, expect, it } from "vitest";

import { fixtureRecords } from "@openresus/device-sdk/twelve-lead";
import type { ReportId } from "@openresus/protocol";

import { numberRecords } from "./twelve-lead-mount.js";

const [FIRST, SECOND] = fixtureRecords();
if (FIRST === undefined || SECOND === undefined) {
  throw new Error("The fixture has no records");
}

describe("record numbering", () => {
  it("numbers records from 1 in the order they appear", () => {
    const known = new Map<ReportId, number>();
    expect(numberRecords([FIRST, SECOND], known).map((entry) => entry.number)).toEqual([1, 2]);
  });

  it("keeps the number of a record and gives a new one the next free number", () => {
    const known = new Map<ReportId, number>();
    numberRecords([FIRST], known);
    const entries = numberRecords([SECOND, FIRST], known);
    expect(entries.map((entry) => [entry.record.id, entry.number])).toEqual([
      [SECOND.id, 2],
      [FIRST.id, 1],
    ]);
  });

  it("does not give a number again when a record leaves the list", () => {
    const known = new Map<ReportId, number>();
    numberRecords([FIRST, SECOND], known);
    numberRecords([SECOND], known);
    expect(numberRecords([FIRST, SECOND], known).map((entry) => entry.number)).toEqual([1, 2]);
  });
});

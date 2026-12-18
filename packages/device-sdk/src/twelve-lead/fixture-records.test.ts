import { describe, expect, it } from "vitest";

import { fixturePublication, fixtureRecords } from "./fixture-records.js";
import { resampleRecord } from "./resample.js";

describe("fixture records of the developer route", () => {
  it("has two records with different ids, the second one a defaulted male patient of 50 with an inferior STEMI", () => {
    const [first, second] = fixtureRecords();
    expect(first?.id).not.toBe(second?.id);
    expect(first).toMatchObject({
      ageYears: 63,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    });
    expect(second).toMatchObject({
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
    const segment = second?.signal.segments[0];
    expect(second?.signal.segments).toHaveLength(1);
    expect(segment?.rhythm).toMatchObject({ rateBpm: 60, generator: { id: "sinus" } });
    expect(segment?.ecgPathology).toMatchObject({
      preset: "stemiInferiorRca",
      stMm: 2,
      stage: "acute",
    });
  });

  it("TL-08 has V4 off for 1 s inside the cell that shows V4 and no other lead off", () => {
    const [first, second] = fixtureRecords();
    expect(first?.signal.leadsOff).toEqual([]);
    expect(second?.signal.leadsOff).toEqual([{ lead: "V4", fromMs: 88_000, toMs: 89_000 }]);
    // The V4 cell shows the last quarter of the window, 87 500 ms to 90 000 ms.
    expect(second?.windowStartMs).toBe(80_000);
  });

  it("has both records from one device instance of MonitorL15", () => {
    const [first, second] = fixtureRecords();
    expect(first?.deviceId).toBe("monitor-l15");
    expect(second?.deviceId).toBe("monitor-l15");
    expect(second?.deviceInstanceId).toBe(first?.deviceInstanceId);
  });

  it("gives records the window of 10 s that their signals cover", () => {
    for (const record of fixtureRecords()) {
      expect(record.windowMs).toBe(10_000);
      expect(resampleRecord(record).count).toBe(5000);
    }
  });

  it("builds the same records every time", () => {
    expect(fixtureRecords().map((record) => record.id)).toEqual(
      fixtureRecords().map((record) => record.id),
    );
  });

  it("has no record in the state empty, two in list and asks to open the second in sheet", () => {
    expect(fixturePublication("empty").records()).toEqual([]);
    expect(fixturePublication("empty").openRequest()).toBeUndefined();
    expect(fixturePublication("list").records()).toHaveLength(2);
    expect(fixturePublication("list").openRequest()).toBeUndefined();
    const sheet = fixturePublication("sheet");
    expect(sheet.openRequest()).toEqual({ recordId: sheet.records().at(1)?.id, seq: 1 });
  });
});

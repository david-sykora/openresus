import { describe, expect, it } from "vitest";

import type { EventLogEntry } from "@openresus/protocol";

import { entry, TEST_DEVICE_INSTANCE_ID } from "./entry-fixtures.test-support.js";
import { foldTimeline } from "./fold-timeline.js";
import { PACING_SET_DELAY_MS, pacingRows } from "./pacing-rows.js";

import type { PacingMode, PacingRow, PacingRowKind } from "./device-state-types.js";

const OTHER_DEVICE_INSTANCE_ID = "9d4e7c52-1f3b-4c1e-8a6d-3b5f2e8c7a90";

interface PacingEntryValues {
  readonly seq: number;
  readonly timeMs: number;
  readonly on?: boolean;
  readonly rateBpm?: number;
  readonly currentMa?: number;
  readonly mode?: PacingMode;
  readonly paused?: boolean;
  readonly overdrive?: boolean;
  readonly pauseKind?: "quarterRate" | "stopped";
  readonly deviceInstanceId?: string;
}

/** A `pacingChanged` entry at an explicit session time; the payload `at` is deliberately different. */
function pacing(values: PacingEntryValues): EventLogEntry {
  return entry(
    values.seq,
    "pacingChanged",
    {
      on: values.on ?? true,
      rateBpm: values.rateBpm ?? 60,
      currentMa: values.currentMa ?? 0,
      mode: values.mode ?? "demand",
      paused: values.paused ?? false,
      ...(values.overdrive === undefined ? {} : { overdrive: values.overdrive }),
      ...(values.pauseKind === undefined ? {} : { pauseKind: values.pauseKind }),
      at: values.timeMs + 777,
    },
    {
      source: "device",
      sessionTimeMs: values.timeMs,
      deviceInstanceId: values.deviceInstanceId ?? TEST_DEVICE_INSTANCE_ID,
    },
  );
}

/** A `pacingChanged` entry of the device source that names no device instance. */
function unnamedDeviceEntry(seq: number, timeMs: number): EventLogEntry {
  return entry(
    seq,
    "pacingChanged",
    { on: true, rateBpm: 60, currentMa: 20, mode: "demand", paused: false, at: timeMs },
    { source: "device", sessionTimeMs: timeMs },
  );
}

function rowsOf(
  entries: readonly EventLogEntry[],
  untilMs?: number,
): readonly (readonly [PacingRowKind, number, number])[] {
  const rows =
    untilMs === undefined
      ? pacingRows(foldTimeline(entries))
      : pacingRows(foldTimeline(entries), { untilMs });
  return rows.map((row) => [row.kind, row.timeMs, row.sourceSeq]);
}

describe("pacingRows started", () => {
  it("DS-03 OQ-335 gives no row for a pacer turned on at 0 mA", () => {
    expect(rowsOf([pacing({ seq: 1, timeMs: 1000 })])).toEqual([]);
  });

  it("DS-03 gives started when the current first goes above 0 while on", () => {
    const rows = pacingRows(
      foldTimeline([
        pacing({ seq: 1, timeMs: 1000 }),
        pacing({ seq: 2, timeMs: 2000, currentMa: 10, rateBpm: 80, mode: "nonDemand" }),
      ]),
    );

    expect(rows).toEqual([
      {
        kind: "started",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        timeMs: 2000,
        sourceSeq: 2,
        rateBpm: 80,
        currentMa: 10,
        mode: "nonDemand",
      },
    ]);
  });

  it("DS-03 OQ-335 gives started for a pacer turned on with a current above 0", () => {
    expect(rowsOf([pacing({ seq: 1, timeMs: 1000, currentMa: 30 })])).toEqual([
      ["started", 1000, 1],
    ]);
  });

  it("DS-03 gives started each time the current goes from 0 to above 0", () => {
    expect(
      rowsOf([
        pacing({ seq: 1, timeMs: 1000, currentMa: 20 }),
        pacing({ seq: 2, timeMs: 2000, currentMa: 0 }),
        pacing({ seq: 3, timeMs: 3000, currentMa: 20 }),
      ]),
    ).toEqual([
      ["started", 1000, 1],
      ["changed", 2000, 2],
      ["started", 3000, 3],
    ]);
  });

  it("DS-03 OQ-335 counts the current of a stopped pacer as 0 when it is turned on again", () => {
    expect(
      rowsOf([
        pacing({ seq: 1, timeMs: 1000, currentMa: 20 }),
        pacing({ seq: 2, timeMs: 2000, on: false, currentMa: 20 }),
        pacing({ seq: 3, timeMs: 3000, currentMa: 20 }),
      ]),
    ).toEqual([
      ["started", 1000, 1],
      ["stopped", 2000, 2],
      ["started", 3000, 3],
    ]);
  });
});

describe("pacingRows changed, paused and stopped", () => {
  const RUNNING = pacing({ seq: 1, timeMs: 1000, currentMa: 50 });

  it.each([
    ["rate", { rateBpm: 70 }],
    ["current", { currentMa: 60 }],
    ["mode", { mode: "nonDemand" }],
    ["current back to 0", { currentMa: 0 }],
  ] as const)("DS-03 gives changed when the %s changes while on", (_name, change) => {
    expect(rowsOf([RUNNING, pacing({ seq: 2, timeMs: 2000, currentMa: 50, ...change })])).toEqual([
      ["started", 1000, 1],
      ["changed", 2000, 2],
    ]);
  });

  it("DS-03 gives paused when PAUSE is held and changed when it is released", () => {
    expect(
      rowsOf([
        RUNNING,
        pacing({ seq: 2, timeMs: 2000, currentMa: 50, paused: true }),
        pacing({ seq: 3, timeMs: 3000, currentMa: 50 }),
      ]),
    ).toEqual([
      ["started", 1000, 1],
      ["paused", 2000, 2],
      ["changed", 3000, 3],
    ]);
  });

  it("DS-03 gives changed for a rate change while paused", () => {
    expect(
      rowsOf([
        RUNNING,
        pacing({ seq: 2, timeMs: 2000, currentMa: 50, paused: true }),
        pacing({ seq: 3, timeMs: 3000, currentMa: 50, paused: true, rateBpm: 90 }),
      ]),
    ).toEqual([
      ["started", 1000, 1],
      ["paused", 2000, 2],
      ["changed", 3000, 3],
    ]);
  });

  it("DS-03 gives stopped when the pacer goes off, with the values of that entry", () => {
    const rows = pacingRows(
      foldTimeline([RUNNING, pacing({ seq: 2, timeMs: 2000, on: false, currentMa: 0 })]),
    );

    expect(rows.map((row) => row.kind)).toEqual(["started", "stopped"]);
    expect(rows[1]).toMatchObject({ kind: "stopped", rateBpm: 60, currentMa: 0, mode: "demand" });
  });

  it("DS-03 gives no row for an entry that changes nothing", () => {
    expect(
      rowsOf([
        RUNNING,
        pacing({ seq: 2, timeMs: 2000, currentMa: 50 }),
        pacing({ seq: 3, timeMs: 3000, on: false }),
        pacing({ seq: 4, timeMs: 4000, on: false, rateBpm: 100 }),
      ]),
    ).toEqual([
      ["started", 1000, 1],
      ["stopped", 3000, 3],
    ]);
  });

  it("DS-03 takes the time from the item, not from the payload", () => {
    expect(pacingRows(foldTimeline([RUNNING]))[0]?.timeMs).toBe(1000);
  });
});

describe("pacingRows set", () => {
  const START = pacing({ seq: 1, timeMs: 1000, currentMa: 50 });

  it("DS-03 suppresses set when a change follows 9.9 s later", () => {
    expect(rowsOf([START, pacing({ seq: 2, timeMs: 10_900, currentMa: 60 })], 60_000)).toEqual([
      ["started", 1000, 1],
      ["changed", 10_900, 2],
      ["set", 20_900, 2],
    ]);
  });

  it("DS-03 puts set first when a change follows exactly 10 s later", () => {
    expect(rowsOf([START, pacing({ seq: 2, timeMs: 11_000, currentMa: 60 })], 11_000)).toEqual([
      ["started", 1000, 1],
      ["set", 11_000, 1],
      ["changed", 11_000, 2],
    ]);
  });

  it("DS-03 gives set at the time of the change plus 10 s when a later change follows", () => {
    expect(rowsOf([START, pacing({ seq: 2, timeMs: 25_000, currentMa: 60 })], 25_000)).toEqual([
      ["started", 1000, 1],
      ["set", 11_000, 1],
      ["changed", 25_000, 2],
    ]);
  });

  it("DS-03 gives a trailing set only when untilMs is at least 10 s after the last change", () => {
    expect(rowsOf([START])).toEqual([["started", 1000, 1]]);
    expect(rowsOf([START], 10_999)).toEqual([["started", 1000, 1]]);
    expect(rowsOf([START], 11_000)).toEqual([
      ["started", 1000, 1],
      ["set", 11_000, 1],
    ]);
  });

  it("DS-03 does not restart the window for an entry that changes nothing", () => {
    expect(rowsOf([START, pacing({ seq: 2, timeMs: 9000, currentMa: 50 })], 11_000)).toEqual([
      ["started", 1000, 1],
      ["set", 11_000, 1],
    ]);
  });

  it("DS-03 gives set after changed with the values of the change", () => {
    const rows = pacingRows(
      foldTimeline([START, pacing({ seq: 2, timeMs: 2000, currentMa: 70, rateBpm: 90 })]),
      { untilMs: 12_000 },
    );

    expect(rows.map((row) => row.kind)).toEqual(["started", "changed", "set"]);
    expect(rows[2]).toMatchObject({ timeMs: 12_000, sourceSeq: 2, rateBpm: 90, currentMa: 70 });
  });

  it("DS-03 gives no set after paused or stopped", () => {
    expect(
      rowsOf([START, pacing({ seq: 2, timeMs: 2000, currentMa: 50, paused: true })], 99_000).map(
        ([kind]) => kind,
      ),
    ).toEqual(["started", "paused"]);
    expect(
      rowsOf([START, pacing({ seq: 2, timeMs: 2000, on: false })], 99_000).map(([kind]) => kind),
    ).toEqual(["started", "stopped"]);
  });

  it("DS-03 gives set after the release of PAUSE", () => {
    expect(
      rowsOf(
        [
          START,
          pacing({ seq: 2, timeMs: 2000, currentMa: 50, paused: true }),
          pacing({ seq: 3, timeMs: 3000, currentMa: 50 }),
        ],
        13_000,
      ).map(([kind]) => kind),
    ).toEqual(["started", "paused", "changed", "set"]);
  });

  it("DS-03 uses a delay of 10 000 ms", () => {
    expect(PACING_SET_DELAY_MS).toBe(10_000);
  });
});

describe("pacingRows of several devices", () => {
  it("DS-03 derives the rows of each device on its own and orders them by time", () => {
    const rows: readonly PacingRow[] = pacingRows(
      foldTimeline([
        pacing({ seq: 1, timeMs: 1000, currentMa: 30 }),
        pacing({ seq: 2, timeMs: 2000, currentMa: 40, deviceInstanceId: OTHER_DEVICE_INSTANCE_ID }),
        pacing({ seq: 3, timeMs: 3000, currentMa: 35 }),
        pacing({ seq: 4, timeMs: 4000, on: false, deviceInstanceId: OTHER_DEVICE_INSTANCE_ID }),
      ]),
      { untilMs: 40_000 },
    );

    expect(rows.map((row) => [row.deviceInstanceId, row.kind, row.timeMs])).toEqual([
      [TEST_DEVICE_INSTANCE_ID, "started", 1000],
      [OTHER_DEVICE_INSTANCE_ID, "started", 2000],
      [TEST_DEVICE_INSTANCE_ID, "changed", 3000],
      [OTHER_DEVICE_INSTANCE_ID, "stopped", 4000],
      [TEST_DEVICE_INSTANCE_ID, "set", 13_000],
    ]);
  });

  it("DS-03 does not let one device's change suppress the set of another", () => {
    expect(
      rowsOf(
        [
          pacing({ seq: 1, timeMs: 1000, currentMa: 30 }),
          pacing({
            seq: 2,
            timeMs: 5000,
            currentMa: 40,
            deviceInstanceId: OTHER_DEVICE_INSTANCE_ID,
          }),
        ],
        11_000,
      ).map(([kind, timeMs]) => [kind, timeMs]),
    ).toEqual([
      ["started", 1000],
      ["started", 5000],
      ["set", 11_000],
    ]);
  });

  it("DS-03 groups entries that name no device together", () => {
    const unnamed = unnamedDeviceEntry(1, 1000);

    expect(pacingRows(foldTimeline([unnamed]))).toMatchObject([
      { kind: "started", deviceInstanceId: null },
    ]);
  });

  it("DS-03 gives the same rows whatever the order of the entries", () => {
    const entries = [
      pacing({ seq: 1, timeMs: 1000, currentMa: 30 }),
      pacing({ seq: 2, timeMs: 5000, currentMa: 40 }),
      pacing({ seq: 3, timeMs: 20_000, on: false }),
    ];
    const items = foldTimeline(entries);

    expect(pacingRows([...items].reverse(), { untilMs: 30_000 })).toEqual(
      pacingRows(items, { untilMs: 30_000 }),
    );
  });

  it("DS-03 ignores items that are not pacingChanged", () => {
    expect(pacingRows(foldTimeline([entry(1, "startRun", {})]))).toEqual([]);
    expect(pacingRows([])).toEqual([]);
  });
});

describe("pacingRows of the fields MonitorC3 adds (CP-09)", () => {
  function rowsWith(entries: readonly EventLogEntry[]): readonly PacingRow[] {
    return pacingRows(foldTimeline(entries));
  }

  it("CP-09 carries OVERDRIVE and the stopped pause on the rows, and nothing for MonitorL15 values", () => {
    const rows = rowsWith([
      pacing({ seq: 1, timeMs: 1000, currentMa: 50, overdrive: true }),
      pacing({
        seq: 2,
        timeMs: 2000,
        currentMa: 50,
        overdrive: true,
        paused: true,
        pauseKind: "stopped",
      }),
      pacing({ seq: 3, timeMs: 3000, currentMa: 50 }),
    ]);

    expect(rows.map((row) => [row.kind, row.overdrive, row.pauseKind])).toEqual([
      ["started", true, undefined],
      ["paused", true, "stopped"],
      ["changed", undefined, undefined],
    ]);
  });

  it("CP-09 keeps the rows of a MonitorL15 entry as they were: no new key on the row", () => {
    const [started] = rowsWith([pacing({ seq: 1, timeMs: 1000, currentMa: 50 })]);

    expect(Object.keys(started ?? {}).sort()).toEqual([
      "currentMa",
      "deviceInstanceId",
      "kind",
      "mode",
      "rateBpm",
      "sourceSeq",
      "timeMs",
    ]);
  });

  it("CP-09 a pause that changes its kind while paused is a changed row, not a second paused row", () => {
    const rows = rowsWith([
      pacing({ seq: 1, timeMs: 1000, currentMa: 50 }),
      pacing({ seq: 2, timeMs: 2000, currentMa: 50, paused: true }),
      pacing({ seq: 3, timeMs: 3000, currentMa: 50, paused: true, pauseKind: "stopped" }),
    ]);

    expect(rows.map((row) => [row.kind, row.pauseKind])).toEqual([
      ["started", undefined],
      ["paused", undefined],
      ["changed", "stopped"],
    ]);
  });

  it("CP-09 the rate of 300 per minute and 30 per minute are rows like any other", () => {
    const rows = rowsWith([
      pacing({ seq: 1, timeMs: 1000, currentMa: 50, rateBpm: 300 }),
      pacing({ seq: 2, timeMs: 2000, currentMa: 50, rateBpm: 30 }),
    ]);

    expect(rows.map((row) => [row.kind, row.rateBpm])).toEqual([
      ["started", 300],
      ["changed", 30],
    ]);
  });
});

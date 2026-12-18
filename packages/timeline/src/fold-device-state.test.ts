import { describe, expect, it } from "vitest";

import { ChecklistSchema, DeviceInstanceIdSchema } from "@openresus/protocol";
import type {
  Checklist,
  DeviceId,
  DeviceInstanceId,
  EventLogEntry,
  EventLogEntryType,
} from "@openresus/protocol";

import { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";
import { drugTally } from "./drug-tally.js";
import { entry, shockEntry, TEST_DEVICE_INSTANCE_ID } from "./entry-fixtures.test-support.js";
import { evaluateChecklist } from "./evaluate-checklist.js";
import { deviceStateRow } from "./fold-device-state.js";
import { foldTimeline } from "./fold-timeline.js";
import { pacingRows } from "./pacing-rows.js";

import type { DeviceStateRow } from "./device-state-types.js";
import type { TimelineItem } from "./timeline-types.js";

const PREFIX = "controlPanel.debriefing.entry.";

function deviceEntry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
): EventLogEntry {
  return entry(
    seq,
    type,
    { ...payload, at: seq * 1000 },
    {
      source: "device",
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    },
  );
}

function itemOf(logEntry: EventLogEntry): TimelineItem {
  const [item] = foldTimeline([logEntry]);
  if (item === undefined) {
    throw new Error("the entry gave no item");
  }
  return item;
}

function rowOf(logEntry: EventLogEntry): DeviceStateRow {
  const row = deviceStateRow(itemOf(logEntry));
  if (row === null) {
    throw new Error("the entry gave no row");
  }
  return row;
}

const DEVICE_SOURCE = { kind: "device", deviceInstanceId: TEST_DEVICE_INSTANCE_ID } as const;

describe("deviceStateRow of device actions", () => {
  it.each([
    [true, "syncOn"],
    [false, "syncOff"],
  ] as const)("DS-01 gives the Sync row for on = %s", (on, name) => {
    expect(rowOf(deviceEntry(3, "syncChanged", { on }))).toEqual({
      kind: "syncChanged",
      labelKey: `${PREFIX}${name}`,
      params: {},
      paramLabelKeys: {},
      source: DEVICE_SOURCE,
      sourceLabel: null,
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      timeMs: 3000,
      seq: 3,
    });
  });

  it("DS-01 gives the analysis row", () => {
    expect(rowOf(deviceEntry(4, "analysisStarted", {}))).toMatchObject({
      kind: "analysisStarted",
      labelKey: `${PREFIX}analysisStarted`,
      params: {},
      source: DEVICE_SOURCE,
      sourceLabel: null,
    });
  });

  it("DS-01 gives the NIBP row with the three values", () => {
    expect(
      rowOf(deviceEntry(5, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 })),
    ).toMatchObject({
      kind: "nibpMeasured",
      labelKey: `${PREFIX}nibpMeasured`,
      params: { systolic: 120, diastolic: 80, mean: 93 },
      source: DEVICE_SOURCE,
    });
  });

  it.each([
    ["weakPulse", "nibpFailureWeakPulse"],
    ["motion", "nibpFailureMotion"],
    ["timeOut", "nibpFailureTimeOut"],
    ["overpressure", "nibpFailureOverpressure"],
    ["airLeak", "nibpFailureAirLeak"],
  ] as const)("DS-01 gives the NIBP failure row for the kind %s", (kind, name) => {
    expect(rowOf(deviceEntry(6, "nibpFailed", { kind }))).toMatchObject({
      kind: "nibpFailed",
      labelKey: `${PREFIX}nibpFailed`,
      params: {},
      paramLabelKeys: { kind: `${PREFIX}${name}` },
      source: DEVICE_SOURCE,
    });
  });
});

describe("deviceStateRow of capture", () => {
  function captureEntry(captured: boolean, mechanical: boolean): EventLogEntry {
    return entry(
      7,
      "pacingCaptureChanged",
      { deviceInstanceId: TEST_DEVICE_INSTANCE_ID, captured, mechanical },
      { source: "server" },
    );
  }

  it.each([
    [true, true, "pacingCaptureMechanical"],
    [true, false, "pacingCaptureElectrical"],
    [false, false, "pacingCaptureLost"],
  ] as const)(
    "DS-02 gives the capture row for captured = %s and mechanical = %s",
    (captured, mechanical, name) => {
      expect(rowOf(captureEntry(captured, mechanical))).toEqual({
        kind: "pacingCaptureChanged",
        labelKey: `${PREFIX}${name}`,
        params: {},
        paramLabelKeys: {},
        source: { kind: "server" },
        sourceLabel: "patient",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        timeMs: 7000,
        seq: 7,
      });
    },
  );
});

describe("deviceStateRow of pacing rows", () => {
  function derivedRows(): readonly DeviceStateRow[] {
    const items = foldTimeline([
      deviceEntry(1, "pacingChanged", {
        on: true,
        rateBpm: 80,
        currentMa: 40,
        mode: "nonDemand",
        paused: false,
      }),
      deviceEntry(2, "pacingChanged", {
        on: true,
        rateBpm: 80,
        currentMa: 40,
        mode: "nonDemand",
        paused: true,
      }),
      deviceEntry(3, "pacingChanged", {
        on: true,
        rateBpm: 90,
        currentMa: 40,
        mode: "demand",
        paused: false,
      }),
      deviceEntry(30, "pacingChanged", {
        on: false,
        rateBpm: 90,
        currentMa: 40,
        mode: "demand",
        paused: false,
      }),
    ]);
    return pacingRows(items, { untilMs: 100_000 }).map((row) => {
      const state = deviceStateRow(row);
      if (state === null) {
        throw new Error("a pacing row gave no row");
      }
      return state;
    });
  }

  it("DS-03 gives the label, the values and the device source of every pacing event", () => {
    expect(derivedRows()).toEqual([
      {
        kind: "pacingStarted",
        labelKey: `${PREFIX}pacingStarted`,
        params: { rate: 80, current: 40 },
        paramLabelKeys: { mode: `${PREFIX}pacingModeNonDemand` },
        source: DEVICE_SOURCE,
        sourceLabel: null,
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        timeMs: 1000,
        seq: 1,
      },
      expect.objectContaining({ kind: "pacingPaused", labelKey: `${PREFIX}pacingPaused`, seq: 2 }),
      expect.objectContaining({
        kind: "pacingChanged",
        labelKey: `${PREFIX}pacingChanged`,
        params: { rate: 90, current: 40 },
        paramLabelKeys: { mode: `${PREFIX}pacingModeDemand` },
        seq: 3,
      }),
      expect.objectContaining({
        kind: "pacingSet",
        labelKey: `${PREFIX}pacingSet`,
        timeMs: 13_000,
        seq: 3,
      }),
      {
        kind: "pacingStopped",
        labelKey: `${PREFIX}pacingStopped`,
        params: {},
        paramLabelKeys: {},
        source: DEVICE_SOURCE,
        sourceLabel: null,
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        timeMs: 30_000,
        seq: 30,
      },
    ]);
  });

  it("DS-03 gives no row for a pacingChanged item itself, its rows come from pacingRows", () => {
    const item = itemOf(
      deviceEntry(1, "pacingChanged", {
        on: true,
        rateBpm: 60,
        currentMa: 10,
        mode: "demand",
        paused: false,
      }),
    );

    expect(deviceStateRow(item)).toBeNull();
  });
});

/** A log with shocks, a recorded drug, a CPR flag and an `eventMarked` entry, with and without the new rows. */
const BASE_ENTRIES: readonly EventLogEntry[] = [
  entry(1, "startRun", {}),
  entry(2, "setFlags", { flags: { cprInProgress: true } }),
  shockEntry(3),
  entry(4, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" }),
  deviceEntry(5, "eventMarked", { eventKey: "analysis.started" }),
];

/** A checklist whose criteria are ticked by the entries of {@link BASE_ENTRIES}. */
const MATCHER_CHECKLIST: Checklist = ChecklistSchema.parse({
  id: "scenario:test:v1",
  version: 1,
  title: { en: "Test" },
  categories: [{ id: "circulation", label: { en: "Circulation" } }],
  items: [
    {
      id: "cpr-started",
      category: "circulation",
      label: { en: "CPR started" },
      matcher: { entryType: "setFlags", payloadEquals: { "flags.cprInProgress": true } },
    },
    {
      id: "defibrillation",
      category: "circulation",
      label: { en: "Defibrillation" },
      matcher: { entryType: "defibrillate" },
    },
    {
      id: "adrenaline",
      category: "circulation",
      label: { en: "Adrenaline" },
      matcher: { entryType: "recordEvent", catalogueItemIds: ["adrenaline"] },
    },
  ],
});

const ROW_ENTRIES: readonly EventLogEntry[] = [
  deviceEntry(10, "syncChanged", { on: true }),
  deviceEntry(11, "analysisStarted", {}),
  deviceEntry(12, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 }),
  deviceEntry(13, "nibpFailed", { kind: "motion" }),
  deviceEntry(14, "pacingChanged", {
    on: true,
    rateBpm: 60,
    currentMa: 20,
    mode: "demand",
    paused: false,
  }),
  entry(
    15,
    "pacingCaptureChanged",
    { deviceInstanceId: TEST_DEVICE_INSTANCE_ID, captured: true, mechanical: true },
    { source: "server" },
  ),
];

describe("device-state rows and the rest of the record", () => {
  it("DS-04 gives no row to an item of any other type", () => {
    const rows = foldTimeline(BASE_ENTRIES).map((item) => deviceStateRow(item));

    expect(rows).toEqual([null, null, null, null, null]);
  });

  it("DS-04 shows an eventMarked entry as an item of the device", () => {
    const marked = foldTimeline(BASE_ENTRIES).find((item) => item.entry.type === "eventMarked");
    if (marked === undefined) {
      throw new Error("the log has no eventMarked item");
    }

    expect(marked).toMatchObject({ seq: 5, source: DEVICE_SOURCE, record: null, retracted: false });
    expect(deviceStateRow(marked)).toBeNull();
  });

  it("DS-01 leaves the fold unchanged: every row entry is an item of the device source", () => {
    const items = foldTimeline(ROW_ENTRIES);

    expect(items.map((item) => [item.seq, item.source.kind, item.record])).toEqual([
      [10, "device", null],
      [11, "device", null],
      [12, "device", null],
      [13, "device", null],
      [14, "device", null],
      [15, "server", null],
    ]);
    expect(items.map((item) => item.entry)).toEqual(ROW_ENTRIES);
  });

  it("DS-04 leaves the drug tally unchanged with the rows present", () => {
    const without = drugTally(foldTimeline(BASE_ENTRIES), BUILTIN_EVENT_CATALOGUE);
    const withRows = drugTally(
      foldTimeline([...BASE_ENTRIES, ...ROW_ENTRIES]),
      BUILTIN_EVENT_CATALOGUE,
    );

    expect(withRows).toEqual(without);
    expect(withRows.find((row) => row.catalogueItemId === "adrenaline")?.count).toBe(1);
  });

  it("DS-04 evaluates a checklist unchanged with the rows present", () => {
    const without = evaluateChecklist(MATCHER_CHECKLIST, foldTimeline(BASE_ENTRIES));
    const withRows = evaluateChecklist(
      MATCHER_CHECKLIST,
      foldTimeline([...BASE_ENTRIES, ...ROW_ENTRIES]),
    );

    expect(withRows).toEqual(without);
    expect(withRows.map((evaluation) => evaluation.state)).toEqual(["met", "met", "met"]);
  });

  it("DS-01 gives a row to exactly the device-state entry types", () => {
    const withRow: EventLogEntryType[] = foldTimeline([...BASE_ENTRIES, ...ROW_ENTRIES])
      .filter((item) => deviceStateRow(item) !== null)
      .map((item) => item.entry.type);

    expect(withRow).toEqual([
      "syncChanged",
      "analysisStarted",
      "nibpMeasured",
      "nibpFailed",
      "pacingCaptureChanged",
    ]);
  });
});

describe("deviceStateRow of the fields MonitorC3 adds (CP-09)", () => {
  it.each(["sync", "autoSync"] as const)("CP-09 gives the Sync row the mode %s", (mode) => {
    expect(rowOf(deviceEntry(3, "syncChanged", { on: true, mode }))).toMatchObject({
      kind: "syncChanged",
      labelKey: `${PREFIX}syncOn`,
      syncMode: mode,
    });
  });

  it("CP-09 leaves the sync mode out when the entry states none, and for Sync off", () => {
    expect(rowOf(deviceEntry(3, "syncChanged", { on: true }))).not.toHaveProperty("syncMode");
    expect(rowOf(deviceEntry(3, "syncChanged", { on: false }))).not.toHaveProperty("syncMode");
    expect(
      rowOf(deviceEntry(3, "syncChanged", { on: false, mode: "autoSync" })),
    ).not.toHaveProperty("syncMode");
  });

  it("CP-09 keeps the row of a MonitorL15 entry as it was, with no model and no extra field", () => {
    const row = rowOf(deviceEntry(3, "syncChanged", { on: true }));

    expect(Object.keys(row).sort()).toEqual([
      "deviceInstanceId",
      "kind",
      "labelKey",
      "paramLabelKeys",
      "params",
      "seq",
      "source",
      "sourceLabel",
      "timeMs",
    ]);
  });

  const MODELS = new Map<DeviceInstanceId, DeviceId>([
    [DeviceInstanceIdSchema.parse(TEST_DEVICE_INSTANCE_ID), "monitor-c3"],
  ]);

  it.each([
    ["Sync", deviceEntry(3, "syncChanged", { on: true, mode: "autoSync" })],
    ["analysis", deviceEntry(4, "analysisStarted", {})],
    ["NIBP result", deviceEntry(5, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 })],
    ["NIBP failure", deviceEntry(6, "nibpFailed", { kind: "motion" })],
    [
      "capture",
      entry(
        7,
        "pacingCaptureChanged",
        { deviceInstanceId: TEST_DEVICE_INSTANCE_ID, captured: true, mechanical: true },
        { source: "server" },
      ),
    ],
  ])("CP-09 names the model of the reporting device in the %s row", (_label, logEntry) => {
    const row = deviceStateRow(itemOf(logEntry), { deviceModels: MODELS });

    expect(row?.deviceId).toBe("monitor-c3");
    expect(row).toEqual({ ...rowOf(logEntry), deviceId: "monitor-c3" });
  });

  it("CP-09 names no model for an instance the context does not know, or without a context", () => {
    const item = itemOf(deviceEntry(3, "syncChanged", { on: true }));

    expect(deviceStateRow(item, { deviceModels: new Map() })).not.toHaveProperty("deviceId");
    expect(deviceStateRow(item, {})).not.toHaveProperty("deviceId");
    expect(deviceStateRow(item)).not.toHaveProperty("deviceId");
  });

  it("CP-09 names no model for a row that names no instance", () => {
    const unnamed = entry(3, "syncChanged", { on: true, at: 3000 }, { source: "device" });

    expect(deviceStateRow(itemOf(unnamed), { deviceModels: MODELS })).not.toHaveProperty(
      "deviceId",
    );
  });

  it("CP-09 two models in one run give rows that tell them apart", () => {
    const otherInstance = "9d4e7c52-1f3b-4c1e-8a6d-3b5f2e8c7a90";
    const models = new Map<DeviceInstanceId, DeviceId>([
      [DeviceInstanceIdSchema.parse(TEST_DEVICE_INSTANCE_ID), "monitor-l15"],
      [DeviceInstanceIdSchema.parse(otherInstance), "monitor-c3"],
    ]);
    const first = entry(
      3,
      "analysisStarted",
      { at: 3000 },
      {
        source: "device",
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      },
    );
    const second = entry(
      4,
      "analysisStarted",
      { at: 4000 },
      {
        source: "device",
        deviceInstanceId: otherInstance,
      },
    );

    const rows = foldTimeline([first, second]).map((item) =>
      deviceStateRow(item, { deviceModels: models }),
    );

    expect(rows.map((row) => row?.deviceId)).toEqual(["monitor-l15", "monitor-c3"]);
  });

  function pacingEntry(seq: number, fields: Readonly<Record<string, unknown>>): EventLogEntry {
    return deviceEntry(seq, "pacingChanged", {
      on: true,
      rateBpm: 150,
      currentMa: 60,
      mode: "demand",
      paused: false,
      ...fields,
    });
  }

  function pacingRowsOf(entries: readonly EventLogEntry[]): readonly DeviceStateRow[] {
    return pacingRows(foldTimeline(entries)).flatMap((row) => deviceStateRow(row) ?? []);
  }

  it("CP-09 shows OVERDRIVE on the pacing row", () => {
    const [started] = pacingRowsOf([pacingEntry(1, { overdrive: true })]);

    expect(started).toMatchObject({ kind: "pacingStarted", overdrive: true });
    expect(started).not.toHaveProperty("pauseKind");
  });

  it("CP-09 shows the stopped pause on the paused row and a change of the pause kind as a change", () => {
    const rows = pacingRowsOf([
      pacingEntry(1, {}),
      pacingEntry(2, { paused: true, pauseKind: "stopped" }),
      pacingEntry(3, { paused: true, pauseKind: "quarterRate" }),
    ]);

    expect(rows.map((row) => [row.kind, row.pauseKind])).toEqual([
      ["pacingStarted", undefined],
      ["pacingPaused", "stopped"],
      ["pacingChanged", undefined],
    ]);
  });

  it("CP-09 gives a row when OVERDRIVE is switched on or off and none when nothing changed", () => {
    const rows = pacingRowsOf([
      pacingEntry(1, {}),
      pacingEntry(2, {}),
      pacingEntry(3, { overdrive: true }),
      pacingEntry(4, { overdrive: true }),
      pacingEntry(5, { overdrive: false }),
    ]);

    expect(rows.map((row) => [row.kind, row.seq, row.overdrive])).toEqual([
      ["pacingStarted", 1, undefined],
      ["pacingChanged", 3, true],
      ["pacingChanged", 5, undefined],
    ]);
  });

  it("CP-09 ignores a pause kind while the pacer is not paused", () => {
    const rows = pacingRowsOf([pacingEntry(1, {}), pacingEntry(2, { pauseKind: "stopped" })]);

    expect(rows.map((row) => row.kind)).toEqual(["pacingStarted"]);
  });

  it("CP-09 names the model in a pacing row", () => {
    const [row] = pacingRows(foldTimeline([pacingEntry(1, {})])).flatMap(
      (pacingRow) => deviceStateRow(pacingRow, { deviceModels: MODELS }) ?? [],
    );

    expect(row?.deviceId).toBe("monitor-c3");
  });
});

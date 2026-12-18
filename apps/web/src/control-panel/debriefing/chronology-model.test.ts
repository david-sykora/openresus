import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, SessionDeviceSchema } from "@openresus/protocol";
import type { DeviceId, DeviceInstanceId, EventLogEntry } from "@openresus/protocol";
import { BUILTIN_EVENT_CATALOGUE, drugTally, pacingRows } from "@openresus/timeline";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import { chronologyRows, samePacingRows } from "./chronology-model.js";
import { STARTED_MS, contextOf, logEntry, modelOf } from "./debriefing-model.test-support.js";

import type { ChronologyRow } from "./chronology-model.js";

const LOG: readonly EventLogEntry[] = [
  logEntry(1, "startRun", {}, STARTED_MS),
  logEntry(2, "setFlags", { flags: { cprInProgress: true } }, 20_000),
  logEntry(3, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg" }, 40_000),
  logEntry(4, "markCriterion", { criterionId: "head-tilt", mark: "met" }, 30_000),
  logEntry(
    5,
    "defibrillate",
    { energyJ: 200, synchronized: false, shockNumber: 1, at: 50_000 },
    50_000,
    "device",
  ),
  logEntry(6, "setCategoryNote", { categoryId: "airway", text: "Late" }, 55_000),
  logEntry(7, "setRhythm", { rhythmId: "vf" }, 60_000),
];

function rowsOf(
  entries: readonly EventLogEntry[],
  onlyAssessment = false,
): readonly ChronologyRow[] {
  const fixture = modelOf(entries);
  return chronologyRows({ context: contextOf(), ...fixture, onlyAssessment });
}

function row(rows: readonly ChronologyRow[], seq: number): ChronologyRow {
  const found = rows.find((candidate) => candidate.seq === seq);
  if (found === undefined) {
    throw new Error(`no row ${String(seq)}`);
  }
  return found;
}

describe("chronologyRows", () => {
  it("DB-04 has a row for every folded item in effective-time order and none for a category note", () => {
    const rows = rowsOf(LOG);
    expect(rows.map((candidate) => candidate.seq)).toEqual([1, 2, 4, 3, 5, 7]);
    expect(rows.map((candidate) => candidate.timeText)).toEqual([
      "0:00",
      "0:10",
      "0:20",
      "0:30",
      "0:40",
      "0:50",
    ]);
  });

  it("DB-04 writes each entry as one translated line and makes only manual entries bold", () => {
    const rows = rowsOf(LOG);
    expect(rows.map((candidate) => candidate.text)).toEqual([
      "Run started",
      "CPR started",
      "Head tilt: met",
      "Adrenaline 1 mg",
      "Shock 1 · 200 J",
      "Rhythm: Ventricular fibrillation",
    ]);
    expect(rows.filter((candidate) => candidate.manual).map((candidate) => candidate.seq)).toEqual([
      3,
    ]);
    expect(rows.map((candidate) => candidate.kind)).toEqual([
      "other",
      "other",
      "mark",
      "manual",
      "other",
      "other",
    ]);
  });

  it("DB-04 tags an entry with the letters of the categories it is evidence for, else with its source", () => {
    const rows = rowsOf([
      ...LOG,
      logEntry(8, "setAttachment", { attachment: "pads", value: true }, 65_000),
    ]);
    expect(row(rows, 2)).toMatchObject({ tag: "C", tagKind: "letters" });
    expect(row(rows, 3)).toMatchObject({ tag: "C", tagKind: "letters" });
    expect(row(rows, 5)).toMatchObject({ tag: "C", tagKind: "letters" });
    expect(row(rows, 4)).toMatchObject({ tag: "A", tagKind: "letters", criterionId: "head-tilt" });
    expect(row(rows, 7)).toMatchObject({ tag: "instructor", tagKind: "source" });
    expect(row(rows, 1)).toMatchObject({ tag: "instructor", tagKind: "source" });
  });

  it("DB-04 names the source of a device entry by the device, of a manual entry as an entry and of the server", () => {
    const entries = [
      logEntry(1, "powerChanged", { on: true, at: 20_000 }, 20_000, "device"),
      logEntry(2, "recordEvent", { text: "Note" }, 21_000),
      logEntry(3, "sessionStarted", {}, 22_000, "server"),
    ];
    const named = SessionDeviceSchema.parse({
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      connected: true,
      label: "Ward 3",
      setupProfileId: null,
    });
    const rows = chronologyRows({
      context: { ...contextOf(), devices: [named] },
      ...modelOf(entries),
      onlyAssessment: false,
    });
    expect(row(rows, 2).tag).toBe("entry");
    expect(row(rows, 3).tag).toBe("server");
    expect(row(rows, 1).tag).toBe("device");
  });

  it("DB-04 'Only A–E' keeps the entries that are evidence of a criterion and the marks", () => {
    const rows = rowsOf(LOG, true);
    expect(rows.map((candidate) => candidate.seq)).toEqual([2, 4, 3, 5]);
  });

  it("DB-04 'Only A–E' keeps a mark that was taken back, struck through", () => {
    const rows = rowsOf([...LOG, logEntry(8, "retractEvent", { targetSeq: 4 }, 70_000)], true);
    expect(row(rows, 4)).toMatchObject({ retracted: true, kind: "mark" });
  });

  it("DB-04 flags a retracted and an edited entry and lists the notes on an entry", () => {
    const rows = rowsOf([
      ...LOG,
      logEntry(8, "amendEvent", { targetSeq: 3, doseText: "0,5 mg" }, 70_000),
      logEntry(9, "annotateEvent", { targetSeq: 3, text: "Given late" }, 71_000),
      logEntry(10, "annotateEvent", { targetSeq: 5, text: "Second try" }, 72_000),
      logEntry(11, "recordEvent", { catalogueItemId: "lidocaine" }, 73_000),
      logEntry(12, "retractEvent", { targetSeq: 11 }, 74_000),
    ]);
    expect(row(rows, 3)).toMatchObject({
      edited: true,
      retracted: false,
      text: "Adrenaline 0,5 mg",
      annotations: ["Given late"],
    });
    expect(row(rows, 5).annotations).toEqual(["Second try"]);
    expect(row(rows, 11)).toMatchObject({ retracted: true, edited: false });
  });

  it("DB-04 shows an entry from preparation with the preparation word", () => {
    const rows = rowsOf([logEntry(1, "recordEvent", { text: "Before" }, 4000)]);
    expect(rows[0]?.timeText).toBe("preparation");
  });

  it("DB-04 'Only A–E' keeps a mark whose criterion the checklist does not know", () => {
    const entries = [
      logEntry(1, "markCriterion", { criterionId: "unknown-criterion", mark: "met" }, 20_000),
    ];
    const rows = chronologyRows({
      context: contextOf(),
      ...modelOf(entries),
      onlyAssessment: true,
    });
    expect(rows.map((candidate) => candidate.seq)).toEqual([1]);
  });
});

/** The device of the device-state tests; a label gives it a name. */
const DEVICE_ID = TEST_DEVICE_INSTANCE_ID;
const NAMED = SessionDeviceSchema.parse({
  deviceInstanceId: DEVICE_ID,
  deviceId: "monitor-l15",
  connected: true,
  label: "Ward 3",
  setupProfileId: null,
});

function deviceEntry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  at: number,
): EventLogEntry {
  return logEntry(seq, type, { ...payload, at }, at, "device", DEVICE_ID);
}

/** The fields of a `pacingChanged` entry that a test sets; the rest is 70/min, demand, not paused. */
interface PacingState {
  readonly on: boolean;
  readonly currentMa: number;
  readonly mode?: "demand" | "nonDemand";
  readonly paused?: boolean;
}

function pacing(seq: number, at: number, state: PacingState): EventLogEntry {
  return deviceEntry(
    seq,
    "pacingChanged",
    { rateBpm: 70, mode: "demand", paused: false, ...state },
    at,
  );
}

/** The rows of a log with the device named, in the language of `locale`, read up to `untilMs`. */
function stateRows(
  entries: readonly EventLogEntry[],
  locale: "en" | "cs" = "en",
  untilMs?: number,
): readonly ChronologyRow[] {
  const fixture = modelOf(entries);
  return chronologyRows({
    context: { ...contextOf(locale), devices: [NAMED] },
    ...fixture,
    pacing: pacingRows(fixture.items, untilMs === undefined ? {} : { untilMs }),
    onlyAssessment: false,
  });
}

const LINES = (rows: readonly ChronologyRow[]): readonly string[] =>
  rows.map((candidate) => `${candidate.text} | ${candidate.tag}`);

describe("chronologyRows device-state rows", () => {
  it("NX-03 shows Sync, analysis and NIBP rows with the name of the device as source, in Czech", () => {
    const rows = stateRows(
      [
        deviceEntry(1, "syncChanged", { on: true }, 20_000),
        deviceEntry(2, "analysisStarted", {}, 21_000),
        deviceEntry(3, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 }, 22_000),
        deviceEntry(4, "nibpFailed", { kind: "weakPulse" }, 23_000),
        deviceEntry(5, "syncChanged", { on: false }, 24_000),
      ],
      "cs",
    );

    expect(LINES(rows)).toEqual([
      "Sync zapnut | Ward 3",
      "Analýza zahájena | Ward 3",
      "NIBP 120/80 (93) | Ward 3",
      "NIBP selhalo: Slabý pulz | Ward 3",
      "Sync vypnut | Ward 3",
    ]);
  });

  it("NX-03 writes every NIBP failure kind in English", () => {
    const kinds = ["weakPulse", "motion", "timeOut", "overpressure", "airLeak"];
    const rows = stateRows(
      kinds.map((kind, index) => deviceEntry(index + 1, "nibpFailed", { kind }, 20_000 + index)),
    );

    expect(rows.map((candidate) => candidate.text)).toEqual([
      "NIBP failed: Weak pulse",
      "NIBP failed: Motion",
      "NIBP failed: Time out",
      "NIBP failed: Overpressure",
      "NIBP failed: Air leak",
    ]);
  });

  it("NX-03 shows a capture row with the source patient, not the server, and names it in Czech", () => {
    const capture = (seq: number, captured: boolean, mechanical: boolean): EventLogEntry =>
      logEntry(
        seq,
        "pacingCaptureChanged",
        { deviceInstanceId: DEVICE_ID, captured, mechanical },
        20_000 + seq * 1000,
        "server",
      );

    expect(
      LINES(
        stateRows(
          [capture(1, true, false), capture(2, true, true), capture(3, false, false)],
          "cs",
        ),
      ),
    ).toEqual([
      "Zachycení elektrické | pacient",
      "Zachycení mechanické | pacient",
      "Zachycení ztraceno | pacient",
    ]);
    expect(stateRows([capture(1, true, false)])[0]?.tag).toBe("patient");
  });

  it("NX-03 replaces the raw pacingChanged entries by the derived pacing rows of the device", () => {
    const rows = stateRows([
      pacing(1, 20_000, { on: true, currentMa: 80 }),
      pacing(2, 40_000, { on: true, currentMa: 90, mode: "nonDemand" }),
      pacing(3, 60_000, { on: true, currentMa: 90, mode: "nonDemand", paused: true }),
      pacing(4, 80_000, { on: false, currentMa: 90 }),
    ]);

    expect(LINES(rows)).toEqual([
      "Pacing started · Demand · 70/min · 80 mA | Ward 3",
      "Pacing set · Demand · 70/min · 80 mA | Ward 3",
      "Pacing changed · Non-Demand · 70/min · 90 mA | Ward 3",
      "Pacing set · Non-Demand · 70/min · 90 mA | Ward 3",
      "Pacing paused · Non-Demand · 70/min · 90 mA | Ward 3",
      "Pacing stopped | Ward 3",
    ]);
    expect(rows.every((candidate) => candidate.kind === "other" && !candidate.manual)).toBe(true);
  });

  it("NX-03 gives a pacing row that is not a row of its own no rows: PACER on at 0 mA writes nothing", () => {
    expect(stateRows([pacing(1, 20_000, { on: true, currentMa: 0 })])).toEqual([]);
  });

  it("NX-03 adds the closing pacing set row only when the record is read 10 s after the last change", () => {
    const log = [pacing(1, 20_000, { on: true, currentMa: 80 })];

    expect(stateRows(log, "en", 29_999).map((candidate) => candidate.text)).toEqual([
      "Pacing started · Demand · 70/min · 80 mA",
    ]);
    expect(stateRows(log, "en", 30_000).map((candidate) => candidate.timeText)).toEqual([
      "0:10",
      "0:20",
    ]);
  });

  it("NX-03 gives the rows of one entry different keys and keeps every row key unique", () => {
    const rows = stateRows([pacing(1, 20_000, { on: true, currentMa: 80 })], "en", 40_000);

    expect(rows.map((candidate) => [candidate.seq, candidate.key])).toEqual([
      [1, "1-started"],
      [1, "1-set"],
    ]);
  });

  it("NX-03 orders pacing rows among the other entries by their effective time", () => {
    const rows = stateRows(
      [
        pacing(1, 20_000, { on: true, currentMa: 80 }),
        deviceEntry(2, "syncChanged", { on: true }, 25_000),
        logEntry(3, "setRhythm", { rhythmId: "vf" }, 35_000),
      ],
      "en",
      60_000,
    );

    expect(rows.map((candidate) => candidate.text)).toEqual([
      "Pacing started · Demand · 70/min · 80 mA",
      "Sync on",
      "Pacing set · Demand · 70/min · 80 mA",
      "Rhythm: Ventricular fibrillation",
    ]);
  });

  it("NX-03 keeps a note on a pacing entry on its derived row, but not on the closing set row", () => {
    const rows = stateRows(
      [
        pacing(1, 20_000, { on: true, currentMa: 80 }),
        logEntry(2, "annotateEvent", { targetSeq: 1, text: "Test" }, 26_000),
      ],
      "en",
      40_000,
    );

    expect(rows.map((candidate) => [candidate.retracted, candidate.annotations])).toEqual([
      [false, ["Test"]],
      [false, []],
    ]);
  });

  it("NX-03 'Only A–E' leaves out the device-state rows", () => {
    const fixture = modelOf([
      deviceEntry(1, "syncChanged", { on: true }, 20_000),
      pacing(2, 21_000, { on: true, currentMa: 80 }),
      logEntry(3, "setFlags", { flags: { cprInProgress: true } }, 22_000),
    ]);
    const rows = chronologyRows({
      context: contextOf(),
      ...fixture,
      pacing: pacingRows(fixture.items),
      onlyAssessment: true,
    });

    expect(rows.map((candidate) => candidate.seq)).toEqual([3]);
  });

  it("NX-03 device-state rows never count in the drug tally", () => {
    const { items } = modelOf([
      deviceEntry(1, "syncChanged", { on: true }, 20_000),
      deviceEntry(2, "analysisStarted", {}, 21_000),
      deviceEntry(3, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 }, 22_000),
      deviceEntry(4, "nibpFailed", { kind: "motion" }, 23_000),
      pacing(5, 24_000, { on: true, currentMa: 80 }),
    ]);

    expect(drugTally(items, BUILTIN_EVENT_CATALOGUE).every((row) => row.count === 0)).toBe(true);
  });
});

/** The second device of the model-details tests: a MonitorC3. */
const C3_DEVICE_ID = DeviceInstanceIdSchema.parse("523e4567-e89b-82d3-a456-426614174099");

function c3Entry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  at: number,
): EventLogEntry {
  return logEntry(seq, type, { ...payload, at }, at, "device", C3_DEVICE_ID);
}

/** The rows of a log with the models of the devices known, as the Debriefing builds them. */
function modelRows(
  entries: readonly EventLogEntry[],
  models: ReadonlyMap<DeviceInstanceId, DeviceId>,
  locale: "en" | "cs" = "en",
): readonly ChronologyRow[] {
  const fixture = modelOf(entries);
  return chronologyRows({
    context: {
      ...contextOf(locale),
      deviceModels: models,
      modelNameOf: (deviceId) => (deviceId === "monitor-c3" ? "MonitorC3" : "MonitorL15"),
    },
    ...fixture,
    pacing: pacingRows(fixture.items, {}),
    onlyAssessment: false,
  });
}

const BOTH_MODELS: ReadonlyMap<DeviceInstanceId, DeviceId> = new Map([
  [DEVICE_ID, "monitor-l15"],
  [C3_DEVICE_ID, "monitor-c3"],
]);

describe("chronologyRows with the details of MonitorC3", () => {
  it("CC-14 writes Auto Sync, OVERDRIVE and the stopped pause into the device-state rows", () => {
    const rows = modelRows(
      [
        c3Entry(1, "syncChanged", { on: true, mode: "autoSync" }, 20_000),
        c3Entry(2, "syncChanged", { on: true, mode: "sync" }, 21_000),
        c3Entry(
          3,
          "pacingChanged",
          { on: true, rateBpm: 120, currentMa: 60, mode: "demand", paused: false, overdrive: true },
          22_000,
        ),
        c3Entry(
          4,
          "pacingChanged",
          {
            on: true,
            rateBpm: 120,
            currentMa: 60,
            mode: "demand",
            paused: true,
            pauseKind: "stopped",
            overdrive: true,
          },
          40_000,
        ),
      ],
      new Map([[C3_DEVICE_ID, "monitor-c3"]]),
    );

    expect(rows.map((candidate) => candidate.text)).toEqual([
      "Auto Sync on",
      "Sync on",
      "Pacing started · OVERDRIVE · 120/min · 60 mA",
      "Pacing set · OVERDRIVE · 120/min · 60 mA",
      "Pacing paused · stopped · OVERDRIVE · 120/min · 60 mA",
    ]);
  });

  it("CC-14 names the model of the reporting device only when the run has rows of more than one model", () => {
    const rows = modelRows(
      [
        deviceEntry(1, "syncChanged", { on: true }, 20_000),
        c3Entry(2, "syncChanged", { on: true, mode: "autoSync" }, 21_000),
        c3Entry(3, "analysisStarted", {}, 22_000),
      ],
      BOTH_MODELS,
    );

    expect(rows.map((candidate) => candidate.text)).toEqual([
      "Sync on · MonitorL15",
      "Auto Sync on · MonitorC3",
      "Analysis started · MonitorC3",
    ]);
  });

  it("CC-14 names no model while the run has rows of one model", () => {
    const rows = modelRows(
      [
        deviceEntry(1, "syncChanged", { on: true }, 20_000),
        deviceEntry(2, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 }, 21_000),
      ],
      BOTH_MODELS,
    );

    expect(rows.map((candidate) => candidate.text)).toEqual(["Sync on", "NIBP 120/80 (93)"]);
  });

  it("CC-14 names no model for a row whose device the page does not know (OQ-826)", () => {
    const rows = modelRows(
      [
        deviceEntry(1, "syncChanged", { on: true }, 20_000),
        c3Entry(2, "syncChanged", { on: true, mode: "sync" }, 21_000),
        c3Entry(3, "analysisStarted", {}, 22_000),
      ],
      new Map([[DEVICE_ID, "monitor-l15"]]),
    );

    expect(rows.map((candidate) => candidate.text)).toEqual([
      "Sync on",
      "Sync on",
      "Analysis started",
    ]);
  });

  it("CC-14 names the model of a pacing row with the same rule, in Czech", () => {
    const rows = modelRows(
      [
        pacing(1, 20_000, { on: true, currentMa: 80 }),
        c3Entry(
          2,
          "pacingChanged",
          { on: true, rateBpm: 90, currentMa: 50, mode: "nonDemand", paused: false },
          21_000,
        ),
      ],
      BOTH_MODELS,
      "cs",
    );

    expect(rows[0]?.text).toBe("Stimulace zahájena · Na vyžádání · 70/min · 80 mA · MonitorL15");
    expect(rows[1]?.text).toBe("Stimulace zahájena · Fixní · 90/min · 50 mA · MonitorC3");
  });
});

describe("samePacingRows", () => {
  const rows = pacingRows(modelOf([pacing(1, 20_000, { on: true, currentMa: 80 })]).items, {
    untilMs: 40_000,
  });

  it("NX-03 tells equal lists from different ones", () => {
    expect(samePacingRows(rows, [...rows])).toBe(true);
    expect(samePacingRows(rows, rows.slice(0, 1))).toBe(false);
    const [first, second] = rows;
    if (first === undefined || second === undefined) {
      throw new Error("the log gives two pacing rows");
    }
    expect(samePacingRows(rows, [first, { ...second, timeMs: 31_000 }])).toBe(false);
    expect(samePacingRows([], [])).toBe(true);
  });
});

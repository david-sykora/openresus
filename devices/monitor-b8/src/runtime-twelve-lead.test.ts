import { afterEach, describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/device-sdk";
import { recordIdFrom } from "@openresus/device-sdk/twelve-lead";
import {
  DeviceInstanceIdSchema,
  TwelveLeadAcquiredPayloadSchema,
  monitorB8FactoryProfile,
} from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { patientWith } from "./monitoring/patient.test-support.js";
import { createMonitorB8Runtime } from "./runtime.js";
import {
  L12_ANALYSIS_MS,
  L12_COLLECT_MS,
  L12_RNG_LABEL,
} from "./twelve-lead/twelve-lead-constants.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorB8Runtime } from "./runtime.js";

const runtimes: MonitorB8Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

const SETUP = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
} as const;

/** A running device and the host behind it. */
interface Started {
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
}

/** A running device with the 10-wire cable on its patient, switched on, with the 12-lead view open. */
function start(): Started {
  const host = createTestHost(SETUP);
  host.setPatient(patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }));
  const runtime = createMonitorB8Runtime(host.context, { wallClock: host.wallClock });
  runtimes.push(runtime);
  runtime.send({ type: "press.power" });
  runtime.send({ type: "twelveLead.open" });
  return { host, runtime };
}

function acquired(host: TestHost): readonly object[] {
  return host.actions.filter(
    (action): action is object =>
      typeof action === "object" &&
      action !== null &&
      "type" in action &&
      action.type === "twelveLeadAcquired",
  );
}

function analyse(host: TestHost, runtime: MonitorB8Runtime): void {
  host.clock.advanceBy(L12_COLLECT_MS);
  runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "now" } });
  host.clock.advanceBy(L12_ANALYSIS_MS);
}

describe("MonitorB8 runtime: 12-lead records (B8-L12-016, B8-L12-030, B8-L12-031, TL-01, TL-12)", () => {
  it("B8-L12-016 TL-01 makes the record at the end of the analysis: the id from the seeded Rng, the window of the press minus 10 s, the frozen history", () => {
    const { host, runtime } = start();
    expect(runtime.twelveLead.records()).toEqual([]);
    analyse(host, runtime);
    const [record] = runtime.twelveLead.records();
    expect(record).toMatchObject({
      id: recordIdFrom(createSeededRng(1).fork(L12_RNG_LABEL)),
      deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
      deviceId: "monitor-b8",
      windowStartMs: 0,
      windowMs: 10_000,
      acquiredAtMs: 10_800,
      acquiredClockText: "00:00:10",
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
    expect(record?.signal).toEqual(runtime.twelveLeadSources.history.freeze(0));
  });

  it("B8-L12-016 B8-L12-030 the window is the 10 s that end at the press, whatever the time of the press", () => {
    const { host, runtime } = start();
    host.clock.advanceBy(7123);
    analyse(host, runtime);
    const [record] = runtime.twelveLead.records();
    expect(record?.windowStartMs).toBe(7123 + L12_COLLECT_MS - 10_000);
    expect(record?.acquiredAtMs).toBe(7123 + L12_COLLECT_MS + L12_ANALYSIS_MS);
  });

  it("B8-L12-030 TwelveLeadAcquiredPayloadSchema sends twelveLeadAcquired once per analysis with the values of the record", () => {
    const { host, runtime } = start();
    expect(acquired(host)).toEqual([]);
    analyse(host, runtime);
    expect(acquired(host)).toHaveLength(1);
    const [record] = runtime.twelveLead.records();
    const [action] = acquired(host);
    expect(action).toMatchObject({
      type: "twelveLeadAcquired",
      reportId: record?.id,
      at: 10_800,
      windowStartMs: 0,
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
    const payload = Object.fromEntries(
      Object.entries(action ?? {}).filter(([name]) => name !== "type"),
    );
    expect(TwelveLeadAcquiredPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it("B8-L12-016 TL-12 asks the host to open the shared view with the record once at the end of the analysis, and Print and View ask again with a new counter", () => {
    const { host, runtime } = start();
    expect(runtime.twelveLead.openRequest()).toBeUndefined();
    analyse(host, runtime);
    const [record] = runtime.twelveLead.records();
    expect(runtime.twelveLead.openRequest()).toEqual({ recordId: record?.id, seq: 1 });
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "print" } });
    expect(runtime.twelveLead.openRequest()).toEqual({ recordId: record?.id, seq: 2 });
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "savedReports" } });
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "view" } });
    expect(runtime.twelveLead.openRequest()).toEqual({ recordId: record?.id, seq: 3 });
  });

  it("B8-L12-031 TL-02 the records survive a switch-off, a mains loss and the next switch-on, and the 15-row limit does not limit them", () => {
    const { host, runtime } = start();
    analyse(host, runtime);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    runtime.send({ type: "server.setMains", on: false, source: "instructor" });
    host.clock.advanceBy(1000);
    runtime.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(runtime.twelveLead.records()).toHaveLength(1);
    runtime.send({ type: "twelveLead.open" });
    for (let count = 0; count < 16; count += 1) {
      analyse(host, runtime);
      runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "realTimeView" } });
    }
    expect(runtime.twelveLead.records()).toHaveLength(17);
    expect(acquired(host)).toHaveLength(17);
  });

  it("B8-L12-019 leaving during the analysis makes no record and sends no twelveLeadAcquired", () => {
    const { host, runtime } = start();
    host.clock.advanceBy(L12_COLLECT_MS);
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "now" } });
    host.clock.advanceBy(400);
    runtime.send({ type: "key.home" });
    host.clock.advanceBy(2000);
    expect(runtime.twelveLead.records()).toEqual([]);
    expect(acquired(host)).toEqual([]);
  });

  it("B8-L12-010 the history is fed with every patient snapshot, also while the device is off, and the view reads from it", () => {
    const host = createTestHost(SETUP);
    const runtime = createMonitorB8Runtime(host.context, { wallClock: host.wallClock });
    runtimes.push(runtime);
    expect(runtime.twelveLeadSources.coveredFromMs()).toBeUndefined();
    host.clock.advanceBy(3000);
    host.setPatient(patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }));
    expect(runtime.snapshot().context.patient).toBeDefined();
    expect(runtime.twelveLeadSources.coveredFromMs()).toBe(3000);
    host.clock.advanceBy(4000);
    host.setPatient(patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: ["V2"] } } }));
    const signal = runtime.twelveLeadSources.history.freeze(3000);
    expect(signal.leadsOff).toEqual([{ lead: "V2", fromMs: 7000, toMs: 13_000 }]);
    expect(runtime.twelveLeadSources.records()).toBe(runtime.twelveLead.records());
  });

  it("B8-L12-001 B8-L12-002 the whole workflow runs through the device and acts on nothing that 10 excludes: no action but the power and twelveLeadAcquired, no transmission, no print action", () => {
    const { host, runtime } = start();
    const keys = [
      "settings",
      "cancel",
      "savedReports",
      "previousMenu",
      "print",
      "delete",
      "stabilize",
    ] as const;
    host.clock.advanceBy(L12_COLLECT_MS);
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "now" } });
    host.clock.advanceBy(L12_ANALYSIS_MS);
    for (const key of keys) {
      runtime.send({ type: "twelveLead.input", input: { kind: "key", key } });
    }
    for (const key of ["sendToServer", "serverPrint", "filter", "realTimeView", "now"] as const) {
      runtime.send({ type: "twelveLead.input", input: { kind: "key", key } });
    }
    host.clock.advanceBy(L12_ANALYSIS_MS);
    const types = host.actions.map((action) =>
      typeof action === "object" && action !== null && "type" in action ? action.type : undefined,
    );
    expect(new Set(types)).toEqual(new Set(["powerChanged", "twelveLeadAcquired"]));
    expect(types.filter((type) => type === "twelveLeadAcquired")).toHaveLength(2);
    const [record] = runtime.twelveLead.records();
    expect(Object.keys(record ?? {}).sort()).toEqual(
      [
        "acquiredAtMs",
        "acquiredClockText",
        "ageDefaulted",
        "ageYears",
        "deviceId",
        "deviceInstanceId",
        "id",
        "sex",
        "sexDefaulted",
        "signal",
        "windowMs",
        "windowStartMs",
      ].sort(),
    );
  });

  it("B8-L12-032 B8-SND-022 the whole workflow plays no sound of its own: the audio service gets no call from the opening to the report", () => {
    const { host, runtime } = start();
    const before = host.audio.calls.length;
    analyse(host, runtime);
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "print" } });
    runtime.send({ type: "twelveLead.input", input: { kind: "key", key: "savedReports" } });
    expect(host.audio.calls.length).toBe(before);
  });
});

import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { TWELVE_LEAD_WINDOW_MS } from "@openresus/device-sdk/twelve-lead";
import {
  DeviceInstanceIdSchema,
  ReportIdSchema,
  TwelveLeadAcquiredPayloadSchema,
} from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";

import { patientWith } from "../monitoring/patient.test-support.js";
import { createTwelveLeadRecords, freezeWindow } from "./acquisition.js";
import { createDeviceHistory } from "./device-history.js";

import type { TwelveLeadRecords } from "./acquisition.js";
import type { DeviceHistory } from "./device-history.js";
import type { RecordTwelveLeadEffect } from "./twelve-lead-effects.js";

const REPORT = ReportIdSchema.parse("00000000-0000-4000-8000-0000000000aa");
const INSTANCE = DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077");

const EFFECT: RecordTwelveLeadEffect = {
  type: "recordTwelveLead",
  reportId: REPORT,
  at: 20_800,
  windowStartMs: 10_000,
  ageYears: 61,
  ageDefaulted: false,
  sex: "female",
  sexDefaulted: false,
  clockText: "00:00:20",
};

/** What a test of the records works with. */
interface Setup {
  readonly actions: DeviceAction[];
  readonly records: TwelveLeadRecords;
  readonly history: DeviceHistory;
}

function setup(coveredFromMs: number | undefined): Setup {
  const history = createDeviceHistory();
  if (coveredFromMs !== undefined) {
    history.applyPatient(
      coveredFromMs,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
    );
  }
  const actions: DeviceAction[] = [];
  const records = createTwelveLeadRecords({
    context: { deviceInstanceId: INSTANCE, sendAction: (action) => actions.push(action) },
    history,
  });
  return { actions, records, history };
}

describe("MonitorB8 12-lead records (B8-L12-016, B8-L12-030, TL-01)", () => {
  it("B8-L12-016 TL-01 keeps a record with the fields of the effect, the instance, the model and the frozen window", () => {
    createRoot((dispose) => {
      const { records } = setup(0);
      records.record(EFFECT);
      const [record] = records.publication.records();
      expect(record).toMatchObject({
        id: REPORT,
        deviceInstanceId: INSTANCE,
        deviceId: "monitor-b8",
        windowStartMs: 10_000,
        windowMs: TWELVE_LEAD_WINDOW_MS,
        acquiredAtMs: 20_800,
        acquiredClockText: "00:00:20",
        ageYears: 61,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: false,
      });
      expect(record?.signal.segments.at(0)?.fromMs).toBe(10_000);
      expect(record?.signal.segments.at(-1)?.toMs).toBe(20_000);
      dispose();
    });
  });

  it("B8-L12-030 sends twelveLeadAcquired once with the values of the record, and the payload validates", () => {
    createRoot((dispose) => {
      const { actions, records } = setup(0);
      records.record(EFFECT);
      expect(actions).toHaveLength(1);
      expect(actions[0]).toEqual({
        type: "twelveLeadAcquired",
        reportId: REPORT,
        at: 20_800,
        windowStartMs: 10_000,
        ageYears: 61,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: false,
      });
      const [action] = actions;
      if (action?.type !== "twelveLeadAcquired") {
        throw new Error("The action is not twelveLeadAcquired");
      }
      const payload = {
        reportId: action.reportId,
        at: action.at,
        windowStartMs: action.windowStartMs,
        ageYears: action.ageYears,
        ageDefaulted: action.ageDefaulted,
        sex: action.sex,
        sexDefaulted: action.sexDefaulted,
      };
      expect(TwelveLeadAcquiredPayloadSchema.safeParse(payload).success).toBe(true);
      dispose();
    });
  });

  it("B8-L12-016 publishes the record before the request that names it, and an open request is a new one every time", () => {
    createRoot((dispose) => {
      const { records } = setup(0);
      records.open({ type: "openTwelveLeadView", reportId: REPORT });
      expect(records.publication.openRequest()).toBeUndefined();
      records.record(EFFECT);
      records.open({ type: "openTwelveLeadView", reportId: REPORT });
      records.open({ type: "openTwelveLeadView", reportId: REPORT });
      expect(records.publication.openRequest()).toEqual({ recordId: REPORT, seq: 2 });
      dispose();
    });
  });

  it("B8-L12-016 OQ-1494 starts the window where the history starts when that began later than the press minus 10 s", () => {
    const { history } = setup(15_000);
    const window = freezeWindow(history, 10_000);
    expect(window?.windowStartMs).toBe(15_000);
    expect(window?.signal.segments.at(0)?.fromMs).toBe(15_000);
  });

  it("B8-L12-016 OQ-1494 makes no record and sends no action when the history covers nothing", () => {
    createRoot((dispose) => {
      const { actions, records, history } = setup(undefined);
      expect(freezeWindow(history, 0)).toBeUndefined();
      records.record(EFFECT);
      expect(records.publication.records()).toEqual([]);
      expect(actions).toEqual([]);
      dispose();
    });
  });
});

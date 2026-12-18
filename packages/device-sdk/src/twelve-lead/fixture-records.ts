import { createSeededRng } from "@openresus/kernel";
import { DeviceInstanceIdSchema } from "@openresus/protocol";

import { recordIdFrom } from "./record.js";
import { createSignalHistory } from "./signal-history.js";
import {
  FIXTURE_HISTORY_OPTIONS,
  inferiorStemi,
  quietInputs,
  sinusRhythm,
} from "./twelve-lead-fixtures.js";

import type { TwelveLeadPublication } from "../contract/contract-types.js";
import type { TwelveLeadRecord } from "./twelve-lead-types.js";

/** What the developer route shows: no record, two records, or the second record open. */
export type TwelveLeadFixtureState = "empty" | "list" | "sheet";

/** Seed of the record ids of the fixtures (TE-04). */
const FIXTURE_ID_SEED = 11;

/**
 * Where the V4 electrode of the second record is off, in ms after the start of its window. The V4
 * cell shows the last quarter of the window (7.5 s to 10 s), so the period lies inside it and
 * leaves trace on both sides.
 */
const V4_OFF_FROM_MS = 8000;
const V4_OFF_TO_MS = 9000;

/** The one device instance that acquired both records. */
const FIXTURE_DEVICE_INSTANCE_ID = DeviceInstanceIdSchema.parse(
  "323e4567-e89b-42d3-a456-426614174001",
);

const FIRST_WINDOW_START_MS = 20_000;
const SECOND_WINDOW_START_MS = 80_000;

/**
 * The two fixed records of the developer route `/dev/twelve-lead`. The first is a
 * normal sinus rhythm of 75 per minute, age 63 and sex female as entered. The second is `sinus` at 60 per minute with the inferior STEMI pattern
 * in the acute stage at the default ST value, the V4 electrode off from 8 s to 9 s of the window,
 * and age 50 and sex male both defaulted. Both are records of one device instance of MonitorL15, as a publication holds, and are
 * frozen from a signal history like a device's.
 *
 * @returns The records, oldest first.
 */
export function fixtureRecords(): readonly TwelveLeadRecord[] {
  const rng = createSeededRng(FIXTURE_ID_SEED);
  const firstHistory = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
  firstHistory.applyInputs(0, quietInputs(sinusRhythm(75)));
  const secondHistory = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
  secondHistory.applyInputs(0, {
    ...quietInputs(sinusRhythm(60)),
    ecgPathology: inferiorStemi(),
  });
  secondHistory.setLeadsOff(SECOND_WINDOW_START_MS + V4_OFF_FROM_MS, ["V4"]);
  secondHistory.setLeadsOff(SECOND_WINDOW_START_MS + V4_OFF_TO_MS, []);
  return [
    {
      id: recordIdFrom(rng),
      deviceInstanceId: FIXTURE_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      windowStartMs: FIRST_WINDOW_START_MS,
      windowMs: 10_000,
      acquiredAtMs: 31_200,
      acquiredClockText: "09:41:07",
      ageYears: 63,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
      signal: firstHistory.freeze(FIRST_WINDOW_START_MS),
    },
    {
      id: recordIdFrom(rng),
      deviceInstanceId: FIXTURE_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      windowStartMs: SECOND_WINDOW_START_MS,
      windowMs: 10_000,
      acquiredAtMs: 91_200,
      acquiredClockText: "09:46:51",
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
      signal: secondHistory.freeze(SECOND_WINDOW_START_MS),
    },
  ];
}

/**
 * The fixed publication of a developer-route state: `empty` has no record, `list` has the
 * two records, `sheet` has them and asks to open the second.
 *
 * @param state - The state.
 * @returns A publication whose signals never change.
 */
export function fixturePublication(state: TwelveLeadFixtureState): TwelveLeadPublication {
  const records = state === "empty" ? [] : fixtureRecords();
  const second = records.at(1);
  const request =
    state === "sheet" && second !== undefined ? { recordId: second.id, seq: 1 } : undefined;
  return {
    records: () => records,
    openRequest: () => request,
  };
}

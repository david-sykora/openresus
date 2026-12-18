import type { PartialNumericVitals, Vitals } from "@openresus/protocol";

import type { ChannelKey } from "./channel-units.js";

/** The seven numeric vitals that "Prepare and send" collects as drafts (MX-54). */
export type DraftKey = "hr" | "spo2" | "systolic" | "diastolic" | "etco2" | "rr" | "temperatureC";

/**
 * The unsent changes of the vitals, in the units of the protocol (mmHg, °C, whole numbers): a key is
 * present while it has a draft. This is also the shape of the `setVitals` payload (MX-60).
 */
export type VitalDrafts = Pick<PartialNumericVitals, DraftKey>;

/** No drafts. */
export const NO_DRAFTS: VitalDrafts = {};

/** Two stored values are the same value when they differ by less than a hundredth (°C has one decimal). */
const SAME_VALUE_TOLERANCE = 0.01;

/** How one vital is read from the snapshot and from the drafts. */
interface DraftField {
  readonly key: DraftKey;
  readonly channel: ChannelKey;
  readonly ofVitals: (vitals: Vitals) => number | null;
  readonly ofDrafts: (drafts: VitalDrafts) => number | undefined;
}

const FIELDS: readonly DraftField[] = [
  { key: "hr", channel: "hr", ofVitals: (v) => v.hr, ofDrafts: (d) => d.hr },
  { key: "spo2", channel: "spo2", ofVitals: (v) => v.spo2, ofDrafts: (d) => d.spo2 },
  {
    key: "systolic",
    channel: "bp",
    ofVitals: (v) => v.systolic,
    ofDrafts: (d) => d.systolic,
  },
  {
    key: "diastolic",
    channel: "bp",
    ofVitals: (v) => v.diastolic,
    ofDrafts: (d) => d.diastolic,
  },
  { key: "etco2", channel: "etco2", ofVitals: (v) => v.etco2, ofDrafts: (d) => d.etco2 },
  { key: "rr", channel: "rr", ofVitals: (v) => v.rr, ofDrafts: (d) => d.rr },
  {
    key: "temperatureC",
    channel: "temperature",
    ofVitals: (v) => v.temperatureC,
    ofDrafts: (d) => d.temperatureC,
  },
];

/** Builds drafts from a reader that says the value of a key, or `undefined` for none. */
function draftsFrom(read: (key: DraftKey) => number | undefined): VitalDrafts {
  const hr = read("hr");
  const spo2 = read("spo2");
  const systolic = read("systolic");
  const diastolic = read("diastolic");
  const etco2 = read("etco2");
  const rr = read("rr");
  const temperatureC = read("temperatureC");
  return {
    ...(hr === undefined ? {} : { hr }),
    ...(spo2 === undefined ? {} : { spo2 }),
    ...(systolic === undefined ? {} : { systolic }),
    ...(diastolic === undefined ? {} : { diastolic }),
    ...(etco2 === undefined ? {} : { etco2 }),
    ...(rr === undefined ? {} : { rr }),
    ...(temperatureC === undefined ? {} : { temperatureC }),
  };
}

function fieldOf(key: DraftKey): DraftField | undefined {
  return FIELDS.find((field) => field.key === key);
}

function sameValue(left: number, right: number | null): boolean {
  return right !== null && Math.abs(left - right) < SAME_VALUE_TOLERANCE;
}

/** Removes every draft that equals the patient's value now (MX-54). */
function withoutEqual(drafts: VitalDrafts, vitals: Vitals): VitalDrafts {
  return draftsFrom((key) => {
    const field = fieldOf(key);
    const value = field?.ofDrafts(drafts);
    return value === undefined || field === undefined || sameValue(value, field.ofVitals(vitals))
      ? undefined
      : value;
  });
}

/**
 * Keeps the diastolic pressure from passing the systolic one across the drafts and the snapshot
 * (MX-60): when the pressure the patient would have is incoherent, a drafted diastolic is lowered to
 * the systolic one, else a drafted systolic is raised to the diastolic one.
 */
function coherent(drafts: VitalDrafts, vitals: Vitals): VitalDrafts {
  const systolic = drafts.systolic ?? vitals.systolic;
  const diastolic = drafts.diastolic ?? vitals.diastolic;
  if (systolic === null || diastolic === null || diastolic <= systolic) {
    return drafts;
  }
  if (drafts.diastolic !== undefined) {
    return { ...drafts, diastolic: systolic };
  }
  return drafts.systolic === undefined ? drafts : { ...drafts, systolic: diastolic };
}

/**
 * The drafts after a change (MX-54): the values of the patch replace the earlier drafts of their
 * vitals, the pressures stay coherent with each other and with the snapshot, and a draft that equals
 * the patient's value is removed. Values outside the seven vitals are ignored.
 *
 * @param drafts - The drafts now.
 * @param patch - The change, in the units of the protocol.
 * @param vitals - The patient's vitals.
 */
export function applyDraftPatch(
  drafts: VitalDrafts,
  patch: PartialNumericVitals,
  vitals: Vitals,
): VitalDrafts {
  const merged = draftsFrom((key) => {
    const changed = fieldOf(key)?.ofDrafts(patch);
    return changed ?? fieldOf(key)?.ofDrafts(drafts);
  });
  return withoutEqual(coherent(withoutEqual(merged, vitals), vitals), vitals);
}

/**
 * The number of changed channels (MX-56): NIBP counts once whether one or both pressures changed.
 *
 * @param drafts - The drafts.
 */
export function draftCount(drafts: VitalDrafts): number {
  const channels = new Set<ChannelKey>();
  for (const field of FIELDS) {
    if (field.ofDrafts(drafts) !== undefined) {
      channels.add(field.channel);
    }
  }
  return channels.size;
}

/**
 * Whether a channel has a draft (MX-55).
 *
 * @param drafts - The drafts.
 * @param channel - The channel.
 */
export function hasChannelDraft(drafts: VitalDrafts, channel: ChannelKey): boolean {
  return FIELDS.some((field) => field.channel === channel && field.ofDrafts(drafts) !== undefined);
}

/**
 * What "Send" sends as one `setVitals` (MX-56, MX-60): every draft, in mmHg and °C, with the
 * pressures made coherent with the snapshot of the moment of sending.
 *
 * @param drafts - The drafts.
 * @param vitals - The patient's vitals now.
 */
export function draftPayload(drafts: VitalDrafts, vitals: Vitals): PartialNumericVitals {
  return coherent(drafts, vitals);
}

/**
 * The drafts that are left after a send was accepted: a draft that was changed while the command was
 * in flight stays, one that was sent goes (MX-56).
 *
 * @param drafts - The drafts now.
 * @param sent - What was sent.
 */
export function withoutSent(drafts: VitalDrafts, sent: PartialNumericVitals): VitalDrafts {
  return draftsFrom((key) => {
    const field = fieldOf(key);
    const value = field?.ofDrafts(drafts);
    const was = field?.ofDrafts(sent);
    return value === undefined || (was !== undefined && sameValue(value, was)) ? undefined : value;
  });
}

/** Why the drafts are discarded (MX-57). */
export type DiscardReason = "phase" | "rhythm" | "ended";

/** The run phase of the session as the watch reads it. */
export type WatchedRunPhase = "preparation" | "running" | "ended";

/** What the triggers of a discard compare: the current phase, the rhythm and the run phase (MX-57). */
export interface DraftWatch {
  /** The id of the current phase of `scenario:progress`; `undefined` without a scenario. */
  readonly phaseId: string | undefined;
  /** The id of the patient's rhythm; `undefined` before the first snapshot. */
  readonly rhythmId: string | undefined;
  /** The run phase of the session; `undefined` before the first `session:state`. */
  readonly runPhase: WatchedRunPhase | undefined;
}

/**
 * Why the drafts have to be discarded between two readings, or `undefined` (MX-57): the run became
 * `ended`, the current phase changed from one phase to another, the rhythm changed from one rhythm
 * to another. A value that was unknown before (the first snapshot, the first progress) is not a
 * change. The end of the run comes first, then the phase, then the rhythm.
 *
 * @param before - The earlier reading.
 * @param now - The reading now.
 */
export function discardReason(before: DraftWatch, now: DraftWatch): DiscardReason | undefined {
  if (now.runPhase === "ended" && before.runPhase !== "ended" && before.runPhase !== undefined) {
    return "ended";
  }
  if (before.phaseId !== undefined && now.phaseId !== undefined && before.phaseId !== now.phaseId) {
    return "phase";
  }
  if (
    before.rhythmId !== undefined &&
    now.rhythmId !== undefined &&
    before.rhythmId !== now.rhythmId
  ) {
    return "rhythm";
  }
  return undefined;
}

import type { Vitals } from "@openresus/protocol";

import { chooseNote } from "./channel-note.js";
import { sensorIsOff } from "./channel-sensor.js";
import {
  faderOf,
  faderTone,
  nameOf,
  nameToneOf,
  runningTrend,
  stepperOf,
  storedText,
  targetOfVital,
  unitOf,
} from "./channel-shared.js";
import { displayVital } from "./coalesced-vitals.js";
import { hasChannelDraft } from "./draft-model.js";
import { rangeOfRhythm, rangeWarning } from "./rate-range.js";
import { formatTrendClock } from "./trends.js";

import type { ChannelNote } from "./channel-note.js";
import type { Shared } from "./channel-shared.js";
import type { ChannelModel } from "./channel-types.js";
import type { ChannelKey } from "./channel-units.js";
import type { VitalTargets } from "./coalesced-vitals.js";
import type { RateRange } from "./rate-range.js";

/** The channels that read one vital: all but NIBP. */
export type ScalarKey = Exclude<ChannelKey, "bp">;

/** The vital a scalar channel reads. */
type NumericKey = "hr" | "spo2" | "rr" | "temperatureC" | "etco2";

function vitalOf(key: ScalarKey): NumericKey {
  return key === "temperature" ? "temperatureC" : key;
}

function snapshotOf(vitals: Vitals, vital: NumericKey): number | null {
  switch (vital) {
    case "hr":
      return vitals.hr;
    case "spo2":
      return vitals.spo2;
    case "rr":
      return vitals.rr;
    case "temperatureC":
      return vitals.temperatureC;
    case "etco2":
      return vitals.etco2;
    default: {
      const unexpected: never = vital;
      return unexpected;
    }
  }
}

function heldOf(targets: VitalTargets, vital: NumericKey): number | undefined {
  switch (vital) {
    case "hr":
      return targets.hr;
    case "spo2":
      return targets.spo2;
    case "rr":
      return targets.rr;
    case "temperatureC":
      return targets.temperatureC;
    case "etco2":
      return targets.etco2;
    default: {
      const unexpected: never = vital;
      return unexpected;
    }
  }
}

/** The range of the rhythm the heart rate is compared with (RP-06); the other channels have none. */
function rhythmRange(shared: Shared, key: ScalarKey): RateRange | undefined {
  if (key !== "hr") {
    return undefined;
  }
  const { rhythms, rhythmId } = shared.input;
  return rangeOfRhythm(
    rhythms.find((rhythm) => rhythm.id === rhythmId),
    shared.byRhythm,
  );
}

/** What the note of a scalar channel is made from. */
interface ScalarNoteParts {
  readonly key: ScalarKey;
  readonly shown: number | null;
  readonly following: boolean;
  readonly trend: ReturnType<typeof runningTrend>;
  readonly unit: string;
  /** What the patient has now, as text, while the channel has a draft; `undefined` without one (MX-55). */
  readonly now: string | undefined;
}

/** The trend line "→ 120 in 0:42", or `undefined` when no trend runs. */
function trendText(
  shared: Shared,
  key: ScalarKey,
  trend: ScalarNoteParts["trend"],
): string | undefined {
  const { t, units } = shared.input;
  return trend === undefined
    ? undefined
    : t("controlPanel.patient.trend", {
        to: storedText(key, "value", trend.to, units),
        time: formatTrendClock(trend.remainingMs),
      });
}

/** What the patient has now, "100", or a dash when the patient has no value (MX-55). */
function nowText(shared: Shared, key: ScalarKey, snapshot: number | null): string {
  const { t, units } = shared.input;
  return snapshot === null
    ? t("controlPanel.patient.dash")
    : storedText(key, "value", snapshot, units);
}

function scalarNote(shared: Shared, parts: ScalarNoteParts): ChannelNote {
  const { t } = shared.input;
  const range = rhythmRange(shared, parts.key);
  return chooseNote({
    t,
    byRhythm: parts.following,
    measurable: parts.shown !== null,
    sensorOff: sensorIsOff(shared.input.attachments, parts.key),
    draft:
      parts.now === undefined
        ? undefined
        : t("controlPanel.patient.draftNow", { value: parts.now }),
    forced: parts.key === "spo2" && shared.input.force === "forced",
    trend: trendText(shared, parts.key, parts.trend),
    range: range === undefined ? undefined : rangeWarning(t, range, parts.shown),
    unit: parts.unit,
  });
}

/**
 * The model of HR, SpO2, EtCO2, RR or the temperature (MX-40..MX-42): one fader that stands at the
 * value shown (the patient's value now, or what the panel holds, MX-117) with the end of a running
 * change as its target, − and +, the value and the one note. HR follows the rhythm in asystole and
 * ventricular fibrillation; SpO2 offers "Force value" without a pulse.
 *
 * @param shared - The inputs and what the channels share.
 * @param key - The channel.
 */
export function scalarChannel(shared: Shared, key: ScalarKey): ChannelModel {
  const { input } = shared;
  const { t, units } = input;
  const vital = vitalOf(key);
  const following = key === "hr" && shared.byRhythm;
  const snapshot = snapshotOf(input.vitals, vital);
  const held = heldOf(input.targets, vital);
  const shown = following ? null : displayVital(snapshot, held);
  const trend = runningTrend(input, vital);
  const name = nameOf(t, key);
  const unit = unitOf(t, key, units);
  const operable = input.enabled && shown !== null;
  const draft = hasChannelDraft(input.drafts, key);
  const now = draft ? nowText(shared, key, snapshot) : undefined;
  const valueText =
    shown === null ? t("controlPanel.patient.dash") : storedText(key, "value", shown, units);
  const stepper = stepperOf(shared, key, "channel", name, operable);
  return {
    key,
    name,
    unit,
    nameTone: nameToneOf(key),
    valueText,
    valueLabel: t("controlPanel.patient.enterValue", { name, value: `${valueText} ${unit}` }),
    entryEnabled: operable,
    sensorOff: sensorIsOff(input.attachments, key),
    draft,
    note: scalarNote(shared, { key, shown, following, trend, unit, now }),
    offerForce: key === "spo2" && input.force === "offer",
    stepper,
    faders: [
      faderOf(shared, {
        key,
        id: "value",
        name,
        unit,
        endLabel: undefined,
        stored: following ? undefined : (shown ?? undefined),
        target: following ? undefined : targetOfVital(input, vital, { held, drafted: draft }),
        smooth: held === undefined,
        unsent: draft,
        tone: faderTone({ operable, trending: trend !== undefined, drafted: draft }),
        stepper,
      }),
    ],
  };
}

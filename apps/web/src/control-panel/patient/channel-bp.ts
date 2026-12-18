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
import { formatTrendClock } from "./trends.js";

import type { Shared } from "./channel-shared.js";
import type { ChannelModel, FaderModel } from "./channel-types.js";
import type { FaderId } from "./channel-units.js";

/** The shown (held, else snapshot) systolic and diastolic pressure in mmHg, or `undefined` when either is missing. */
interface ShownPair {
  readonly systolic: number;
  readonly diastolic: number;
}

function shownPair(shared: Shared): ShownPair | undefined {
  const { vitals, targets } = shared.input;
  const systolic = displayVital(vitals.systolic, targets.systolic);
  const diastolic = displayVital(vitals.diastolic, targets.diastolic);
  return systolic === null || diastolic === null ? undefined : { systolic, diastolic };
}

/** The trend of the pressures that runs now: its end values and the time left of the longer one. */
interface PressureTrend {
  readonly systolic: number | undefined;
  readonly diastolic: number | undefined;
  readonly remainingMs: number;
}

function pressureTrend(shared: Shared): PressureTrend | undefined {
  const systolic = runningTrend(shared.input, "systolic");
  const diastolic = runningTrend(shared.input, "diastolic");
  if (systolic === undefined && diastolic === undefined) {
    return undefined;
  }
  return {
    systolic: systolic?.to,
    diastolic: diastolic?.to,
    remainingMs: Math.max(systolic?.remainingMs ?? 0, diastolic?.remainingMs ?? 0),
  };
}

/** The line of a running pressure trend, "→ 110/70 in 0:42", or `undefined` when none runs. */
function trendLine(shared: Shared, pair: ShownPair | undefined): string | undefined {
  const trend = pressureTrend(shared);
  if (pair === undefined || trend === undefined) {
    return undefined;
  }
  const { units, t } = shared.input;
  const systolic = storedText("bp", "systolic", trend.systolic ?? pair.systolic, units);
  const diastolic = storedText("bp", "diastolic", trend.diastolic ?? pair.diastolic, units);
  return t("controlPanel.patient.trend", {
    to: `${systolic}/${diastolic}`,
    time: formatTrendClock(trend.remainingMs),
  });
}

/** What the patient has now, "90/60", or a dash when the patient has no pressure (MX-55). */
function nowText(shared: Shared): string {
  const { t, vitals, units } = shared.input;
  if (vitals.systolic === null || vitals.diastolic === null) {
    return t("controlPanel.patient.dash");
  }
  return `${storedText("bp", "systolic", vitals.systolic, units)}/${storedText("bp", "diastolic", vitals.diastolic, units)}`;
}

/** The unit line with the mean pressure: "mmHg · MAP 93". */
function unitLine(shared: Shared, unit: string): string {
  const { t, vitals, units } = shared.input;
  if (vitals.mean === null) {
    return unit;
  }
  const mean = t("controlPanel.patient.mean", {
    value: storedText("bp", "systolic", vitals.mean, units),
  });
  return `${unit} · ${mean}`;
}

/** The two pressures of NIBP, each with a fader of its own. */
type PressureId = Exclude<FaderId, "value">;

/** What the panel has for one pressure: the snapshot, what it holds and the draft (MX-117, MX-119). */
interface PressureValues {
  readonly snapshot: number | null;
  readonly held: number | undefined;
  readonly drafted: boolean;
}

function pressureValues(shared: Shared, id: PressureId): PressureValues {
  const { vitals, targets, drafts } = shared.input;
  return id === "systolic"
    ? { snapshot: vitals.systolic, held: targets.systolic, drafted: drafts.systolic !== undefined }
    : {
        snapshot: vitals.diastolic,
        held: targets.diastolic,
        drafted: drafts.diastolic !== undefined,
      };
}

/**
 * One pressure fader: it stands at the value shown (the snapshot, or what the panel holds), marks the
 * end of a running change and glides while its value comes from the snapshots (MX-117, MX-118).
 */
function pressureFader(
  shared: Shared,
  unit: string,
  operable: boolean,
  id: PressureId,
): FaderModel {
  const { input } = shared;
  const { t } = input;
  const { snapshot, held, drafted } = pressureValues(shared, id);
  const name = t(
    id === "systolic" ? "controlPanel.patient.systolic" : "controlPanel.patient.diastolic",
  );
  return faderOf(shared, {
    key: "bp",
    id,
    name,
    unit,
    endLabel: t(
      id === "systolic"
        ? "controlPanel.patient.pressureSystolicShort"
        : "controlPanel.patient.pressureDiastolicShort",
    ),
    stored: displayVital(snapshot, held) ?? undefined,
    target: targetOfVital(input, id, { held, drafted }),
    smooth: held === undefined,
    unsent: drafted,
    tone: faderTone({
      operable,
      trending: runningTrend(input, id) !== undefined,
      drafted,
    }),
    stepper: stepperOf(shared, "bp", id, name, operable),
  });
}

/**
 * The model of NIBP (MX-40..MX-42): two faders "S" and "D" with one value "120/80", one note and
 * one − and + that move both pressures. The note is the first that applies: no pulse, forced, a
 * running trend ("→ 110/70 in 0:42"), else "mmHg · MAP 93".
 *
 * @param shared - The inputs and what the channels share.
 */
export function bpChannel(shared: Shared): ChannelModel {
  const { input } = shared;
  const { t, units, drafts } = input;
  const draft = hasChannelDraft(drafts, "bp");
  const pair = shownPair(shared);
  const operable = input.enabled && pair !== undefined;
  const sensorOff = sensorIsOff(input.attachments, "bp");
  const name = nameOf(t, "bp");
  const unit = unitOf(t, "bp", units);
  const trend = trendLine(shared, pair);
  const valueText =
    pair === undefined
      ? t("controlPanel.patient.dash")
      : `${storedText("bp", "systolic", pair.systolic, units)}/${storedText("bp", "diastolic", pair.diastolic, units)}`;
  return {
    key: "bp",
    name,
    unit,
    nameTone: nameToneOf("bp"),
    valueText,
    valueLabel: t("controlPanel.patient.enterValue", { name, value: `${valueText} ${unit}` }),
    entryEnabled: operable,
    sensorOff,
    draft,
    note: chooseNote({
      t,
      byRhythm: false,
      measurable: pair !== undefined,
      sensorOff,
      draft: draft ? t("controlPanel.patient.draftNow", { value: nowText(shared) }) : undefined,
      forced: input.force === "forced",
      trend,
      range: undefined,
      unit: unitLine(shared, unit),
    }),
    offerForce: input.force === "offer",
    stepper: stepperOf(shared, "bp", "channel", name, operable),
    faders: [
      pressureFader(shared, unit, operable, "systolic"),
      pressureFader(shared, unit, operable, "diastolic"),
    ],
  };
}

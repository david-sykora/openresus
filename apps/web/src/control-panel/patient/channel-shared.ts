import type { Translator } from "@openresus/i18n";
import type { TrendVital } from "@openresus/protocol";

import { stepPatch } from "./channel-patch.js";
import { channelScale, toDisplayValue } from "./channel-units.js";
import { trendForVital } from "./trends.js";
import { hrFollowsRhythm } from "./vital-context.js";
import { toneOf } from "./vital-tone.js";

import type { FaderTone } from "../../ui/Fader.js";
import type { Units } from "../shell/units-store.js";
import type { PatchInputs, StepDelta, StepScope } from "./channel-patch.js";
import type { ChannelInputs, FaderModel, StepperModel } from "./channel-types.js";
import type { ChannelKey, ChannelScale, FaderId } from "./channel-units.js";
import type { VitalTone } from "./vital-tone.js";

/** Translates one key. */
type Translate = Translator["t"];

/** What the builders of the channels share. */
export interface Shared {
  readonly input: ChannelInputs;
  readonly patch: PatchInputs;
  /** The heart rate follows the rhythm (asystole, ventricular fibrillation). */
  readonly byRhythm: boolean;
}

/** Reads what the builders of the channels share out of the inputs. */
export function sharedOf(input: ChannelInputs): Shared {
  return {
    input,
    byRhythm: input.rhythmId !== undefined && hrFollowsRhythm(input.rhythms, input.rhythmId),
    patch: {
      vitals: input.vitals,
      targets: input.targets,
      trends: input.trends,
      nowMs: input.nowMs,
      units: input.units,
    },
  };
}

/** The text of a value in the unit of the panel: whole numbers, or one decimal. */
export function formatChannelValue(scale: ChannelScale, shown: number): string {
  return scale.decimals === 0 ? String(Math.round(shown)) : shown.toFixed(1);
}

/** A stored value as text in the unit of the panel. */
export function storedText(key: ChannelKey, id: FaderId, stored: number, units: Units): string {
  return formatChannelValue(channelScale(key, id, units), toDisplayValue(key, stored, units));
}

/** The unit text of a channel in the units of the panel. */
export function unitOf(t: Translate, key: ChannelKey, units: Units): string {
  switch (key) {
    case "hr":
      return t("controlPanel.patient.hrUnit");
    case "spo2":
      return t("controlPanel.patient.spo2Unit");
    case "rr":
      return t("controlPanel.patient.rrUnit");
    case "bp":
      return units.bloodPressure === "kPa"
        ? t("controlPanel.shell.kPa")
        : t("controlPanel.shell.mmHg");
    case "etco2":
      return units.etco2 === "kPa" ? t("controlPanel.shell.kPa") : t("controlPanel.shell.mmHg");
    case "temperature":
      return units.temperature === "F"
        ? t("controlPanel.patient.temperatureUnitF")
        : t("controlPanel.patient.temperatureUnit");
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/** The name of a channel, "HR", "SpO2", "NIBP", "EtCO2", "RR", "Temperature". */
export function nameOf(t: Translate, key: ChannelKey): string {
  switch (key) {
    case "hr":
      return t("controlPanel.patient.hr");
    case "spo2":
      return t("controlPanel.patient.spo2");
    case "rr":
      return t("controlPanel.patient.rr");
    case "bp":
      return t("controlPanel.patient.bp");
    case "etco2":
      return t("controlPanel.patient.etco2");
    case "temperature":
      return t("controlPanel.patient.temperature");
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/** The colour of the name of a channel: heart rate, SpO2 and EtCO2 have their vital colour, the others none. */
export function nameToneOf(key: ChannelKey): VitalTone {
  switch (key) {
    case "hr":
      return toneOf("hr");
    case "spo2":
      return toneOf("spo2");
    case "etco2":
      return toneOf("etco2");
    case "rr":
      return toneOf("rr");
    case "temperature":
      return toneOf("temperatureC");
    case "bp":
      return toneOf("nibp");
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/** The names and the state of the − and + that move `scope` of a channel (MX-41). */
export function stepperOf(
  shared: Shared,
  key: ChannelKey,
  scope: StepScope,
  name: string,
  operable: boolean,
): StepperModel {
  const { t } = shared.input;
  const can = (delta: StepDelta): boolean =>
    operable && stepPatch(key, scope, delta, shared.patch) !== undefined;
  return {
    decreaseLabel: t("controlPanel.patient.decrease", { name }),
    increaseLabel: t("controlPanel.patient.increase", { name }),
    canDecrease: can(-1),
    canIncrease: can(1),
  };
}

/** What a fader needs of the channel around it. */
export interface FaderSpec {
  readonly key: ChannelKey;
  readonly id: FaderId;
  readonly name: string;
  readonly unit: string;
  readonly endLabel: string | undefined;
  /** The stored value the fader stands at (the value shown); `undefined` when the channel has none (the fader stands at its minimum). */
  readonly stored: number | undefined;
  /** The stored value where a running change ends, for the marker (MX-117); `undefined` for none. */
  readonly target: number | undefined;
  /** The value comes from the snapshots, so the fill glides (MX-118). */
  readonly smooth: boolean;
  /** The fader stands at an unsent draft: its value text says "unsent". */
  readonly unsent: boolean;
  readonly tone: FaderTone;
  readonly stepper: StepperModel;
}

/** Builds one fader: the value is kept within the scale, so the slider never reports a value outside it. */
export function faderOf(shared: Shared, spec: FaderSpec): FaderModel {
  const { units } = shared.input;
  const scale = channelScale(spec.key, spec.id, units);
  const shown =
    spec.stored === undefined ? scale.min : toDisplayValue(spec.key, spec.stored, units);
  const value = Math.min(scale.max, Math.max(scale.min, shown));
  const target = targetOf(spec, scale, units);
  return {
    id: spec.id,
    label: `${spec.name} ${spec.unit}`,
    endLabel: spec.endLabel,
    scale,
    value,
    target,
    smooth: spec.smooth,
    valueText: valueTextOf(shared, spec, { scale, value, target }),
    tone: spec.tone,
    stepper: spec.stepper,
  };
}

/** The target of a fader in the unit of the panel, kept within the scale; none for a fader that cannot be operated (MX-119). */
function targetOf(spec: FaderSpec, scale: ChannelScale, units: Units): number | undefined {
  if (spec.target === undefined || spec.tone === "disabled") {
    return undefined;
  }
  const shown = toDisplayValue(spec.key, spec.target, units);
  return Math.min(scale.max, Math.max(scale.min, shown));
}

/** What the text of a fader says besides its name: the value now and the target. */
interface FaderValues {
  readonly scale: ChannelScale;
  readonly value: number;
  readonly target: number | undefined;
}

/** "98 %", "98 %, unsent" at a draft, and ", target 120" while a change runs (MX-117). */
function valueTextOf(shared: Shared, spec: FaderSpec, values: FaderValues): string {
  const { t } = shared.input;
  const parts = [`${formatChannelValue(values.scale, values.value)} ${spec.unit}`];
  if (spec.unsent) {
    parts.push(t("controlPanel.patient.unsent"));
  }
  if (values.target !== undefined) {
    parts.push(
      t("controlPanel.patient.faderTarget", {
        value: formatChannelValue(values.scale, values.target),
      }),
    );
  }
  return parts.join(", ");
}

/** What decides the fill of a fader. */
export interface FaderState {
  /** The fader can be operated: the channel has a value and the panel is joined (MX-42). */
  readonly operable: boolean;
  /** A trend runs on the vital of the fader. */
  readonly trending: boolean;
  /** The fader stands at an unsent draft (MX-55). */
  readonly drafted: boolean;
}

/**
 * The fill of a fader (MX-55): muted when it cannot be operated, warn at a draft, warn while a
 * trend runs, else ink. The disabled state wins over a draft.
 */
export function faderTone(state: FaderState): FaderTone {
  if (!state.operable) {
    return "disabled";
  }
  if (state.drafted) {
    return "draft";
  }
  return state.trending ? "trend" : "sent";
}

/** What decides where the marker of a vital stands (MX-117, MX-119). */
export interface TargetState {
  /** The value the panel holds for the vital: sent and not yet confirmed, dragged or drafted. */
  readonly held: number | undefined;
  /** The vital has an unsent draft (MX-55): the draft is the fader value and the marker shows the trend. */
  readonly drafted: boolean;
}

/**
 * Where the change of a vital ends, for the marker (MX-117, MX-119): the held value while it was sent
 * with a change time above 0 (the target of the new change, which moves the marker at once), else the
 * end of the running trend. A draft never moves the marker: it shows the target of the trend that runs.
 *
 * @param input - The inputs of the channels.
 * @param vital - The vital of the fader.
 * @param state - What is held for the vital.
 */
export function targetOfVital(
  input: ChannelInputs,
  vital: TrendVital,
  state: TargetState,
): number | undefined {
  if (!state.drafted && state.held !== undefined && input.changeTimeMs > 0) {
    return state.held;
  }
  return runningTrend(input, vital)?.to;
}

/** The running trend of a vital, if there is one. */
export function runningTrend(
  input: ChannelInputs,
  vital: TrendVital,
): ReturnType<typeof trendForVital> {
  return trendForVital(input.trends, vital, input.nowMs);
}

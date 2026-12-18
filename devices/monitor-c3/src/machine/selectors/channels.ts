import type { TranslationKey } from "@openresus/i18n";
import type { MonitorC3Mode } from "@openresus/protocol";

import { entryOf } from "../../lookup.js";
import { scaleMaxOf } from "../../monitoring/co2.js";
import { ecgFieldsOf, gainOfCurve, isPadsLead, leadOfCurve } from "../../monitoring/ecg-curves.js";
import { leadLabelKey } from "../../monitoring/ecg-display.js";
import { PLETH_PEAK_SHARE } from "../../monitoring/spo2.js";
import { drawnModeOf } from "../menu-view.js";

import type {
  Co2Phase,
  EcgCurveField,
  HeartSymbol,
  MonitoringState,
  Spo2Phase,
} from "../../monitoring/channel-state.js";
import type { Co2Unit, Co2Speed, ScaleIndex } from "../../monitoring/co2.js";
import type { CurveSpeed, GainFactor } from "../../monitoring/ecg-display.js";
import type { LeadChoice } from "../../monitoring/ecg-leads.js";
import type { OximeterValues } from "../../monitoring/spo2.js";
import type { MachineSnapshot } from "../snapshot.js";

/** What a curve shows: its trace, the flat line of a sensor that is on but has nothing yet, or the no-signal line. */
export type TraceKind = "trace" | "flat" | "noSignal";

/** One ECG curve field as the screen draws it (C3-ECG-006, C3-ECG-011, C3-ECG-013). */
export interface EcgCurveDisplay {
  readonly field: EcgCurveField;
  /** The lead the field shows: the auto lead or a fixed lead. */
  readonly lead: LeadChoice;
  /** The curve label: `DEauto`, `IIauto` or the plain lead name. */
  readonly labelKey: TranslationKey;
  /** The field shows the pads lead `DE` or `DEauto`, which cannot show pacer spikes (C3-ECG-002, C3-PAC-048). */
  readonly padsLead: boolean;
  /** Pulses delivered before this time get no spike: the field showed the pads lead then (C3-PAC-048). */
  readonly spikesFrom: number;
  readonly trace: TraceKind;
  /** The gain in use (C3-ECG-010). */
  readonly gain: GainFactor;
  /** The time at which the trace starts at the left edge of the trace area (C3-ECG-015). */
  readonly traceFrom: number;
}

/** The ECG channel as the screen draws it. */
export interface EcgDisplay {
  /** The ECG curve fields of the mode; curve field 2 shows CO2 in the pacer view. */
  readonly curves: readonly EcgCurveDisplay[];
  readonly speed: CurveSpeed;
  readonly filter20Hz: boolean;
  /** The HR in beats per minute; `undefined` shows the bars (C3-ECG-017). */
  readonly hr: number | undefined;
  readonly heart: HeartSymbol;
  /** The times of the QRS markers still on the sweep (C3-ECG-008). */
  readonly marks: readonly number[];
}

/** The SpO2 channel as the screen draws it. */
export interface Spo2Display {
  readonly phase: Spo2Phase;
  readonly values: OximeterValues;
  /** The pulse-signal bar, 0 to 1 (C3-SPO-001). */
  readonly bar: number;
  /** The hourglass replaces the crossed bell while the oximeter calibrates (C3-SPO-004, C3-ALM-004). */
  readonly hourglass: boolean;
  readonly trace: TraceKind;
  /** The pleth peaks fill this share of the curve field (C3-SPO-005). */
  readonly peakShare: number;
  readonly speed: CurveSpeed;
}

/** The CO2 channel as the screen draws it. */
export interface Co2Display {
  readonly phase: Co2Phase;
  /** The value in mmHg; `undefined` shows the bars. */
  readonly value: number | undefined;
  readonly unit: Co2Unit;
  readonly scale: ScaleIndex;
  readonly scaleMaxMmHg: number;
  readonly speed: Co2Speed;
  readonly trace: TraceKind;
}

/** The three channels as the screen draws them. */
export interface ChannelDisplay {
  readonly ecg: EcgDisplay;
  readonly spo2: Spo2Display;
  readonly co2: Co2Display;
}

function labelOf(lead: LeadChoice, source: "de" | "ii"): TranslationKey {
  if (lead === "auto") {
    return source === "de" ? "device.monitorC3.curve.deAuto" : "device.monitorC3.curve.iiAuto";
  }
  return leadLabelKey(lead);
}

function ecgCurves(monitoring: MonitoringState, mode: MonitorC3Mode): readonly EcgCurveDisplay[] {
  const { ecg, display } = monitoring;
  return ecgFieldsOf(mode).map((field): EcgCurveDisplay => {
    const lead = leadOfCurve(ecg.leads, field, mode);
    return {
      field,
      lead,
      labelKey: labelOf(lead, ecg.label),
      padsLead: isPadsLead(lead, ecg.label),
      spikesFrom: entryOf(ecg.spikes, field).from,
      trace: entryOf(ecg.signal, field).off ? "noSignal" : "trace",
      gain: gainOfCurve(display.ecgGain, ecg.autoGain, field, mode),
      traceFrom: entryOf(ecg.traceFrom, field),
    };
  });
}

function plethTrace(phase: Spo2Phase): TraceKind {
  switch (phase) {
    case "noSensor":
    case "loose":
      return "noSignal";
    case "calibrating":
    case "noPulse":
      return "flat";
    case "measuring":
    case "lowPerfusion":
      return "trace";
  }
}

function capnogramTrace(phase: Co2Phase): TraceKind {
  switch (phase) {
    case "noSensor":
    case "loose":
      return "noSignal";
    case "starting":
      return "flat";
    case "measuring":
      return "trace";
  }
}

/** What the display of the channels is derived from. */
export interface ChannelSource {
  readonly monitoring: MonitoringState;
  readonly mode: MonitorC3Mode;
}

/**
 * What the screen draws of the monitoring channels: the ECG curves with their labels, gains and
 * no-signal state, the HR, the heart symbol and the QRS markers; SpO2, PR, the pulse-signal bar,
 * the hourglass and the pleth; EtCO2, the unit, the scale and the capnogram (04).
 *
 * @param source - The monitoring state and the mode.
 * @returns The channels.
 */
export function channelDisplayFrom(source: ChannelSource): ChannelDisplay {
  const { monitoring, mode } = source;
  const { display, ecg, spo2, co2 } = monitoring;
  return {
    ecg: {
      curves: ecgCurves(monitoring, mode),
      speed: display.ecgSpeed,
      filter20Hz: display.filter20Hz,
      hr: ecg.hrState === "value" ? ecg.hr : undefined,
      heart: ecg.heart,
      marks: ecg.marks,
    },
    spo2: {
      phase: spo2.phase,
      values: spo2.values,
      bar: spo2.bar,
      hourglass: spo2.phase === "calibrating",
      trace: plethTrace(spo2.phase),
      peakShare: spo2.phase === "lowPerfusion" ? PLETH_PEAK_SHARE.low : PLETH_PEAK_SHARE.normal,
      speed: display.plethSpeed,
    },
    co2: {
      phase: co2.phase,
      value: co2.value,
      unit: display.co2Unit,
      scale: display.co2Scale,
      scaleMaxMmHg: scaleMaxOf(display.co2Scale),
      speed: display.co2Speed,
      trace: capnogramTrace(co2.phase),
    },
  };
}

/**
 * The channels as the machine shows them now.
 *
 * @param snapshot - The state of the machine.
 * @returns The channels.
 */
export function channelDisplayOf(snapshot: MachineSnapshot): ChannelDisplay {
  const { context } = snapshot;
  return channelDisplayFrom({ monitoring: context.monitoring, mode: drawnModeOf(context) });
}

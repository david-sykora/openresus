import type { LayoutRect } from "@openresus/device-sdk";
import type { DashPattern } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";

import { ecgSignal } from "../../monitoring/index.js";
import { CHANNEL_AREAS } from "../layout.js";
import {
  CO2_MARGIN_PX,
  CO2_SCALES_MMHG,
  ECG_REST_SHARE,
  ECG_RATE_HZ,
  PLETH_AUTOSIZE_MIN_INDEX,
  PLETH_FILL_SHARE,
  PLETH_RATE_HZ,
  PLETH_REST_SHARE,
  ECG_PX_PER_MV,
  CAPNO_RATE_HZ,
  CO2_SPEED_MM_PER_S,
  ECG_SPEED_MM_PER_S,
  INIT_DASH,
  ZERO_LINE_DASH,
} from "./channel-geometry.js";

import type { RestorableSettings, MonitoringView } from "../../machine/index.js";
import type { Ch1Source } from "../../monitoring/index.js";
import type { ScreenPalette, TraceColours } from "../theme.js";

/** The traces that have a colour. */
type TraceKey = keyof TraceColours;

/** The three channels of the waveform area. */
export type ChannelId = "channel1" | "channel2" | "channel3";

/** What a channel draws: the plan is plain data so that two equal plans give the same canvas. */
export type ChannelKind = "ecg" | "cascade" | "pleth" | "capnogram";

/** Everything the canvas of one channel needs to be configured. */
export interface ChannelPlan {
  readonly id: ChannelId;
  readonly kind: ChannelKind;
  readonly rect: LayoutRect;
  /** The ECG source of an `ecg` channel; `undefined` for channel 1, which follows the timeline of the machine. */
  readonly source: Ch1Source | undefined;
  /** The channel shows a dashed baseline instead of the trace. */
  readonly disconnected: boolean;
  /** Dash of the baseline. */
  readonly dash: DashPattern;
  /** Rest line in px from the top of the channel. */
  readonly baselineY: number;
  /** Px per waveform unit (mV, percent perfusion index or mmHg). */
  readonly gainPxPerUnit: number;
  readonly speedMmPerS: number;
  readonly sampleRateHz: number;
  /** Colour of the trace. */
  readonly colour: string;
  /** Colour of the dashed baseline. */
  readonly baselineColour: string;
  /** Colour of the pace marker and the sense bar of the pacer on channel 1 (OQ-344). */
  readonly paceMarkerColour: string;
  /** The CO2 scale span in mmHg; 0 for the other kinds. */
  readonly scaleMaxMmHg: number;
  /** The CO2 module initialises: the channel draws a dashed line at mid scale with the sweep (L15-CO2-001). */
  readonly initializing: boolean;
  /**
   * Clock time at which the write point is at the left edge. Channel 1 starts again from the left
   * edge at a shock, so this is the time of the last shock; 0 for the other channels (L15-MAN-026).
   */
  readonly originMs: number;
}

/** What the plan is made from. */
export interface ChannelPlanInputs {
  readonly settings: RestorableSettings;
  readonly monitoring: MonitoringView;
  readonly patient: PatientSnapshot | undefined;
  readonly palette: ScreenPalette;
  /** Clock time of the last shock delivered; `undefined` before the first (L15-MAN-026). */
  readonly shockAtMs?: number | undefined;
}

/**
 * The scale span of the CO2 channel (L15-CO2-003).
 *
 * @param monitoring - The monitoring state; its scale is `autoscale` or a span.
 * @param etco2 - The EtCO2 of the patient in mmHg, or `null`; the autoscale chooses the smallest span that fits it.
 * @returns The span in mmHg.
 */
export function co2ScaleMax(monitoring: MonitoringView, etco2: number | null): number {
  if (monitoring.co2Scale !== "autoscale") {
    return monitoring.co2Scale;
  }
  const needed = etco2 ?? 0;
  return CO2_SCALES_MMHG.find((span) => needed <= span * 0.9) ?? 100;
}

function areaOf(id: ChannelId): LayoutRect {
  switch (id) {
    case "channel1":
      return CHANNEL_AREAS.channel1;
    case "channel2":
      return CHANNEL_AREAS.channel2;
    case "channel3":
      return CHANNEL_AREAS.channel3;
  }
}

function traceColour(colours: TraceColours, key: TraceKey): string {
  switch (key) {
    case "ecg":
      return colours.ecg;
    case "spo2":
      return colours.spo2;
    case "co2":
      return colours.co2;
  }
}

function base(
  id: ChannelId,
  inputs: ChannelPlanInputs,
  colour: TraceKey,
): Pick<
  ChannelPlan,
  | "id"
  | "rect"
  | "baselineColour"
  | "paceMarkerColour"
  | "scaleMaxMmHg"
  | "initializing"
  | "originMs"
> {
  return {
    id,
    rect: areaOf(id),
    originMs: 0,
    baselineColour: traceColour(inputs.palette.baselines, colour),
    paceMarkerColour: inputs.palette.paceMarker,
    scaleMaxMmHg: 0,
    initializing: false,
  };
}

function ecgPlan(
  id: ChannelId,
  inputs: ChannelPlanInputs,
  kind: "ecg" | "cascade",
  source: Ch1Source | undefined,
  disconnected: boolean,
): ChannelPlan {
  const { height } = areaOf(id);
  return {
    ...base(id, inputs, "ecg"),
    kind,
    source,
    disconnected,
    dash: { dashPx: 13, gapPx: 13 },
    baselineY: Math.round(height * ECG_REST_SHARE),
    gainPxPerUnit: ECG_PX_PER_MV,
    speedMmPerS: ECG_SPEED_MM_PER_S,
    sampleRateHz: ECG_RATE_HZ,
    colour: traceColour(inputs.palette.traces, "ecg"),
  };
}

function plethPlan(id: ChannelId, inputs: ChannelPlanInputs): ChannelPlan {
  const { height } = areaOf(id);
  // Half-percent steps, so that the canvas is made again only when the size really changes.
  const index = Math.max(
    PLETH_AUTOSIZE_MIN_INDEX,
    Math.ceil((inputs.patient?.vitals.perfusionIndex ?? 0) * 2) / 2,
  );
  return {
    ...base(id, inputs, "spo2"),
    kind: "pleth",
    source: undefined,
    disconnected: inputs.patient?.attachments.spo2Probe !== true,
    dash: { dashPx: 13, gapPx: 13 },
    baselineY: Math.round(height * PLETH_REST_SHARE),
    gainPxPerUnit: Math.round(((height * PLETH_FILL_SHARE) / index) * 100) / 100,
    speedMmPerS: ECG_SPEED_MM_PER_S,
    sampleRateHz: PLETH_RATE_HZ,
    colour: traceColour(inputs.palette.traces, "spo2"),
  };
}

/** The dash and the colour of the baseline of a CO2 channel that is not tracing (L15-SCR-090, L15-SCR-092). */
function co2Baseline(
  phase: MonitoringView["co2Phase"],
  palette: ScreenPalette,
): Pick<ChannelPlan, "dash" | "baselineColour"> {
  if (phase === "zeroLine" || phase === "autozero") {
    return { dash: ZERO_LINE_DASH, baselineColour: palette.co2ZeroLine };
  }
  return {
    dash: phase === "initializing" ? INIT_DASH : { dashPx: 13, gapPx: 13 },
    baselineColour: traceColour(palette.baselines, "co2"),
  };
}

function capnogramPlan(id: ChannelId, inputs: ChannelPlanInputs): ChannelPlan {
  const { height } = areaOf(id);
  const scaleMax = co2ScaleMax(inputs.monitoring, inputs.patient?.vitals.etco2 ?? null);
  const { co2Phase } = inputs.monitoring;
  return {
    ...base(id, inputs, "co2"),
    kind: "capnogram",
    source: undefined,
    disconnected: co2Phase !== "monitoring" && co2Phase !== "initializing",
    ...co2Baseline(co2Phase, inputs.palette),
    // The zero line of the scale; the initialising dashes are drawn at half the span by the sampler.
    baselineY: height - CO2_MARGIN_PX,
    gainPxPerUnit: (height - 2 * CO2_MARGIN_PX) / scaleMax,
    speedMmPerS: CO2_SPEED_MM_PER_S,
    sampleRateHz: CAPNO_RATE_HZ,
    colour: traceColour(inputs.palette.traces, "co2"),
    scaleMaxMmHg: scaleMax,
    initializing: co2Phase === "initializing",
  };
}

/** Whether an ECG lead drawn in channel 2 or 3 has a signal (L15-SCR-037). */
function leadConnected(source: Ch1Source, patient: PatientSnapshot | undefined): boolean {
  return patient === undefined || ecgSignal(source, patient.attachments).kind === "ok";
}

function lowerPlan(
  id: "channel2" | "channel3",
  choice: RestorableSettings["channel2"] | RestorableSettings["channel3"],
  inputs: ChannelPlanInputs,
): ChannelPlan | undefined {
  if (choice === "none" || choice === "p1" || choice === "p2" || choice === "trend") {
    return undefined;
  }
  if (choice === "cascade") {
    return ecgPlan(id, inputs, "cascade", undefined, inputs.monitoring.ecgDisconnected);
  }
  if (choice === "spo2") {
    return plethPlan(id, inputs);
  }
  if (choice === "co2") {
    return capnogramPlan(id, inputs);
  }
  return ecgPlan(id, inputs, "ecg", choice, !leadConnected(choice, inputs.patient));
}

/**
 * The channels that are drawn and how (L15-SCR-016 to L15-SCR-018, L15-SCR-037).
 * Channel 1 is always drawn. The pressure and trend waveforms are not in 1.0
 * (docs/ideas.md) and give no trace.
 *
 * @param inputs - The settings, the monitoring state, the patient and the palette.
 * @returns The plans of the drawn channels, top to bottom.
 */
export function planChannels(inputs: ChannelPlanInputs): readonly ChannelPlan[] {
  const first = ecgPlan("channel1", inputs, "ecg", undefined, inputs.monitoring.ecgDisconnected);
  const plans: ChannelPlan[] = [{ ...first, originMs: inputs.shockAtMs ?? 0 }];
  const second = lowerPlan("channel2", inputs.settings.channel2, inputs);
  const third = lowerPlan("channel3", inputs.settings.channel3, inputs);
  if (second !== undefined) {
    plans.push(second);
  }
  if (third !== undefined) {
    plans.push(third);
  }
  return plans;
}

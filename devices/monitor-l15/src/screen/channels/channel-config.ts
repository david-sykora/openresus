import type { SweepConfig, SweepSampler } from "@openresus/device-sdk/sweep";

import { BASELINE_LINE_PX, ERASE_GAP_PX, PX_PER_MM, TRACE_LINE_PX } from "./channel-geometry.js";
import {
  createCapnogramSampler,
  createConstantSampler,
  createEcgSampler,
  createPlethSampler,
  fixedLead,
  leadFromTimeline,
} from "./channel-samplers.js";
import { createPacerMarkerSource, joinMarkerSources } from "./pacer-markers.js";
import { createSenseMarkerSource } from "./sync-markers.js";

import type { TraceSegment } from "../../monitoring/index.js";
import type { ChannelPlan } from "./channel-plan.js";
import type { SamplerSources } from "./channel-samplers.js";

/** Where a channel reads what it draws from. */
export interface ChannelSources extends SamplerSources {
  /** What channel 1 drew from when. */
  readonly timeline: () => readonly TraceSegment[];
  /** Session times of the R peaks of the QRS complexes sensed in Sync mode (L15-SYN-003). */
  readonly senseMarkersMs: () => readonly number[];
  /** Session times of the pulses the pacer delivered (L15-PAC-013). */
  readonly paceMarkersMs: () => readonly number[];
  /** Session times of the R peaks of the QRS complexes the pacer sensed (L15-PAC-029). */
  readonly paceSenseMarkersMs: () => readonly number[];
}

/** Time the write point needs to cross the channel once, in ms. */
function sweepPeriodOf(plan: ChannelPlan): number {
  return plan.rect.width / ((plan.speedMmPerS * PX_PER_MM) / 1000);
}

function samplerOf(plan: ChannelPlan, sources: ChannelSources): SweepSampler {
  switch (plan.kind) {
    case "pleth":
      return createPlethSampler(sources);
    case "capnogram":
      return plan.initializing
        ? createConstantSampler(plan.scaleMaxMmHg / 2)
        : createCapnogramSampler(sources);
    case "cascade":
      return createEcgSampler(sources, leadFromTimeline(sources.timeline), sweepPeriodOf(plan));
    case "ecg":
      return createEcgSampler(
        sources,
        plan.source === undefined ? leadFromTimeline(sources.timeline) : fixedLead(plan.source),
        0,
      );
  }
}

/**
 * The marker source of channel 1: the sense triangles of Sync mode and the pace markers and sense
 * bars of the pacer, the last two only while channel 1 shows a trace (OQ-344). The other channels have none.
 */
function markersOf(plan: ChannelPlan, sources: ChannelSources): Pick<SweepConfig, "markers"> {
  if (plan.id !== "channel1") {
    return {};
  }
  const triangles = createSenseMarkerSource(sources.senseMarkersMs, plan.colour);
  if (plan.disconnected) {
    return { markers: triangles };
  }
  const pacer = createPacerMarkerSource(
    { paceMs: sources.paceMarkersMs, senseMs: sources.paceSenseMarkersMs },
    plan.paceMarkerColour,
  );
  return { markers: joinMarkerSources([triangles, pacer]) };
}

/**
 * The sweep configuration of a channel (L15-SCR-004, L15-SCR-005, L15-SCR-061).
 * The object is new for every call: the canvas redraws the whole sweep when it
 * gets it, so make one only when the plan changed.
 *
 * @param plan - The channel plan.
 * @param sources - Where the sampler reads the patient and the timeline.
 * @returns The configuration for `SweepCanvas`.
 */
export function buildSweepConfig(plan: ChannelPlan, sources: ChannelSources): SweepConfig {
  return {
    ...markersOf(plan, sources),
    rect: plan.rect,
    pxPerMm: PX_PER_MM,
    speedMmPerS: plan.speedMmPerS,
    sampleRateHz: plan.sampleRateHz,
    sample: samplerOf(plan, sources),
    mapping: {
      gainPxPerUnit: plan.gainPxPerUnit,
      baselineY: plan.baselineY,
      minY: 1,
      maxY: plan.rect.height - 1,
    },
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour: plan.colour,
    originMs: plan.originMs,
    disconnected: plan.disconnected,
    baseline: { dash: plan.dash, lineWidth: BASELINE_LINE_PX, colour: plan.baselineColour },
  };
}

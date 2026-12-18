import type { PatientSnapshot } from "@openresus/protocol";

import { pacingOverlayOf } from "../../machine/index.js";

import type { MachineSnapshot } from "../../machine/index.js";
import type { ChannelSources } from "./channel-config.js";

/**
 * Where the samplers and the markers of the channels read the patient and the recorded times of the
 * machine (L15-SCR-063): every function reads the latest snapshot when a frame asks, so a canvas
 * made once keeps following the machine.
 *
 * @param snapshot - The machine snapshot now.
 * @param patient - The patient snapshot now.
 * @returns The sources of the channel configurations.
 */
export function createChannelSources(
  snapshot: () => MachineSnapshot,
  patient: () => PatientSnapshot | undefined,
): ChannelSources {
  return {
    patient,
    mainsHz: () => snapshot().context.setup.general.lineFilterHz,
    shockTimesMs: () => snapshot().context.therapy.shockTimesMs,
    timeline: () => snapshot().context.monitoring.ecg.timeline,
    senseMarkersMs: () => snapshot().context.therapy.senseMarkersMs,
    pacing: () => pacingOverlayOf(snapshot().context),
    paceMarkersMs: () => snapshot().context.pacer.pulses.map((pulse) => pulse.atMs),
    paceSenseMarkersMs: () => snapshot().context.pacer.senseMarkersMs,
  };
}

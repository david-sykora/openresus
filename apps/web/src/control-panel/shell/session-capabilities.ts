import { MONITOR_CAPABILITIES, monitorCapabilitiesOf } from "@openresus/protocol";
import type { MonitorCapabilities, SessionState } from "@openresus/protocol";

/** What a set of capabilities can do together: a flag is set when any of them has it. */
function unionOf(all: readonly MonitorCapabilities[]): MonitorCapabilities {
  return {
    shock: all.some((capabilities) => capabilities.shock),
    pacing: all.some((capabilities) => capabilities.pacing),
    sync: all.some((capabilities) => capabilities.sync),
    analysis: all.some((capabilities) => capabilities.analysis),
    metronome: all.some((capabilities) => capabilities.metronome),
    therapyCable: all.some((capabilities) => capabilities.therapyCable),
    batteries: all.some((capabilities) => capabilities.batteries),
  };
}

/** The union of every monitor model: what counts while no device is known (NT-01, MP-11). */
const ALL_MODELS_CAPABILITIES: MonitorCapabilities = unionOf(Object.values(MONITOR_CAPABILITIES));

/**
 * The capabilities of one monitor model, from the protocol table (never from the web registry, so
 * a model without a registry entry works). A missing or unknown model counts as the union of all
 * models, so no card disappears while the model is not known (NT-01).
 *
 * @param deviceId - The model id, `undefined` before it is known; an id the table does not know
 *   counts as the union of all models.
 * @returns What the model can do.
 */
export function modelCapabilities(deviceId: string | undefined): MonitorCapabilities {
  return (
    (deviceId === undefined ? undefined : monitorCapabilitiesOf(deviceId)) ??
    ALL_MODELS_CAPABILITIES
  );
}

/**
 * What the session as a whole can do: a flag is set when the model of any device that is part of
 * the session (a removed device is not listed) has it (NT-01, ADR 0023 decision 3, ADR 0028). With
 * no listed device, and before the session state is known, every capability counts: the union of
 * all monitor models, so no card disappears before a monitor joins.
 *
 * @param state - The session state, `undefined` before the first one arrives.
 * @returns The union of the capabilities.
 */
export function sessionCapabilities(state: SessionState | undefined): MonitorCapabilities {
  if (state === undefined || state.devices.length === 0) {
    return ALL_MODELS_CAPABILITIES;
  }
  return unionOf(state.devices.map((device) => modelCapabilities(device.deviceId)));
}

import type { DeviceId } from "./identifiers.js";

/**
 * What a monitor model can do (ADR 0023 decision 1). The flags are the model's own, written out
 * per model; a test ties each of them to the registries the server enforces
 * (`ALLOWED_DEVICE_ACTIONS`, the conditions schema and the battery slots), so the table cannot
 * drift from them.
 */
export interface MonitorCapabilities {
  /** Whether the model can deliver a shock (`defibrillate`). */
  readonly shock: boolean;
  /** Whether the model can pace (`pacingChanged`). */
  readonly pacing: boolean;
  /** Whether the model can synchronise shocks (`syncChanged`). */
  readonly sync: boolean;
  /** Whether the model analyses the rhythm (`analysisStarted`, `analysisDecided`). */
  readonly analysis: boolean;
  /** Whether the model has a CPR metronome (`cprMetronome`). */
  readonly metronome: boolean;
  /** Whether the model has a therapy cable the instructor can fault. */
  readonly therapyCable: boolean;
  /** Whether the model has batteries. */
  readonly batteries: boolean;
}

/**
 * The capabilities of every device model. Adding a device id without an entry here does not
 * compile.
 */
export const MONITOR_CAPABILITIES: Readonly<Record<DeviceId, MonitorCapabilities>> = {
  "monitor-l15": {
    shock: true,
    pacing: true,
    sync: true,
    analysis: true,
    metronome: true,
    therapyCable: true,
    batteries: true,
  },
  "monitor-c3": {
    shock: true,
    pacing: true,
    sync: true,
    analysis: true,
    metronome: true,
    therapyCable: true,
    batteries: true,
  },
  "monitor-b8": {
    shock: false,
    pacing: false,
    sync: false,
    analysis: false,
    metronome: false,
    therapyCable: false,
    batteries: false,
  },
  "monitor-d3": {
    shock: true,
    pacing: true,
    sync: true,
    analysis: true,
    metronome: true,
    therapyCable: true,
    batteries: true,
  },
  "monitor-g1": {
    shock: true,
    pacing: true,
    sync: true,
    analysis: false,
    metronome: false,
    therapyCable: false,
    batteries: false,
  },
};

// A map, so that a device id coming from outside is never used as a property name.
const CAPABILITIES_BY_DEVICE: ReadonlyMap<string, MonitorCapabilities> = new Map(
  Object.entries(MONITOR_CAPABILITIES),
);

/**
 * The capabilities of a device model.
 *
 * @param deviceId - The device model.
 * @returns The capabilities, or `undefined` for an unknown model.
 */
export function monitorCapabilitiesOf(deviceId: string): MonitorCapabilities | undefined {
  return CAPABILITIES_BY_DEVICE.get(deviceId);
}

/**
 * Whether a model can give therapy at all: it can shock or pace.
 *
 * @param capabilities - The capabilities of the model.
 */
export function hasTherapy(capabilities: MonitorCapabilities): boolean {
  return capabilities.shock || capabilities.pacing;
}

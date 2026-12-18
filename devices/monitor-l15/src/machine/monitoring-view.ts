import { advisoryOf } from "../monitoring/index.js";
import { hrSourceOf } from "./monitoring-signals.js";

import type {
  AdvisoryKind,
  Breath,
  Co2Scale,
  Spo2Parameter,
  TraceSegment,
} from "../monitoring/index.js";
import type { HrSource } from "./monitoring-signals.js";
import type { MachineSnapshot } from "./snapshot.js";

/**
 * What the screen reads of the ecg, spo2 and co2 regions (L15-SCR-063): one
 * value derived from the snapshot, so a component never matches state values
 * by itself.
 */

/** What the CO2 module is doing. */
export type Co2Phase =
  "noLine" | "initializing" | "zeroLine" | "monitoring" | "autozero" | "lineOff";

/** What the SpO2 module is doing (L15-SPO-001, L15-SPO-002, L15-SPO-005). */
export type Spo2Phase = "warmup" | "idle" | "noSensor" | "searching" | "lowPerfusion" | "measuring";

/** The monitoring state the screen draws from. */
export interface MonitoringView {
  /** Where the HR area takes its value from (L15-ECG-013). */
  readonly hrSource: HrSource;
  /** The averaged heart rate; `undefined` until the first value (L15-SCR-039). */
  readonly hrBpm: number | undefined;
  /** Time of the last QRS complex in milliseconds, for the heart symbol. */
  readonly lastQrsAtMs: number | undefined;
  /** Channel 1 shows the dashed baseline (L15-ECG-004 to L15-ECG-006, L15-SCR-037). */
  readonly ecgDisconnected: boolean;
  /** What channel 1 drew from when, oldest first. */
  readonly timeline: readonly TraceSegment[];
  /** Index of the ECG size now. */
  readonly sizeIndex: number;
  readonly spo2Phase: Spo2Phase;
  /** The parameter the SpO2 area shows (L15-SPO-006). */
  readonly spo2View: Spo2Parameter;
  /** The advisory that is active (L15-SPO-009). */
  readonly advisory: AdvisoryKind;
  /** ALARMS silenced the advisory. */
  readonly advisorySilenced: boolean;
  /** The time the pulse was lost, and the averaging time after which the values dash (L15-SPO-005). */
  readonly pulseLostAtMs: number | undefined;
  readonly averagingS: number;
  readonly co2Phase: Co2Phase;
  readonly co2Scale: Co2Scale;
  readonly breaths: readonly Breath[];
}

/** The CO2 phases that are a state of their own. */
type PlainCo2Phase = Extract<Co2Phase, "noLine" | "initializing" | "lineOff">;

const SPO2_PHASES: readonly Spo2Phase[] = [
  "warmup",
  "idle",
  "noSensor",
  "searching",
  "lowPerfusion",
  "measuring",
];

const CO2_PHASES: readonly PlainCo2Phase[] = ["noLine", "initializing", "lineOff"];

function spo2PhaseOf(snapshot: MachineSnapshot): Spo2Phase {
  return (
    SPO2_PHASES.find((phase) => snapshot.matches({ on: { spo2: { status: phase } } })) ?? "warmup"
  );
}

function co2PhaseOf(snapshot: MachineSnapshot): Co2Phase {
  const plain = CO2_PHASES.find((phase) => snapshot.matches({ on: { co2: phase } }));
  if (plain !== undefined) {
    return plain;
  }
  if (snapshot.matches({ on: { co2: { ready: "monitoring" } } })) {
    return "monitoring";
  }
  return snapshot.matches({ on: { co2: { ready: "autozero" } } }) ? "autozero" : "zeroLine";
}

function ecgDisconnectedOf(snapshot: MachineSnapshot): boolean {
  return (
    snapshot.matches({ on: { ecg: { signal: "paddlesOff" } } }) ||
    snapshot.matches({ on: { ecg: { signal: "noLeads" } } }) ||
    snapshot.matches({ on: { ecg: { signal: "lost" } } })
  );
}

/**
 * Reads the monitoring state of the machine for the screen.
 *
 * @param snapshot - The state of the machine.
 * @returns The monitoring view; before power on the regions are in their initial states.
 */
export function selectMonitoring(snapshot: MachineSnapshot): MonitoringView {
  const { context } = snapshot;
  const { ecg, spo2, co2 } = context.monitoring;
  return {
    hrSource: hrSourceOf(context),
    hrBpm: ecg.hrReady && !(context.pacer.on && context.pacer.hrDashed) ? ecg.hrBpm : undefined,
    lastQrsAtMs: ecg.lastQrsAtMs,
    ecgDisconnected: ecgDisconnectedOf(snapshot),
    timeline: ecg.timeline,
    sizeIndex: ecg.sizeIndex,
    spo2Phase: spo2PhaseOf(snapshot),
    spo2View: SPO2_VIEWS.find((view) => snapshot.matches({ on: { spo2: { view } } })) ?? "spo2",
    advisory: advisoryOf(context.patient),
    advisorySilenced: spo2.advisorySilenced,
    pulseLostAtMs: spo2.pulseLostAtMs,
    averagingS: spo2.averagingS,
    co2Phase: co2PhaseOf(snapshot),
    co2Scale: co2.scale,
    breaths: co2.breaths,
  };
}

const SPO2_VIEWS: readonly Spo2Parameter[] = ["spo2", "cohb", "methb"];

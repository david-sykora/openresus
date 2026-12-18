import { chargeStatus } from "./battery.js";
import { CHARGING_FLASH_MS } from "./constants.js";
import { isFlashOn } from "./flash.js";
import { lookupEntry, tableOf } from "./lookup.js";
import { pacerLedLit } from "./pacer-state.js";
import { syncLedLit } from "./sync-sensing.js";

import type { ChargeStatus } from "./battery.js";
import type { MachineSnapshot } from "./snapshot.js";

/** The LEDs of the front panel that the machine drives (L15-CTL-080 to L15-CTL-087, L15-CTL-010 to L15-CTL-012). */
export const LED_IDS = [
  "on",
  "shock",
  "analyze",
  "cpr",
  "sync",
  "pacer",
  "nibp",
  "alarms",
  "service",
  "auxiliary",
  "charging",
] as const;

/** The ID of an LED. */
export type LedId = (typeof LED_IDS)[number];

/** A flashing pattern; it starts with the LED on (13-statechart, "LED derivation"). */
export interface FlashPattern {
  /** Time on in milliseconds. */
  readonly onMs: number;
  /** Time off in milliseconds. */
  readonly offMs: number;
  /** Clock time in milliseconds when the pattern began. */
  readonly startedAtMs: number;
}

/** One LED at one instant. */
export interface LedState {
  /** Whether the LED is lit at the instant asked for. */
  readonly lit: boolean;
  /** The flash pattern; `undefined` for an LED that is steady or off. */
  readonly flash: FlashPattern | undefined;
}

/** All LEDs by ID. */
export type LedStates = Readonly<Record<LedId, LedState>>;

/** How the ANALYZE LED is driven by the therapy region (L15-CTL-082). */
export type AnalyzeLed = "idle" | "pushAnalyze" | "analyzing";

/** How the ALARMS LED is driven by the alarm system (L15-CTL-087). */
export type AlarmsLed = "none" | "advisory" | "silenced";

/** Which step of the machine the device is in. */
export type PowerStep = "off" | "booting" | "on";

/**
 * What the LEDs are derived from (L15-CTL-081 to L15-CTL-087). Every field is
 * read from the machine state by {@link selectLedInputs}.
 */
export interface LedInputs {
  readonly power: PowerStep;
  /** The frame with only the headers: the status LEDs light (TOP04). */
  readonly headersFrame: boolean;
  /** The first 1.1 s of the boot: the key LEDs light (TOP01, TOP05). */
  readonly lampTest: boolean;
  readonly serviceFault: boolean;
  readonly auxConnected: boolean;
  readonly charge: ChargeStatus["kind"];
  /** Clock time in milliseconds when charging began. */
  readonly chargingSinceMs: number;
  /** SHOCK flashes: a charge is present (L15-MAN-014). */
  readonly charged: boolean;
  /** Clock time in milliseconds when the charge was complete; the SHOCK flash starts then. */
  readonly chargedAtMs: number;
  /** ANALYZE: flashing at `aed.pushAnalyze`, steady at `aed.analyzing` and `aed.motion` (L15-CTL-082). */
  readonly analyze: AnalyzeLed;
  /** Clock time in milliseconds when the ANALYZE flash began, at the entry of `aed.pushAnalyze`. */
  readonly analyzeSinceMs: number;
  /** CPR is lit while the metronome runs. */
  readonly metronomeRunning: boolean;
  /** SYNC is on (L15-SYN-001). */
  readonly syncOn: boolean;
  /** Clock time in milliseconds of the last QRS sensed in Sync mode; the SYNC LED is off for 100 ms from then (L15-SYN-003). */
  readonly syncSensedAtMs: number | undefined;
  /** PACER is on (L15-CTL-020). */
  readonly pacerOn: boolean;
  /** Clock time in milliseconds of the last delivered pulse; the PACER LED is dark for 80 ms from then (L15-CTL-085). */
  readonly pacerPulseAtMs: number | undefined;
  /** NIBP is measuring (L15-CTL-086, `nibp.module.measuring`). */
  readonly nibpMeasuring: boolean;
  /** ALARMS: the COHb or MetHb advisory and whether it is silenced; the alarm system is not in 1.0 (docs/ideas.md). */
  readonly alarms: AlarmsLed;
}

const SHOCK_FLASH_ON_MS = 570;
const SHOCK_FLASH_OFF_MS = 470;
const ANALYZE_FLASH_MS = 200;
const ALARMS_FLASH_MS = 250;

const OFF: LedState = { lit: false, flash: undefined };
const STEADY: LedState = { lit: true, flash: undefined };

function flashing(onMs: number, offMs: number, startedAtMs: number, nowMs: number): LedState {
  return {
    lit: isFlashOn(onMs, offMs, startedAtMs, nowMs),
    flash: { onMs, offMs, startedAtMs },
  };
}

function steadyIf(lit: boolean): LedState {
  return lit ? STEADY : OFF;
}

function analyzeLed(mode: AnalyzeLed, sinceMs: number, nowMs: number): LedState {
  switch (mode) {
    case "idle":
      return OFF;
    case "analyzing":
      return STEADY;
    case "pushAnalyze":
      return flashing(ANALYZE_FLASH_MS, ANALYZE_FLASH_MS, sinceMs, nowMs);
  }
}

function alarmsLed(mode: AlarmsLed, nowMs: number): LedState {
  switch (mode) {
    case "none":
      return OFF;
    case "silenced":
      return STEADY;
    case "advisory":
      return flashing(ALARMS_FLASH_MS, ALARMS_FLASH_MS, 0, nowMs);
  }
}

function chargingLed(inputs: LedInputs, nowMs: number): LedState {
  switch (inputs.charge) {
    case "charging":
      return flashing(CHARGING_FLASH_MS, CHARGING_FLASH_MS, inputs.chargingSinceMs, nowMs);
    case "full":
      return STEADY;
    case "none":
    case "failed":
      return OFF;
  }
}

function keyLed(inputs: LedInputs, normal: LedState): LedState {
  if (inputs.power === "booting") {
    return steadyIf(inputs.lampTest);
  }
  return inputs.power === "on" ? normal : OFF;
}

function statusLed(inputs: LedInputs, normal: LedState): LedState {
  return inputs.headersFrame ? STEADY : normal;
}

/**
 * Derives every LED from the inputs at an instant (L15-CTL-092, L15-CTL-080 to
 * L15-CTL-090). Flash patterns start with the LED on.
 *
 * @param inputs - What the LEDs depend on.
 * @param nowMs - Clock time in milliseconds.
 * @returns The state of all LEDs.
 */
export function deriveLedsFromInputs(inputs: LedInputs, nowMs: number): LedStates {
  const running = inputs.power === "on";
  return {
    on: steadyIf(inputs.power !== "off"),
    shock: keyLed(
      inputs,
      inputs.charged
        ? flashing(SHOCK_FLASH_ON_MS, SHOCK_FLASH_OFF_MS, inputs.chargedAtMs, nowMs)
        : OFF,
    ),
    analyze: keyLed(inputs, analyzeLed(inputs.analyze, inputs.analyzeSinceMs, nowMs)),
    cpr: keyLed(inputs, steadyIf(inputs.metronomeRunning)),
    sync: keyLed(inputs, steadyIf(syncLedLit(inputs.syncOn, inputs.syncSensedAtMs, nowMs))),
    pacer: keyLed(inputs, steadyIf(pacerLedLit(inputs.pacerOn, inputs.pacerPulseAtMs, nowMs))),
    nibp: keyLed(inputs, steadyIf(inputs.nibpMeasuring)),
    alarms: keyLed(inputs, alarmsLed(inputs.alarms, nowMs)),
    service: statusLed(inputs, steadyIf(running && inputs.serviceFault)),
    auxiliary: statusLed(inputs, steadyIf(inputs.auxConnected)),
    charging: statusLed(inputs, chargingLed(inputs, nowMs)),
  };
}

/**
 * Reads what the LEDs depend on from the machine state.
 *
 * @param snapshot - The state of the machine.
 * @returns The LED inputs.
 */
export function selectLedInputs(snapshot: MachineSnapshot): LedInputs {
  const { context } = snapshot;
  const power: PowerStep = snapshot.matches("off")
    ? "off"
    : snapshot.matches("booting")
      ? "booting"
      : "on";
  return {
    power,
    headersFrame: snapshot.matches({ booting: "headers" }),
    lampTest: context.lampTest,
    serviceFault: context.selfTestFailed,
    auxConnected: context.auxConnected,
    charge: chargeStatus(context.wells, context.auxConnected).kind,
    chargingSinceMs: context.chargingSinceMs ?? 0,
    charged:
      snapshot.matches({ on: { therapy: { manual: "charged" } } }) ||
      snapshot.matches({ on: { therapy: { aed: "charged" } } }),
    chargedAtMs: context.therapy.chargedAtMs ?? 0,
    analyze: analyzeLedOf(snapshot),
    analyzeSinceMs: context.therapy.panelSinceMs,
    metronomeRunning: snapshot.matches({ on: { metronome: "running" } }),
    syncOn: context.therapy.syncOn,
    syncSensedAtMs: context.therapy.syncSensedAtMs,
    pacerOn: context.pacer.on,
    pacerPulseAtMs: context.pacer.lastPulseAtMs,
    nibpMeasuring: snapshot.matches({ on: { nibp: { module: "measuring" } } }),
    alarms: alarmsLedOf(snapshot),
  };
}

/** L15-CTL-082, L15-AED-028: ANALYZE flashes at `aed.pushAnalyze` and is steady while the analysis runs or waits for the motion to stop. */
function analyzeLedOf(snapshot: MachineSnapshot): AnalyzeLed {
  if (snapshot.matches({ on: { therapy: { aed: "pushAnalyze" } } })) {
    return "pushAnalyze";
  }
  const analysing =
    snapshot.matches({ on: { therapy: { aed: "analyzing" } } }) ||
    snapshot.matches({ on: { therapy: { aed: "motion" } } });
  return analysing ? "analyzing" : "idle";
}

/** L15-SPO-009: the ALARMS LED flashes during a COHb or MetHb advisory and turns steady when ALARMS silenced it. */
function alarmsLedOf(snapshot: MachineSnapshot): AlarmsLed {
  const advisory =
    snapshot.matches({ on: { spo2: { advisory: "cohb" } } }) ||
    snapshot.matches({ on: { spo2: { advisory: "methb" } } });
  if (!advisory) {
    return "none";
  }
  return snapshot.context.monitoring.spo2.advisorySilenced ? "silenced" : "advisory";
}

/**
 * Derives every LED from the machine state at an instant.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @returns The state of all LEDs.
 */
export function deriveLeds(snapshot: MachineSnapshot, nowMs: number): LedStates {
  return deriveLedsFromInputs(selectLedInputs(snapshot), nowMs);
}

/**
 * Reads one LED from a set of LED states.
 *
 * @param leds - The LED states.
 * @param id - The LED.
 * @returns The state of that LED.
 */
export function ledOf(leds: LedStates, id: LedId): LedState {
  return lookupEntry(tableOf<LedState>(leds), id);
}

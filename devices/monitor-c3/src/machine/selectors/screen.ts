import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../../lookup.js";

import type { StartMode } from "../../power/boot-timeline.js";
import type { MachineSnapshot } from "../snapshot.js";

/** The full screens of the power area (03 "Screens of this area", the layers of 13-statechart). */
export type ScreenName = "dark" | "splash" | "blank" | "drawing" | "home" | "shutdown";

/** The elements the progressive draw has drawn so far (C3-PWR-010 steps 5 to 8). */
export type DrawStage =
  "softkeyLine" | "softkeyLabels" | "curveArea" | "curveLabels" | "parameterArea" | "statusLine";

/** The phases of the start-up sequence in order (C3-PWR-010). */
export type StartupPhase = "dark" | "jogLight" | "splash" | "blank" | DrawStage;

/** What the screen shows as a function of the machine state. */
export interface ScreenState {
  readonly name: ScreenName;
  /** The start-up phase while the device starts up; `undefined` otherwise. */
  readonly startup: StartupPhase | undefined;
  /** The second line of the splash screen after the key that switched the device on (C3-PWR-011). */
  readonly splashModeKey: TranslationKey | undefined;
  /**
   * The texts the screen shows, in order: the three status lines of the splash (C3-PWR-011) or
   * `Shutdown...` (C3-PWR-026); none on every other screen (C3-MSG-021).
   */
  readonly textKeys: readonly TranslationKey[];
}

const SPLASH_MODE_KEYS: Readonly<Record<StartMode, TranslationKey>> = {
  monitoring: "device.monitorC3.msg.splashMonitorMode",
  aed: "device.monitorC3.msg.splashAedMode",
  manual: "device.monitorC3.msg.splashManualMode",
};

const SCREEN_PHASES = ["dark", "jogLight", "splash", "blank"] as const;

const DRAW_STAGES: readonly DrawStage[] = [
  "softkeyLine",
  "softkeyLabels",
  "curveArea",
  "curveLabels",
  "parameterArea",
  "statusLine",
];

function startupPhaseOf(snapshot: MachineSnapshot): StartupPhase | undefined {
  return (
    SCREEN_PHASES.find((phase) => snapshot.matches({ booting: phase })) ??
    DRAW_STAGES.find((stage) => snapshot.matches({ booting: { drawing: stage } }))
  );
}

function nameOfStartup(phase: StartupPhase): ScreenName {
  if (phase === "dark" || phase === "jogLight") {
    return "dark";
  }
  return phase === "splash" || phase === "blank" ? phase : "drawing";
}

/**
 * The screen of the power area: dark while off and until the splash, the splash and the blank
 * screen, the progressive draw, the home screen once the device is on and the shutdown image.
 * The splash screens do not depend on the palette (OQ-575).
 *
 * @param snapshot - The state of the machine.
 * @returns The screen, the start-up phase and the mode line of the splash.
 */
export function screenOf(snapshot: MachineSnapshot): ScreenState {
  const startup = snapshot.matches("booting") ? startupPhaseOf(snapshot) : undefined;
  if (startup !== undefined) {
    const splashModeKey =
      startup === "splash" ? entryOf(SPLASH_MODE_KEYS, snapshot.context.startMode) : undefined;
    const textKeys =
      splashModeKey === undefined
        ? []
        : [
            "device.monitorC3.msg.splashStartingSystem" as const,
            splashModeKey,
            "device.monitorC3.msg.splashSelfTest" as const,
          ];
    return { name: nameOfStartup(startup), startup, splashModeKey, textKeys };
  }
  if (snapshot.matches("on")) {
    return { name: "home", startup: undefined, splashModeKey: undefined, textKeys: [] };
  }
  if (snapshot.matches("shuttingDown")) {
    return {
      name: "shutdown",
      startup: undefined,
      splashModeKey: undefined,
      textKeys: ["device.monitorC3.msg.shutdown"],
    };
  }
  return { name: "dark", startup: undefined, splashModeKey: undefined, textKeys: [] };
}

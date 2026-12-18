import type { TranslationKey } from "@openresus/i18n";

import { selectTechnicalText } from "../../messages/message-model.js";
import { powerBlockOf } from "./power-block.js";

import type { Ecg12SendPhase } from "../../ecg12/index.js";
import type { TechnicalSelection } from "../../messages/message-model.js";
import type { StatusPhase } from "../context.js";
import type { MachineSnapshot } from "../snapshot.js";
import type { PowerBlock } from "./power-block.js";

/** The time block: the time of day and the mission time, one of them shown at a time (C3-SCR-009). */
export interface TimeBlock {
  readonly phase: StatusPhase;
  /**
   * The time of day: the injected wall clock in milliseconds since the epoch (C3-SCR-009, OQ-513).
   * The switch-on does not reset it (C3-PWR-072); the view formats it in the time zone of the host.
   */
  readonly wallEpochMs: number;
  /** Milliseconds since the switch-on press (C3-PWR-073). */
  readonly missionMs: number;
}

/** The status/alarm line (C3-ALM-005, C3-ALM-009, C3-SCR-008). */
/** The symbol of the telemetry area (C3-TX-008): the phase that is shown and whether a flashing symbol is in its lit half. */
export interface TelemetrySymbol {
  readonly phase: Exclude<Ecg12SendPhase, "idle">;
  /** `false` while a flashing symbol is in its dark half period (OQ-854). */
  readonly visible: boolean;
}

export interface StatusLine {
  /** The symbol of a 12-lead ECG transmission; `undefined` while none runs or shows its result. */
  readonly telemetry: TelemetrySymbol | undefined;
  /** The technical text with its marks and count; `undefined` shows the patient label and the time block. */
  readonly technical: TechnicalSelection | undefined;
  readonly patientLabelKey: TranslationKey;
  readonly timeBlock: TimeBlock;
  readonly powerBlock: PowerBlock;
}

/**
 * The data of the status/alarm line as a function of the machine state and the injected clocks.
 *
 * @param snapshot - The state of the machine.
 * @returns The line.
 */
function telemetryOf(snapshot: MachineSnapshot): TelemetrySymbol | undefined {
  const { phase, flashOn } = snapshot.context.ecg12Send;
  if (phase === "idle") {
    return undefined;
  }
  return { phase, visible: phase === "succeeded" || flashOn };
}

export function statusLineOf(snapshot: MachineSnapshot): StatusLine {
  const { context } = snapshot;
  return {
    telemetry: telemetryOf(snapshot),
    technical: selectTechnicalText(context.messages),
    patientLabelKey: "device.monitorC3.msg.patIdNa",
    timeBlock: {
      phase: context.ui.statusPhase,
      wallEpochMs: context.wallClock.nowEpochMs(),
      missionMs: Math.max(0, context.clock.now() - context.missionStartAt),
    },
    powerBlock: powerBlockOf(snapshot),
  };
}

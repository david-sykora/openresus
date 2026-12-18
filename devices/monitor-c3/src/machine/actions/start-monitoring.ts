import { startCo2 } from "../../monitoring/co2-channel.js";
import { reconcileEcg } from "../../monitoring/ecg-channel.js";
import { refreshAutoGain } from "../../monitoring/ecg-select.js";
import { startSpo2 } from "../../monitoring/spo2-channel.js";
import { co2InputOf, ecgInputOf, spo2InputOf } from "./channel-inputs.js";

import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../machine-event.js";
import type { ChannelResult } from "./channel-run.js";

/**
 * The channels at the start of a mission (PW10, PW11): the ECG looks at the cables on the patient,
 * `Auto` gain looks at the rhythm, and an oximeter sensor or CO2 sensor that is on starts its
 * ready time (C3-SPO-004, C3-CO2-002).
 *
 * @param context - The context of the new mission.
 * @param event - The event that completed the start-up.
 * @returns The state of the channels and their effects.
 */
export function startMonitoringSteps(context: MachineContext, event: MachineEvent): ChannelResult {
  const ecgInput = ecgInputOf(context, event);
  const ecg = reconcileEcg(context.monitoring.ecg, ecgInput, "updated");
  const spo2 = startSpo2(context.monitoring.spo2, spo2InputOf(context, event));
  const co2 = startCo2(context.monitoring.co2, co2InputOf(context, event));
  const monitoring = refreshAutoGain(
    { ...context.monitoring, ecg: ecg.state, spo2: spo2.state, co2: co2.state },
    ecgInput.patient,
    ecgInput.mode,
    ecgInput.nowMs,
    true,
  );
  return { monitoring, effects: [...ecg.effects, ...spo2.effects, ...co2.effects] };
}

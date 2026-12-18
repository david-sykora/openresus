import { assertEvent } from "xstate";

import { applyPlethSelection } from "../../monitoring/pleth-select.js";
import {
  onPulseBeat,
  onSpo2ProbeOff,
  onSpo2ProbeOn,
  onSpo2Ready,
  onSpo2Second,
  onSpo2Updated,
} from "../../monitoring/spo2-channel.js";
import { pulseInputOf, spo2InputOf } from "./channel-inputs.js";
import { channelAction } from "./channel-run.js";

import type { Spo2Channel } from "../../monitoring/channel-state.js";
import type { Spo2Step } from "../../monitoring/spo2-channel.js";
import type { MachineContext } from "../context.js";
import type { ChannelResult } from "./channel-run.js";

function result(context: MachineContext, step: Spo2Step): ChannelResult {
  return { monitoring: { ...context.monitoring, spo2: step.state }, effects: step.effects };
}

function step(
  run: (state: Spo2Channel, context: MachineContext) => Spo2Step,
): ReturnType<typeof channelAction> {
  return channelAction((context) => result(context, run(context.monitoring.spo2, context)));
}

/** The actions of the region `spo2` (SP01 to SP13). */
export const spo2Actions = {
  /** SP01, SP06: the sensor is put on. */
  spo2ProbeOn: step((state) => onSpo2ProbeOn(state)),
  /** SP04, SP05: the sensor comes off. */
  spo2ProbeOff: step((state) => onSpo2ProbeOff(state)),
  /** SP02, SP03: ready 10 s after the sensor was put on. */
  spo2Ready: channelAction((context, event) =>
    result(context, onSpo2Ready(context.monitoring.spo2, spo2InputOf(context, event))),
  ),
  /** SP07 to SP10: low perfusion, lost and returning pulse. */
  spo2Updated: channelAction((context, event) =>
    result(context, onSpo2Updated(context.monitoring.spo2, spo2InputOf(context, event))),
  ),
  /** SP12: SpO2 and PR once per second. */
  spo2Second: channelAction((context, event) =>
    result(context, onSpo2Second(context.monitoring.spo2, spo2InputOf(context, event))),
  ),
  /** SP11: a pleth pulse while no valid ECG drives the HR. */
  spo2Pulse: channelAction((context, event) =>
    result(context, onPulseBeat(context.monitoring.spo2, pulseInputOf(context, event))),
  ),
  /** SP13: the sweep row of the pleth curve menu is confirmed. */
  plethSelect: channelAction((context, event) => {
    assertEvent(event, "menu.select");
    return {
      monitoring: applyPlethSelection(context.monitoring, event.rowId, event.valueIndex),
      effects: [],
    };
  }),
};

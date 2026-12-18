import { assertEvent } from "xstate";

import {
  onCo2LineOff,
  onCo2LineOn,
  onCo2Ready,
  onCo2Update,
} from "../../monitoring/co2-channel.js";
import { applyCo2Selection } from "../../monitoring/co2-select.js";
import { co2InputOf } from "./channel-inputs.js";
import { channelAction } from "./channel-run.js";

import type { Co2Step } from "../../monitoring/co2-channel.js";
import type { MachineContext } from "../context.js";
import type { ChannelResult } from "./channel-run.js";

function result(context: MachineContext, step: Co2Step): ChannelResult {
  return { monitoring: { ...context.monitoring, co2: step.state }, effects: step.effects };
}

/** The actions of the region `co2` (CO01 to CO08). */
export const co2Actions = {
  /** CO01, CO05: the sensor is put on. */
  co2LineOn: channelAction((context) => result(context, onCo2LineOn(context.monitoring.co2))),
  /** CO03, CO04: the sensor comes off. */
  co2LineOff: channelAction((context) => result(context, onCo2LineOff(context.monitoring.co2))),
  /** CO02: the sensor is ready 5 s after it was put on. */
  co2Ready: channelAction((context) => result(context, onCo2Ready(context.monitoring.co2))),
  /** CO06: the end of an exhalation or 10 s without one. */
  co2Update: channelAction((context, event) =>
    result(context, onCo2Update(context.monitoring.co2, co2InputOf(context, event))),
  ),
  /** CO07, CO08: the unit, the scale or the sweep of the CO2 menus is confirmed. */
  co2Select: channelAction((context, event) => {
    assertEvent(event, "menu.select");
    return { monitoring: applyCo2Selection(context.monitoring, event), effects: [] };
  }),
};

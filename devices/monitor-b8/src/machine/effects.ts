import type { DeviceAction } from "@openresus/protocol";

import type { SoundEffect } from "../sound/tone-engine.js";
import type { TwelveLeadEffect } from "../twelve-lead/twelve-lead-effects.js";

/** The device reports an action to the server (`send:<action>`, for example `powerChanged`). */
export interface SendActionEffect {
  readonly type: "sendAction";
  readonly action: DeviceAction;
}

/** Every effect the machine emits; the machine itself touches no audio, DOM or network. */
export type MachineEffect = SendActionEffect | SoundEffect | TwelveLeadEffect;

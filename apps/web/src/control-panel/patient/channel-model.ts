import { bpChannel } from "./channel-bp.js";
import { scalarChannel } from "./channel-scalar.js";
import { sharedOf } from "./channel-shared.js";

import type { ChannelInputs, ChannelModel } from "./channel-types.js";
import type { ChannelKey } from "./channel-units.js";

export type { ChannelInputs, ChannelModel, FaderModel, StepperModel } from "./channel-types.js";
export type { ChannelNote, NoteKind, NoteTone } from "./channel-note.js";
export type { ChannelKey, FaderId } from "./channel-units.js";

/** The channels of the desk in the order they are drawn: HR, SpO2, NIBP, EtCO2, RR, T (MX-40). */
export const CHANNEL_KEYS: readonly ChannelKey[] = [
  "hr",
  "spo2",
  "bp",
  "etco2",
  "rr",
  "temperature",
];

/**
 * The model of the six channels of the mixing desk (MX-40..MX-42, MX-49): for each its name, value,
 * note, faders, steps and the state of every control. It is a pure function of the snapshot, the
 * values held locally, the trends, the rhythm, the units and whether the panel is joined; the
 * screen only draws it.
 *
 * @param input - What the model is made from.
 */
export function buildChannels(input: ChannelInputs): readonly ChannelModel[] {
  const shared = sharedOf(input);
  return CHANNEL_KEYS.map((key) => (key === "bp" ? bpChannel(shared) : scalarChannel(shared, key)));
}

import type { PartialNumericVitals } from "@openresus/protocol";

import { entryRequestOf } from "./channel-entry.js";
import { faderPatch, stepPatch } from "./channel-patch.js";

import type { DeskMode } from "../shell/desk-mode.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ChannelKey, ChannelModel, FaderId } from "./channel-model.js";
import type { PatchInputs } from "./channel-patch.js";
import type { ChannelActions } from "./DeskChannel.js";
import type { VitalDesk } from "./use-vital-desk.js";

/** What the actions of the desk read; the functions are called when an action runs. */
export interface DeskActionsInput {
  readonly desk: VitalDesk;
  /** What a patch is made from now; `undefined` before the first snapshot. */
  readonly inputs: () => PatchInputs | undefined;
  readonly channels: () => readonly ChannelModel[];
  /** The change time in force; "Immediate" is 0 (MX-43). */
  readonly changeTime: () => ChangeTimeMs;
  /** How a change of a numeric vital goes out (MX-54). */
  readonly mode: () => DeskMode;
  /** Adds a change as a draft; only called in `prepare` (MX-54). */
  readonly onDraft: (patch: PartialNumericVitals) => void;
  /** "Force value" (VO-03). */
  readonly onForce: () => void;
}

/** The channel of a key, if the model has one. */
export function channelOf(
  channels: readonly ChannelModel[],
  key: ChannelKey,
): ChannelModel | undefined {
  return channels.find((channel) => channel.key === key);
}

/**
 * What the channels report back to the desk (MX-43, MX-44). With the change time "Immediate" every
 * value of a drag and of a key press goes through the 300 ms coalescing and the last one is sent.
 * With another change time a drag only moves the shown value and is sent once on release; a key
 * press is coalesced like − and +, so a ramp does not restart for every flush. The − and +, and the
 * exact entry, always follow the rules of the rows they replace: coalesced, and at once. In
 * `prepare` every one of them makes a draft of the vital instead and sends nothing (MX-54).
 *
 * @param input - The state of the desk and what it reads.
 */
export function createDeskActions(input: DeskActionsInput): ChannelActions {
  const { desk } = input;
  const preparing = (): boolean => input.mode() === "prepare";
  /** A patch goes out coalesced (or at once), or becomes a draft in `prepare` (MX-54). */
  const route = (patch: PartialNumericVitals | undefined, atOnce: boolean): void => {
    if (patch === undefined) {
      return;
    }
    if (preparing()) {
      input.onDraft(patch);
    } else if (atOnce) {
      desk.pushNow(patch);
    } else {
      desk.push(patch);
    }
  };
  return {
    onInput: (key: ChannelKey, id: FaderId, value: number): void => {
      const inputs = input.inputs();
      if (inputs === undefined) {
        return;
      }
      const patch = faderPatch(key, id, value, inputs);
      if (preparing() || input.changeTime() === 0) {
        route(patch, false);
      } else {
        desk.drag(patch);
      }
    },
    onCommit: (key: ChannelKey, id: FaderId, value: number, viaPointer: boolean): void => {
      const inputs = input.inputs();
      const dragged = Object.keys(desk.dragging()).length > 0;
      if (preparing() || input.changeTime() === 0 || inputs === undefined || !dragged) {
        return;
      }
      desk.endDrag();
      route(faderPatch(key, id, value, inputs), viaPointer);
    },
    onStep: (key, scope, delta): void => {
      const inputs = input.inputs();
      if (inputs !== undefined) {
        route(stepPatch(key, scope, delta, inputs), false);
      }
    },
    onEdit: (key: ChannelKey): void => {
      const inputs = input.inputs();
      const channel = channelOf(input.channels(), key);
      if (inputs === undefined || channel === undefined) {
        return;
      }
      desk.setEntry(
        entryRequestOf(key, channel.name, inputs, (patch) => {
          route(patch, true);
        }),
      );
    },
    onForce: input.onForce,
  };
}

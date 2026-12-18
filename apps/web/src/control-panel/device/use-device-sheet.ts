import { createSignal } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import type { PendingDevices } from "./use-pending-devices.js";
import type { Accessor } from "solid-js";

/** What the add-monitor sheet shows (PV-06). */
export interface SheetRequest {
  /** The model of the link; it does not change the monitor model of the session. */
  readonly model: DeviceId;
  /** The sheet comes up at the connection section ("Show QR" of a pending slot). */
  readonly atConnection: boolean;
  /** The pending slot of `model` was made by this opening, so a change of model takes it back. */
  readonly madeSlot: boolean;
}

/** The state of the add-monitor sheet and its relation to the pending slots (PV-06, PV-07). */
export interface DeviceSheet {
  readonly request: Accessor<SheetRequest | undefined>;
  /** "+ Add a monitor": opens the sheet for a model and makes its pending slot unless it exists. */
  readonly open: (model: DeviceId) => void;
  /** "Show QR" of a pending slot: opens the sheet at the connection section for that model. */
  readonly showConnection: (model: DeviceId) => void;
  /** The instructor chose another model in the sheet: the slot of the first one is taken back if the sheet made it. */
  readonly choose: (model: DeviceId) => void;
  /** Closing by any means keeps the pending slot. */
  readonly close: () => void;
}

/**
 * The add-monitor sheet's state.
 *
 * @param pending - The pending monitor slots.
 */
export function createDeviceSheet(pending: PendingDevices): DeviceSheet {
  const [request, setRequest] = createSignal<SheetRequest | undefined>();
  return {
    request,
    open: (model): void => {
      setRequest({ model, atConnection: false, madeSlot: pending.ensure(model) });
    },
    showConnection: (model): void => {
      pending.ensure(model);
      setRequest({ model, atConnection: true, madeSlot: false });
    },
    choose: (model): void => {
      const current = request();
      if (current === undefined || current.model === model) {
        return;
      }
      if (current.madeSlot) {
        pending.cancel(current.model);
      }
      setRequest({ model, atConnection: false, madeSlot: pending.ensure(model) });
    },
    close: (): void => {
      setRequest(undefined);
    },
  };
}

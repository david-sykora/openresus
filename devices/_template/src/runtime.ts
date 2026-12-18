import { createEffect, createMemo, createRoot, createSignal } from "solid-js";
import { createActor } from "xstate";

import type { DeviceContext } from "@openresus/device-sdk";

import { isPowered, templateMachine } from "./machine/index.js";

import type { TemplateCommand } from "./command.js";
import type { MachineSnapshot, TemplateEvent } from "./machine/index.js";
import type { SetupProfile } from "./setup-profile.js";
import type { TemplateStatus } from "./status.js";
import type { Accessor } from "solid-js";

/** A running template device: the machine and the signals the view reads. */
export interface TemplateRuntime {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The status the device reports. */
  readonly status: Accessor<TemplateStatus>;
  /** Sends an event to the machine. */
  readonly send: (event: TemplateEvent) => void;
  /** Stops the machine and the reactive root. */
  readonly dispose: () => void;
}

/**
 * Reads the status of the device from the machine state.
 *
 * @param snapshot - The state of the machine.
 * @returns The status for the server.
 */
export function statusOf(snapshot: MachineSnapshot): TemplateStatus {
  return { powered: isPowered(snapshot) };
}

function sameStatus(left: TemplateStatus, right: TemplateStatus): boolean {
  return left.powered === right.powered;
}

/**
 * Starts the machine on the clock of the host and connects it to the host: the
 * status goes out whenever it changes, and the setup profile decides whether
 * the device starts powered. A real device also wires `context.patient`,
 * `context.sendAction` (for the actions in its manifest), `context.logEvent`,
 * `context.audio` and `context.rng` here.
 *
 * @param context - What the host gives the device.
 * @returns The signals of the view, `send` and `dispose`.
 */
export function createTemplateRuntime(
  context: DeviceContext<SetupProfile, TemplateCommand>,
): TemplateRuntime {
  const actor = createActor(templateMachine, { clock: context.clock });
  actor.start();
  if (context.setup.startsPowered) {
    actor.send({ type: "power.toggle" });
  }
  return createRoot((disposeRoot) => {
    const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
    const subscription = actor.subscribe((next) => {
      setSnapshot(next);
    });
    const status = createMemo(() => statusOf(snapshot()), undefined, { equals: sameStatus });
    createEffect(() => {
      context.reportStatus(status());
    });
    return {
      snapshot,
      status,
      send: (event: TemplateEvent): void => {
        actor.send(event);
      },
      dispose: (): void => {
        subscription.unsubscribe();
        actor.stop();
        disposeRoot();
      },
    };
  });
}

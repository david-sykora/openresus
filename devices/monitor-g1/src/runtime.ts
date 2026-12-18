import { createEffect, createMemo, createRoot, createSignal } from "solid-js";
import { createActor } from "xstate";

import type { DeviceContext } from "@openresus/device-sdk";
import type {
  MonitorG1DeviceCommand,
  MonitorG1SetupProfile,
  MonitorG1Status,
} from "@openresus/protocol";

import { monitorG1Machine, statusOf } from "./machine/index.js";

import type { MachineSnapshot, MonitorG1Event } from "./machine/index.js";
import type { Accessor } from "solid-js";

/** A running MonitorG1: the machine and the signals the view reads. */
export interface MonitorG1Runtime {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The status the device reports (G1-PLT-030, G1-PLT-031). */
  readonly status: Accessor<MonitorG1Status>;
  /** Sends an event to the machine. */
  readonly send: (event: MonitorG1Event) => void;
  /** Stops the machine and the reactive root. */
  readonly dispose: () => void;
}

/** Whether two statuses are the same, so an unchanged status is not reported again. */
function sameStatus(left: MonitorG1Status, right: MonitorG1Status): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** The event a command of the server is (G1-PLT-041, G1-SET-004). */
function eventOfCommand(command: MonitorG1DeviceCommand): MonitorG1Event {
  switch (command.type) {
    case "applySetupProfile":
      return { type: "setup.applied", profileId: command.profileId };
    case "setNextNibpFailure":
      return { type: "nibp.arm", kind: command.kind };
    case "failNibpNow":
      return { type: "nibp.failNow", kind: command.kind };
  }
}

/**
 * Starts the machine of MonitorG1 on the clock of the host and connects it to the host: the
 * `sendAction` of the machine goes to the server (the one `powerChanged` at the start, G1-PWR-001),
 * the commands of the server become events (G1-SET-004), the patient snapshots become events
 * (G1-PLT-001) and the status goes out whenever it changes (G1-PLT-031). The device never calls
 * the audio service (G1-ECG-010) and reads no random source.
 *
 * @param context - What the host gives the device.
 * @returns The signals of the view, `send` and `dispose`.
 */
export function createMonitorG1Runtime(
  context: DeviceContext<MonitorG1SetupProfile, MonitorG1DeviceCommand>,
): MonitorG1Runtime {
  const actor = createActor(monitorG1Machine, {
    clock: context.clock,
    input: { clock: context.clock, sendAction: context.sendAction },
  });
  actor.start();
  const stopCommands = context.commands.subscribe((command) => {
    actor.send(eventOfCommand(command));
  });
  return createRoot((disposeRoot) => {
    const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
    const subscription = actor.subscribe((next) => {
      setSnapshot(next);
    });
    createEffect(() => {
      const patient = context.patient();
      if (patient !== undefined) {
        actor.send({ type: "patient.updated", snapshot: patient });
      }
    });
    const status = createMemo(() => statusOf(snapshot().context), undefined, {
      equals: sameStatus,
    });
    createEffect(() => {
      context.reportStatus(status());
    });
    return {
      snapshot,
      status,
      send: (event: MonitorG1Event): void => {
        actor.send(event);
      },
      dispose: (): void => {
        stopCommands();
        subscription.unsubscribe();
        actor.stop();
        disposeRoot();
      },
    };
  });
}

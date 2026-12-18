import { createEffect, createSignal, on, onCleanup } from "solid-js";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { DeviceIdSchema, SessionCodeSchema } from "@openresus/protocol";
import type { ClientId } from "@openresus/protocol";

import { findDeviceDefinition } from "../devices/registry.js";
import { createSessionClient } from "../session/session-client.js";
import { joinFailureOf } from "./failure-messages.js";

import type { AppServices } from "../services/app-services.js";
import type { SessionClient } from "../session/session-types.js";
import type { PageFailure } from "./failure-messages.js";
import type { Accessor } from "solid-js";

/** The address of a device page: the raw route parameters. */
export interface DeviceAddress {
  readonly code: string;
  readonly deviceId: string;
}

/** The device is being joined. */
export interface DeviceSessionJoining {
  readonly kind: "joining";
}

/** The device joined; it can be started. */
export interface DeviceSessionReady {
  readonly kind: "ready";
  readonly client: SessionClient;
  readonly definition: AnyDeviceDefinition;
  readonly clientId: ClientId;
}

/** The device cannot be shown. */
export interface DeviceSessionFailed {
  readonly kind: "failed";
  readonly failure: PageFailure;
}

/** The participant left the training from the menu; the device is gone and can be joined again (DM-10, DM-11). */
export interface DeviceSessionLeft {
  readonly kind: "left";
  readonly definition: AnyDeviceDefinition;
}

/** What a device page shows. */
export type DeviceSessionState =
  DeviceSessionJoining | DeviceSessionReady | DeviceSessionFailed | DeviceSessionLeft;

/** The state of a device page and the two actions of the menu that change it. */
export interface DeviceSession {
  /** What the page shows. */
  readonly state: Accessor<DeviceSessionState>;
  /**
   * Leaves the training: the client is closed (`leave()`, once) and the state becomes `left`. Only a
   * device that runs can leave; the call is ignored in every other state.
   */
  readonly leave: () => void;
  /** Joins again from the state `left`, as the same device with the same client id (DM-11). */
  readonly rejoin: () => void;
}

/** Where the join writes what the page shows. */
type StateSetter = (state: DeviceSessionState) => void;

/**
 * Validates an address and joins it with a new client. It runs inside an effect: the client is
 * closed when the effect runs again or its owner is disposed.
 */
function startJoin(raw: DeviceAddress, services: AppServices, setState: StateSetter): void {
  const code = SessionCodeSchema.safeParse(raw.code);
  const deviceId = DeviceIdSchema.safeParse(raw.deviceId);
  const definition = findDeviceDefinition(raw.deviceId, services.devices);
  if (!code.success) {
    setState({ kind: "failed", failure: "invalidCode" });
    return;
  }
  if (!deviceId.success || definition === undefined) {
    setState({ kind: "failed", failure: "unknownDevice" });
    return;
  }
  setState({ kind: "joining" });
  const clientId = services.loadClientId();
  const client = createSessionClient({
    socket: services.createSocket(),
    clock: services.clock,
    clientId,
    logger: services.logger,
    analytics: services.analytics,
  });
  let active = true;
  onCleanup(() => {
    active = false;
    client.leave();
  });
  void client.joinAsDevice(code.data, deviceId.data).then((result) => {
    if (active) {
      setState(
        result.ok
          ? { kind: "ready", client, definition, clientId }
          : { kind: "failed", failure: joinFailureOf(result) },
      );
    }
  });
  // The instructor can remove the device while it runs: the page then says so
  // instead of showing a dead device, and nothing tries to join again.
  createEffect(() => {
    if (client.removed() && active) {
      setState({ kind: "failed", failure: "removed" });
    }
  });
}

/**
 * Joins the session of a device address and keeps the result in a signal. The
 * address is validated first (TS-61): an invalid code or a device the app does
 * not have fails without a network request. Leaving the page, or a change of
 * the address, closes the client. `leave()` closes it too and keeps the page on its
 * address in the state `left`; `rejoin()` joins again with a new client and the same client id.
 *
 * @param address - The route parameters.
 * @param services - What the join needs from the outside world.
 */
export function useDeviceSession(
  address: Accessor<DeviceAddress>,
  services: AppServices,
): DeviceSession {
  const [state, setState] = createSignal<DeviceSessionState>({ kind: "joining" });
  const [left, setLeft] = createSignal<AnyDeviceDefinition | undefined>(undefined);

  // Another address is another page: it does not stay in the state `left`.
  createEffect(
    on(
      address,
      () => {
        setLeft(undefined);
      },
      { defer: true },
    ),
  );

  createEffect(() => {
    const raw = address();
    const leftDefinition = left();
    if (leftDefinition === undefined) {
      startJoin(raw, services, setState);
    } else {
      setState({ kind: "left", definition: leftDefinition });
    }
  });

  return {
    state,
    leave: (): void => {
      const current = state();
      if (current.kind === "ready") {
        setLeft(current.definition);
      }
    },
    rejoin: (): void => {
      setLeft(undefined);
    },
  };
}

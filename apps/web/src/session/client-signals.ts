import { createSignal } from "solid-js";

import type { ReadonlySignal } from "@openresus/device-sdk";
import type { DeviceInstanceId, SessionInfo, SessionState } from "@openresus/protocol";

import type { ConnectionState } from "./session-types.js";

/** The signals a session client shows, each with the setter only the client uses. */
export interface ClientSignals {
  readonly state: ReadonlySignal<ConnectionState>;
  readonly setState: (state: ConnectionState) => void;
  readonly sessionState: ReadonlySignal<SessionState | undefined>;
  readonly setSessionState: (state: SessionState) => void;
  readonly session: ReadonlySignal<SessionInfo | undefined>;
  readonly setSession: (session: SessionInfo) => void;
  readonly deviceInstanceId: ReadonlySignal<DeviceInstanceId | undefined>;
  readonly setDeviceInstanceId: (id: DeviceInstanceId) => void;
  readonly removed: ReadonlySignal<boolean>;
  readonly setRemoved: (removed: boolean) => void;
  readonly timeOffsetMs: ReadonlySignal<number>;
  readonly setTimeOffset: (offsetMs: number) => void;
}

/** Creates the signals of a new session client: idle, nothing known yet, no time offset. */
export function createClientSignals(): ClientSignals {
  const [state, setState] = createSignal<ConnectionState>("idle");
  const [sessionState, setSessionState] = createSignal<SessionState | undefined>(undefined);
  const [session, setSession] = createSignal<SessionInfo | undefined>(undefined);
  const [deviceInstanceId, setDeviceInstanceId] = createSignal<DeviceInstanceId | undefined>(
    undefined,
  );
  const [removed, setRemoved] = createSignal(false);
  const [timeOffsetMs, setTimeOffset] = createSignal(0);
  return {
    state,
    setState,
    sessionState,
    setSessionState,
    session,
    setSession,
    deviceInstanceId,
    setDeviceInstanceId,
    removed,
    setRemoved,
    timeOffsetMs,
    setTimeOffset,
  };
}

import { createSignal } from "solid-js";

import type { WallClock } from "@openresus/kernel";

import { clearReplayChoice, readReplayChoice, writeReplayChoice } from "./consent-store.js";

import type { KeyValueStore } from "../app-services.js";
import type { ReplayRecording } from "./analytics-context.js";

/** What the recording switch needs from the outside. */
export interface ReplayRecordingDeps {
  /** The browser's local storage. */
  readonly store: KeyValueStore;
  /** Real time, for the 365 days of a refusal. */
  readonly wallClock: WallClock;
  /** Called when the visitor switches recording on again: the recorder is inserted. */
  readonly onSwitchOn: () => void;
}

/**
 * The recording of this page (AR-02, AR-03). Recording is on unless a refusal is
 * stored; a `granted` from the earlier consent bar counts as on. It reads the stored choice once, when
 * the page starts, and nothing is written until the visitor uses the switch.
 *
 * @param deps - Storage, clock and what to do when recording is switched on.
 */
export function createReplayRecording(deps: ReplayRecordingDeps): ReplayRecording {
  const [recording, setRecording] = createSignal(
    readReplayChoice(deps.store, deps.wallClock) !== "denied",
  );
  return {
    recording,
    switchOn: (): void => {
      clearReplayChoice(deps.store, deps.wallClock);
      setRecording(true);
      deps.onSwitchOn();
    },
    switchOff: (): void => {
      writeReplayChoice(deps.store, deps.wallClock, "denied");
      setRecording(false);
    },
  };
}

import { systemClock, systemWallClock } from "@openresus/kernel";
import type { Clock, WallClock } from "@openresus/kernel";
import { AnalyticsClientConfigSchema } from "@openresus/protocol";
import type { AnalyticsClientConfig } from "@openresus/protocol";

import { createReplayRecording } from "./replay-consent.js";
import { ReplaySwitch } from "./ReplaySwitch.js";
import { startTracker } from "./tracker-loader.js";
import { digestApiOf } from "./training-ref.js";
import { createUmamiSink } from "./umami-sink.js";

import type { KeyValueStore } from "../app-services.js";
import type { AnalyticsRuntime } from "./analytics-context.js";
import type { LoaderEnvironment } from "./tracker-loader.js";

/** What the analytics chunk needs from the page. */
export interface AnalyticsEnvironment extends LoaderEnvironment {
  /** The browser's local storage; the refusal of the recording lives here. */
  readonly store: KeyValueStore;
  /** Real time; the system's wall clock when omitted. Tests inject a fake (TS-40). */
  readonly wallClock?: WallClock;
  /** The clock of the coalescing windows; the system's clock when omitted. Tests inject a fake (AE-06, TS-40). */
  readonly clock?: Clock;
}

/**
 * Validates the `analytics` member of the client config with the protocol schema (SE-01). The entry
 * only checked its shape; nothing starts unless this accepts it.
 *
 * @param candidate - What the server sent.
 * @returns The configuration, or `undefined` when it does not match the schema.
 */
export function parseAnalytics(candidate: unknown): AnalyticsClientConfig | undefined {
  const parsed = AnalyticsClientConfigSchema.safeParse(candidate);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Starts analytics on this page (AN-05, AR-02): the tracker once the address holds no `#t=`, and the
 * recorder after it when there is a recorder and no stored refusal. It also makes the sink that reports the events
 * of the app to the tracker (AE-01); the sink holds them until the script has run and sends what is
 * left when the page is hidden. This module and everything it imports is the
 * analytics chunk; the entry loads it only when the client config says analytics is on (AN-04).
 *
 * @param config - What the server said about analytics.
 * @param environment - The page: window, document and storage.
 * @returns What the views of the entry need.
 */
export function startAnalytics(
  config: AnalyticsClientConfig,
  environment: AnalyticsEnvironment,
): AnalyticsRuntime {
  const loader = startTracker(config, environment);
  const replay =
    config.recorderUrl === undefined
      ? undefined
      : createReplayRecording({
          store: environment.store,
          wallClock: environment.wallClock ?? systemWallClock,
          onSwitchOn: (): void => {
            loader.insertRecorder();
          },
        });
  if (replay?.recording() === true) {
    loader.insertRecorder();
  }
  const sink = createUmamiSink({
    clock: environment.clock ?? systemClock,
    scope: environment.window,
    digest: digestApiOf(environment.window),
  });
  void loader.loaded.then(() => {
    sink.flush();
  });
  environment.window.addEventListener("pagehide", () => {
    sink.flush();
  });
  return { config, replay, sink, components: { ReplaySwitch } };
}

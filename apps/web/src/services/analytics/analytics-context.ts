import { createContext, useContext } from "solid-js";

import type { AnalyticsClientConfig } from "@openresus/protocol";

import type { AnalyticsSink } from "./analytics-sink.js";
import type { Accessor, Component } from "solid-js";

/** Name of the event the app sends on `window` after it removed a `#t=` fragment from the address. */
export const ADDRESS_CLEANED_EVENT = "openresus:address-cleaned";

/** The part of `location` the address gate reads. */
export interface AddressGateLocation {
  readonly hash: string;
}

/** The part of `window` the address gate uses; tests supply a small fake. */
export interface AddressGateWindow {
  readonly location: AddressGateLocation;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  dispatchEvent(event: Event): boolean;
}

/**
 * Tells the analytics address gate that the address has just been cleaned (AN-05). The control route
 * calls it after it removed the `#t=` fragment. It lives in this module, which the entry carries,
 * so the route does not pull a chunk of its own for it; without analytics nobody listens.
 *
 * @param target - The window of the page.
 */
export function announceAddressCleaned(target: AddressGateWindow): void {
  target.dispatchEvent(new Event(ADDRESS_CLEANED_EVENT));
}

/** Whether the screen is recorded, as the switch of the About dialog sees it (AR-02, AR-03). */
export interface ReplayRecording {
  /** On unless this browser stored a refusal. */
  readonly recording: Accessor<boolean>;
  /** Removes the refusal and inserts the recorder at once. */
  switchOn(): void;
  /** Stores the refusal. A recorder that already runs cannot be unloaded; it ends with the page. */
  switchOff(): void;
}

/** The views of the analytics chunk, which the entry shows without having loaded them (AN-04). */
export interface AnalyticsComponents {
  /** The switch of the About dialog (AR-03); renders nothing without a recorder. */
  readonly ReplaySwitch: Component;
}

/** Analytics after its chunk has been loaded and started. */
export interface AnalyticsRuntime {
  /** The configuration the server gave. */
  readonly config: AnalyticsClientConfig;
  /** The recording of the screen; absent when the server configured no recorder. */
  readonly replay: ReplayRecording | undefined;
  /** Reports the events of the app to the tracker (AE-01). */
  readonly sink: AnalyticsSink;
  /** The views. */
  readonly components: AnalyticsComponents;
}

/**
 * What the pages know about analytics. With analytics off the runtime stays `undefined` for the
 * life of the page and nothing else is loaded (AN-04).
 */
export interface AnalyticsState {
  /** The started analytics, from the moment its chunk has loaded and the server said it is on. */
  readonly runtime: Accessor<AnalyticsRuntime | undefined>;
}

/** The state of a page where analytics is off. */
export const ANALYTICS_OFF: AnalyticsState = {
  runtime: () => undefined,
};

/** Provided by the app root; the default is off, which is what a test without analytics sees. */
export const AnalyticsContext = createContext<AnalyticsState>(ANALYTICS_OFF);

/** The analytics state of the page. */
export function useAnalytics(): AnalyticsState {
  return useContext(AnalyticsContext);
}

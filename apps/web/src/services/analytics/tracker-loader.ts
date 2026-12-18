import type { AnalyticsClientConfig } from "@openresus/protocol";

import { whenAddressIsClean } from "./address-gate.js";
import { beforeSend } from "./mask-address.js";

import type { AddressGateWindow } from "./analytics-context.js";

/** Attribute that marks a script this module inserted, so a second start finds it (AN-05). */
const ROLE_ATTRIBUTE = "data-openresus-analytics";

/** Name of the global the tracker reads its configuration from (`window.umamiConfig`). */
const TRACKER_CONFIG_GLOBAL = "umamiConfig";

/**
 * Name of the function on `window` that the tracker's attribute `data-before-send` names. The attribute
 * works from Umami 2.18; the `beforeSend` of `window.umamiConfig` only from 3.5, so the attribute is the
 * line that holds on every supported version.
 */
export const BEFORE_SEND_GLOBAL = "openresusAnalyticsBeforeSend";

/** What the loader needs from the page. */
export interface LoaderEnvironment {
  /** The window; it holds the tracker's configuration and tells when the address is clean. */
  readonly window: AddressGateWindow;
  /** The document the scripts are inserted into. */
  readonly document: Document;
}

/** Inserts and starts the scripts of the operator's instance (AN-05, AR-03). */
export interface TrackerLoader {
  /** Resolves after the tracker is inserted, which happens once the address holds no `#t=`. */
  readonly ready: Promise<void>;
  /**
   * Resolves when the tracker script has run, or failed to load (a blocked or missing script). It never
   * rejects. Events wait for it (AE-01).
   */
  readonly loaded: Promise<void>;
  /** Inserts the recorder after the tracker; does nothing a second time or without a recorder address. */
  insertRecorder(): void;
}

/**
 * The address the tracker sends to: the directory of the script, so that an instance served under a path
 * (`https://example.org/umami/script.js`) keeps it. It stays inside the origin of the script.
 *
 * @param scriptUrl - The tracker script address.
 * @returns The origin of the script plus the path up to its last slash, without a trailing slash.
 */
export function hostUrlOf(scriptUrl: string): string {
  const { origin, pathname } = new URL(scriptUrl);
  return `${origin}${pathname.slice(0, pathname.lastIndexOf("/"))}`;
}

/** The attributes of the tracker script beyond the website id: the hook, the host and no fragment or query. */
function trackerAttributes(source: string): readonly (readonly [string, string])[] {
  return [
    ["data-before-send", BEFORE_SEND_GLOBAL],
    ["data-host-url", hostUrlOf(source)],
    ["data-exclude-hash", "true"],
    ["data-exclude-search", "true"],
  ];
}

function insertScript(
  document: Document,
  role: "tracker" | "recorder",
  source: string,
  websiteId: string,
): Promise<void> {
  if (document.querySelector(`script[${ROLE_ATTRIBUTE}="${role}"]`) !== null) {
    return Promise.resolve();
  }
  const script = document.createElement("script");
  script.defer = true;
  script.src = source;
  script.setAttribute("data-website-id", websiteId);
  script.setAttribute(ROLE_ATTRIBUTE, role);
  for (const [name, value] of role === "tracker" ? trackerAttributes(source) : []) {
    script.setAttribute(name, value);
  }
  const settled = new Promise<void>((resolve) => {
    script.addEventListener("load", () => {
      resolve();
    });
    script.addEventListener("error", () => {
      resolve();
    });
  });
  document.head.append(script);
  return settled;
}

/**
 * Starts the tracker (AN-05): once the address holds no `#t=` fragment it sets the tracker's
 * configuration, with the website id, the host and the `beforeSend` of AN-06, and inserts one
 * deferred script from the operator's instance. The script carries the hook as `data-before-send`
 * and `data-exclude-hash` and `data-exclude-search`, which hold on instances that do not read
 * `window.umamiConfig`. The recorder is inserted on request, after the
 * tracker, under the same condition (AN-07).
 *
 * @param config - What the server said about analytics.
 * @param environment - The page.
 */
export function startTracker(
  config: AnalyticsClientConfig,
  environment: LoaderEnvironment,
): TrackerLoader {
  let scriptLoaded: Promise<void> = Promise.resolve();
  const ready = whenAddressIsClean(environment.window).then(() => {
    Reflect.set(environment.window, BEFORE_SEND_GLOBAL, beforeSend);
    Reflect.set(environment.window, TRACKER_CONFIG_GLOBAL, {
      websiteId: config.websiteId,
      hostUrl: hostUrlOf(config.scriptUrl),
      beforeSend,
    });
    scriptLoaded = insertScript(
      environment.document,
      "tracker",
      config.scriptUrl,
      config.websiteId,
    );
  });
  return {
    ready,
    loaded: ready.then(() => scriptLoaded),
    insertRecorder: (): void => {
      const { recorderUrl } = config;
      if (recorderUrl === undefined) {
        return;
      }
      void ready.then(() => {
        void insertScript(environment.document, "recorder", recorderUrl, config.websiteId);
      });
    },
  };
}

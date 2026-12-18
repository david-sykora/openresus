import { silentLogger } from "../session/session-logger.js";
import { createAnalyticsGate } from "./analytics/analytics-sink.js";
import styles from "./copy-through-selection.module.css";

import type {
  HttpPostOptions,
  KeyValueStore,
  LandingServices,
  MediaQuery,
  MediaQueryChange,
} from "./app-services.js";

/** The answer where the environment has no `matchMedia` (a test DOM): no query ever matches. */
const NEVER_MATCHES: MediaQuery = {
  matches: false,
  addEventListener(): void {
    // The answer never changes.
  },
  removeEventListener(): void {
    // Nothing was subscribed.
  },
};

/** Wraps `window.matchMedia` in the small interface the app uses. */
function browserMatchMedia(query: string): MediaQuery {
  const available: unknown = Reflect.get(window, "matchMedia");
  if (typeof available !== "function") {
    return NEVER_MATCHES;
  }
  const media = window.matchMedia(query);
  const listeners = new Map<
    (event: MediaQueryChange) => void,
    (event: MediaQueryListEvent) => void
  >();
  return {
    get matches(): boolean {
      return media.matches;
    },
    addEventListener(type: "change", listener: (event: MediaQueryChange) => void): void {
      const wrapped = (): void => {
        listener({ matches: media.matches });
      };
      listeners.set(listener, wrapped);
      media.addEventListener(type, wrapped);
    },
    removeEventListener(type: "change", listener: (event: MediaQueryChange) => void): void {
      const wrapped = listeners.get(listener);
      if (wrapped !== undefined) {
        media.removeEventListener(type, wrapped);
        listeners.delete(listener);
      }
    },
  };
}

/** Opens a browser storage; the getter of `localStorage` itself throws where the browser blocks it. */
export type StorageOpener = () => Storage;

/** The storage, or `undefined` where the browser refuses it. */
function openStorage(open: StorageOpener): Storage | undefined {
  try {
    return open();
  } catch {
    // The browser blocks the storage of sites: the store keeps its values in the page.
    return undefined;
  }
}

/**
 * `localStorage` or `sessionStorage` as the app's key/value store (CP-01). Where the browser blocks
 * the storage of sites, already reading `localStorage` throws; a storage that is full or locked throws
 * on a call. The store then keeps the values in the memory of the page, so the app still starts and
 * works, and the values are lost with the page. It never throws.
 *
 * @param open - Opens the browser storage, for example `() => localStorage`.
 */
export function browserKeyStore(open: StorageOpener): KeyValueStore {
  const storage = openStorage(open);
  // Values the storage refused; they win over what the storage holds under the same key.
  const memory = new Map<string, string>();
  return {
    getItem: (key: string): string | null => {
      const kept = memory.get(key);
      if (kept !== undefined || storage === undefined) {
        return kept ?? null;
      }
      try {
        return storage.getItem(key);
      } catch {
        // The storage refuses to read: the key counts as absent.
        return null;
      }
    },
    setItem: (key: string, value: string): void => {
      try {
        if (storage === undefined) {
          memory.set(key, value);
          return;
        }
        storage.setItem(key, value);
        memory.delete(key);
      } catch {
        // The storage refuses to write (full or locked): the page keeps the value.
        memory.set(key, value);
      }
    },
    removeItem: (key: string): void => {
      memory.delete(key);
      try {
        storage?.removeItem(key);
      } catch {
        // The storage refuses to delete; the key is gone from the page, which is all that can be done.
      }
    },
  };
}

/** The part of `navigator.clipboard` the app uses. */
interface TextClipboard {
  readonly writeText: (text: string) => Promise<void>;
}

/**
 * True for a clipboard that can write text. `navigator.clipboard` is missing on a page that is
 * not in a secure context (plain HTTP on a local network), where the type says it is there.
 */
function isTextClipboard(value: unknown): value is TextClipboard {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "writeText") === "function"
  );
}

/**
 * Copies a text through a selection, for a page without the clipboard API: the text is put in a
 * hidden field, selected and copied by the browser's copy command. Returns whether the
 * browser copied it. It never throws, and it gives the focus back to the element that had it.
 */
function copyThroughSelection(text: string): boolean {
  const previous = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.setAttribute("aria-hidden", "true");
  field.className = styles["hiddenField"] ?? "";
  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, text.length);
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the copy command is the only way to copy on a page without the clipboard API (plain HTTP)
    return document.execCommand("copy");
  } catch {
    // The browser has no copy command or refuses it (no user gesture); the caller reports the
    // failed copy.
    return false;
  } finally {
    field.remove();
    if (previous instanceof HTMLElement) {
      previous.focus();
    }
  }
}

/**
 * Writes a text to the clipboard. It uses the clipboard API. Where the API is
 * absent (plain HTTP) it copies through a selection. A browser that has the API and refuses the
 * write is not second-guessed: the refusal is reported as before. The result rejects when the
 * write fails, and the call never throws, so a click handler can call it without a guard.
 */
function writeClipboardText(text: string): Promise<void> {
  const clipboard: unknown = Reflect.get(navigator, "clipboard");
  if (isTextClipboard(clipboard)) {
    return clipboard.writeText(text);
  }
  return copyThroughSelection(text)
    ? Promise.resolve()
    : Promise.reject(new Error("The clipboard is not available on this page"));
}

/** JSON headers plus any headers the caller added. The caller headers win on a repeated name. */
function postHeaders(options: HttpPostOptions): Record<string, string> {
  return { "content-type": "application/json", ...options.headers };
}

/**
 * The services of the landing page in a real browser: `fetch`, the clipboard, `matchMedia`,
 * `localStorage` and `sessionStorage`, both replaced by the memory of the page where the browser
 * blocks them. This module imports no device, socket or audio code (LB-05).
 */
export function createLandingServices(): LandingServices {
  return {
    httpGet: (path, options) =>
      options === undefined ? fetch(path) : fetch(path, { headers: options.headers }),
    httpPost: (path: string, options: HttpPostOptions): Promise<Response> =>
      fetch(path, {
        method: "POST",
        headers: postHeaders(options),
        body: JSON.stringify(options.body),
      }),
    logger: silentLogger,
    matchMedia: browserMatchMedia,
    writeClipboard: writeClipboardText,
    localStore: browserKeyStore(() => localStorage),
    sessionStore: browserKeyStore(() => sessionStorage),
    analytics: createAnalyticsGate(),
  };
}

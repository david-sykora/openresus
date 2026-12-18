import { createTestServices } from "../device-host/services.test-support.js";

import type {
  AppServices,
  KeyValueStore,
  MediaQuery,
  MediaQueryChange,
} from "../services/app-services.js";

/** A media query whose match can be flipped from a test. */
export class FlipQuery implements MediaQuery {
  public matches: boolean;
  private readonly listeners = new Set<(event: MediaQueryChange) => void>();

  public constructor(matches: boolean) {
    this.matches = matches;
  }

  public addEventListener(_type: "change", listener: (event: MediaQueryChange) => void): void {
    this.listeners.add(listener);
  }

  public removeEventListener(_type: "change", listener: (event: MediaQueryChange) => void): void {
    this.listeners.delete(listener);
  }

  /** How many listeners are subscribed now. */
  public listenerCount(): number {
    return this.listeners.size;
  }

  /** Changes the answer and tells every listener. */
  public flip(matches: boolean): void {
    this.matches = matches;
    for (const listener of this.listeners) {
      listener({ matches });
    }
  }
}

/** A key/value store that remembers what was written, with an inspectable record. */
export class RecordingStore implements KeyValueStore {
  public readonly values = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

/** Test services whose `matchMedia` answers every query with `query`, and whose store is `store`. */
export function themeServices(query: FlipQuery, store: KeyValueStore): AppServices {
  const base = createTestServices().services;
  return { ...base, matchMedia: () => query, localStore: store };
}

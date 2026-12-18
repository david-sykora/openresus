import { createEffect, createSignal, onCleanup } from "solid-js";

import { loadInstructorCatalogues } from "./instructor-catalogues.js";
import { createInstructorClient } from "./instructor-client.js";

import type { AppServices } from "../services/app-services.js";
import type { InstructorCatalogues } from "./instructor-catalogues.js";
import type { InstructorClient } from "./instructor-client.js";
import type { InstructorAddress } from "./instructor-link.js";
import type { Accessor } from "solid-js";

/** The rhythm and preset lists of the page and whether loading them failed. */
export interface CataloguesState {
  /** The lists; `undefined` until they are loaded, or when loading failed. */
  readonly catalogues: Accessor<InstructorCatalogues | undefined>;
  /** Loading the lists failed. */
  readonly failed: Accessor<boolean>;
}

/**
 * Connects to the session of an address as its instructor and closes the
 * connection when the address changes or the page is left.
 *
 * @returns The client; `undefined` while the address is not valid.
 */
export function useInstructorClient(
  address: Accessor<InstructorAddress | undefined>,
  services: AppServices,
): Accessor<InstructorClient | undefined> {
  const [client, setClient] = createSignal<InstructorClient | undefined>(undefined);
  createEffect(() => {
    const current = address();
    if (current === undefined) {
      setClient(undefined);
      return;
    }
    const created = createInstructorClient({
      socket: services.createSocket(),
      clock: services.clock,
      logger: services.logger,
      sessionId: current.sessionId,
      token: current.token,
    });
    setClient(created);
    onCleanup(() => {
      created.leave();
    });
  });
  return client;
}

/** Loads the rhythm and preset lists once for a valid address. */
export function useInstructorCatalogues(
  address: Accessor<InstructorAddress | undefined>,
  services: AppServices,
): CataloguesState {
  const [catalogues, setCatalogues] = createSignal<InstructorCatalogues | undefined>(undefined);
  const [failed, setFailed] = createSignal(false);
  createEffect(() => {
    if (address() === undefined) {
      return;
    }
    let active = true;
    void loadInstructorCatalogues(services.httpGet, services.logger).then((loaded) => {
      if (active) {
        setCatalogues(loaded);
        setFailed(loaded === undefined);
      }
    });
    onCleanup(() => {
      active = false;
    });
  });
  return { catalogues, failed };
}

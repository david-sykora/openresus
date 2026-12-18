import { createContext, createMemo, useContext } from "solid-js";

import type { EcgLeadSet } from "@openresus/protocol";

import type { InstructorSessionClient } from "../../client/instructor-session-client.js";
import type { Accessor } from "solid-js";

/** The cable of the ECG this tab saw last on the controlled monitor, which a new "on" starts from. */
export interface LastCable {
  /** The last cable other than "None" this tab saw; `undefined` when it saw none. */
  readonly cable: Accessor<EcgLeadSet | undefined>;
}

/** What a cable of the ECG is when this tab saw none: three leads. */
export const FIRST_CABLE: EcgLeadSet = "limb3";

/**
 * Remembers the last cable the snapshots showed. The memory lives as long as the run screen that
 * created it (a switch of the view does not lose it) and not longer: a reload forgets it, so the
 * first cable of a reloaded tab is again three leads.
 *
 * @param client - The instructor client whose snapshots are watched.
 */
export function createLastCable(client: InstructorSessionClient): LastCable {
  const cable = createMemo<EcgLeadSet | undefined>((previous) => {
    const seen = client.snapshot()?.attachments.ecgLeads.set;
    return seen !== undefined && seen !== "none" ? seen : previous;
  }, undefined);
  return { cable };
}

/** The memory of the run screen; the desk makes its own when it stands outside one. */
export const LastCableContext = createContext<LastCable | undefined>(undefined);

/**
 * The last-cable memory of the nearest run screen, else a new one that lives with the caller.
 *
 * @param client - The instructor client, used only when no run screen provides a memory.
 */
export function useLastCable(client: InstructorSessionClient): LastCable {
  return useContext(LastCableContext) ?? createLastCable(client);
}

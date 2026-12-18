import type { ChecklistId, EventLogEntry } from "@openresus/protocol";

/**
 * Rebuilds the selected checklist from what the event log still knows: the newest `selectChecklist`
 * entry, which the server writes when a scenario is selected or taken back.
 *
 * @param entry - The newest `selectChecklist` entry (see `latestEntryOfType`); any other entry or `undefined` means none.
 * @returns The selected checklist; `null` when none was selected or the last selection cleared it.
 */
export function rebuildChecklistId(entry: EventLogEntry | undefined): ChecklistId | null {
  return entry?.type === "selectChecklist" ? entry.payload.checklistId : null;
}

/** The checklist of the scenario of one session, kept in memory (rebuilt from the event log with the run). */
export class SessionChecklist {
  private current: ChecklistId | null;

  /**
   * @param initial - The checklist to start from; none when absent.
   */
  constructor(initial: ChecklistId | null = null) {
    this.current = initial;
  }

  /** @returns The selected checklist, `null` when none is. */
  id(): ChecklistId | null {
    return this.current;
  }

  /**
   * Takes the checklist of a selected scenario, or `null` when the scenario is taken back.
   *
   * @param checklistId - The compiled checklist, or `null` for none.
   */
  select(checklistId: ChecklistId | null): void {
    this.current = checklistId;
  }
}

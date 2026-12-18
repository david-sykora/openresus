import type { InstructorCommand } from "@openresus/protocol";

import type { CommandRefused } from "./command-outcome.js";

/** Called with a command that was not accepted and the reason (MX-84). */
export type RefusalListener = (command: InstructorCommand, outcome: CommandRefused) => void;

/** The listeners of the commands a client could not get accepted. */
export interface RefusalListeners {
  /** Adds a listener; the returned function removes it. */
  readonly subscribe: (listener: RefusalListener) => () => void;
  /** Tells every listener, in the order they were added, that a command was not accepted. */
  readonly report: (command: InstructorCommand, outcome: CommandRefused) => void;
}

/** Creates an empty set of refusal listeners. */
export function createRefusalListeners(): RefusalListeners {
  const listeners = new Set<RefusalListener>();
  return {
    subscribe: (listener): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    report: (command, outcome): void => {
      for (const listener of [...listeners]) {
        listener(command, outcome);
      }
    },
  };
}

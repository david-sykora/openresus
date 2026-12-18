import { createSignal } from "solid-js";

import type { InstructorCommand } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { refusalText } from "./refusal-text.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RefusalContext } from "./refusal-text.js";
import type { Accessor } from "solid-js";

/** The way a view sends commands of the scenario and shows why one was refused. */
export interface ScenarioCommands {
  /** An answer is awaited: the buttons are disabled until it arrives. */
  readonly busy: Accessor<boolean>;
  /** The words of the last refusal; empty when there is none. Shown in a live region. */
  readonly refusal: Accessor<string>;
  /**
   * Sends one command and waits for its answer. A command is not sent while another one is
   * awaited. Resolves to whether the session accepted it.
   */
  readonly send: (command: InstructorCommand, context?: RefusalContext) => Promise<boolean>;
}

/**
 * Creates the sender of a view of the scenario. One command is in flight at a time, like the
 * pending toggles of the other tabs, so a double tap does not send twice.
 *
 * @param client - The instructor client.
 */
export function createScenarioCommands(client: InstructorSessionClient): ScenarioCommands {
  const { t } = useTranslator();
  const [busy, setBusy] = createSignal(false);
  const [refusal, setRefusal] = createSignal("");
  return {
    busy,
    refusal,
    send: async (command, context = "other"): Promise<boolean> => {
      if (busy()) {
        return false;
      }
      setBusy(true);
      setRefusal("");
      const outcome = await client.send(command);
      setBusy(false);
      if (!outcome.ok) {
        setRefusal(refusalText(t, outcome, context));
      }
      return outcome.ok;
    },
  };
}

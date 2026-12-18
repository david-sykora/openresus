import { createMemo, createSignal } from "solid-js";

import type { InstructorCommand } from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Accessor } from "solid-js";

/** Which dialog is open for an entry: the correction of a manual entry, or a note on any entry. */
export type CorrectionMode = "amend" | "annotate";

/** The entry and the dialog that is open. */
interface OpenTarget {
  readonly seq: number;
  readonly mode: CorrectionMode;
}

/** What {@link createCorrections} needs. */
export interface CorrectionsInput {
  readonly client: InstructorSessionClient;
  /** The folded timeline; the dialog follows its item, so an amendment shows at once. */
  readonly items: Accessor<readonly TimelineItem[]>;
  /** The panel is joined and the whole log has been read. */
  readonly ready: Accessor<boolean>;
}

/** The state of the corrections of the debriefing (DB-05). */
export interface Corrections {
  /** The entry the open dialog is about; `undefined` when no dialog is open. */
  readonly item: Accessor<TimelineItem | undefined>;
  readonly mode: Accessor<CorrectionMode | undefined>;
  /** A request is in flight; the buttons wait. */
  readonly busy: Accessor<boolean>;
  /** The text of the refusal of the last command; empty when there is none. */
  readonly refusal: Accessor<string>;
  readonly ready: Accessor<boolean>;
  /**
   * Opens the dialog for an entry: the correction of a manual entry that was not taken back, a
   * note for every other entry.
   */
  readonly open: (item: TimelineItem) => void;
  readonly close: () => void;
  /** Sends a command and closes the dialog when the session accepts it; resolves `true` then. */
  readonly send: (command: InstructorCommand) => Promise<boolean>;
}

/**
 * Creates the state of the correction and note dialogs: which entry and which dialog, and how a
 * command is sent. A refusal keeps the dialog open and says so (DB-05).
 */
export function createCorrections(input: CorrectionsInput): Corrections {
  const { t } = useTranslator();
  const [target, setTarget] = createSignal<OpenTarget | undefined>(undefined);
  const [busy, setBusy] = createSignal(false);
  const [refusal, setRefusal] = createSignal("");
  const item = createMemo((): TimelineItem | undefined => {
    const current = target();
    return current === undefined
      ? undefined
      : input.items().find((candidate) => candidate.seq === current.seq);
  });
  const close = (): void => {
    setTarget(undefined);
    setRefusal("");
  };
  return {
    item,
    mode: () => (item() === undefined ? undefined : target()?.mode),
    busy,
    refusal,
    ready: input.ready,
    open: (opened): void => {
      setRefusal("");
      const amendable = opened.entry.type === "recordEvent" && !opened.retracted;
      setTarget({ seq: opened.seq, mode: amendable ? "amend" : "annotate" });
    },
    close,
    send: async (command): Promise<boolean> => {
      if (!input.ready() || busy()) {
        return false;
      }
      setBusy(true);
      setRefusal("");
      const result = await input.client.send(command);
      setBusy(false);
      if (!result.ok) {
        setRefusal(t("controlPanel.shell.refusedCommand"));
        return false;
      }
      close();
      return true;
    },
  };
}

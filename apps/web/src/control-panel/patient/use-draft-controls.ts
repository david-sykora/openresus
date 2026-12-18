import { createSignal } from "solid-js";

import type { PartialNumericVitals, Vitals } from "@openresus/protocol";

import { draftPayload } from "./draft-model.js";

import type { DeskMode } from "../shell/desk-mode.js";
import type { DeskDrafts } from "./desk-drafts.js";
import type { Accessor } from "solid-js";

/** What the controls of the drafts read from their owner; the functions are called when a control is used. */
export interface DraftControlsInput {
  readonly drafts: DeskDrafts;
  /** The patient's vitals now; `undefined` before the first snapshot. */
  readonly vitals: () => Vitals | undefined;
  /** The panel is joined; "Send" is off while it is not (MX-56). */
  readonly enabled: () => boolean;
  /** Sends `setVitals` with the change time; resolves to whether the session accepted it. */
  readonly onSendVitals: (vitals: PartialNumericVitals) => Promise<boolean>;
  /** Called with what was sent after the session accepted it, to show it until the patient has moved. */
  readonly onAccepted: (sent: PartialNumericVitals) => void;
}

/** What the bar of the drafts and the dialog of the mode switch draw and report to (MX-53, MX-56, MX-58). */
export interface DraftControls {
  /** "Send" can be pressed: the panel is joined and no send is in flight (MX-56). */
  readonly canSend: Accessor<boolean>;
  /** A `setVitals` of the drafts is in flight (`aria-busy`, MX-56). */
  readonly sending: Accessor<boolean>;
  /** The dialog of the switch to "Immediate" is open (MX-58). */
  readonly switchOpen: Accessor<boolean>;
  /** The mode was chosen: "Immediate" with drafts asks first, anything else is chosen at once (MX-58). */
  readonly chooseMode: (mode: DeskMode) => void;
  /** "Send": sends every draft as one `setVitals`. */
  readonly send: () => void;
  /** "Discard changes": removes every draft. */
  readonly discard: () => void;
  /** "Send" of the dialog: sends, then switches to "Immediate" when the session accepted it. */
  readonly sendAndSwitch: () => void;
  /** "Discard" of the dialog: removes the drafts, then switches. */
  readonly discardAndSwitch: () => void;
  /** "Cancel" of the dialog: keeps the mode and the drafts. */
  readonly cancelSwitch: () => void;
}

/** The send of the drafts: one command in flight at a time. */
interface DraftSender {
  readonly canSend: Accessor<boolean>;
  readonly sending: Accessor<boolean>;
  /** Sends every draft as one `setVitals`; resolves to whether the session accepted it. */
  readonly send: () => Promise<boolean>;
}

function createDraftSender(input: DraftControlsInput): DraftSender {
  const { drafts } = input;
  const [sending, setSending] = createSignal(false);
  const canSend = (): boolean => input.enabled() && !sending() && drafts.any();
  return {
    canSend,
    sending,
    send: async (): Promise<boolean> => {
      const vitals = input.vitals();
      if (!canSend() || vitals === undefined) {
        return false;
      }
      const sent = drafts.drafts();
      setSending(true);
      try {
        const payload = draftPayload(sent, vitals);
        const accepted = await input.onSendVitals(payload);
        if (accepted) {
          input.onAccepted(payload);
          drafts.settle(sent);
        }
        return accepted;
      } finally {
        setSending(false);
      }
    },
  };
}

/**
 * The controls of the mode and of the drafts of the desk: the choice of the mode, "Send" with one
 * send in flight at a time, "Discard changes" and the three answers of the switch dialog. A send
 * that the session refuses keeps the drafts and the mode (MX-56, MX-58).
 *
 * @param input - The drafts and what the controls read.
 */
export function createDraftControls(input: DraftControlsInput): DraftControls {
  const { drafts } = input;
  const sender = createDraftSender(input);
  const [switchOpen, setSwitchOpen] = createSignal(false);
  return {
    canSend: sender.canSend,
    sending: sender.sending,
    switchOpen,
    chooseMode: (mode: DeskMode): void => {
      if (mode === drafts.mode()) {
        return;
      }
      if (mode === "now" && drafts.any()) {
        setSwitchOpen(true);
        return;
      }
      drafts.setMode(mode);
    },
    send: (): void => {
      void sender.send();
    },
    discard: (): void => {
      drafts.discard();
    },
    sendAndSwitch: (): void => {
      setSwitchOpen(false);
      void sender.send().then((accepted) => {
        // A draft changed while the command was in flight stays, so the mode stays too.
        if (accepted && !drafts.any()) {
          drafts.setMode("now");
        }
      });
    },
    discardAndSwitch: (): void => {
      setSwitchOpen(false);
      drafts.discard();
      drafts.setMode("now");
    },
    cancelSwitch: (): void => {
      setSwitchOpen(false);
    },
  };
}

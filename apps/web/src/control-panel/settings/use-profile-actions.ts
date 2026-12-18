import {
  createFlowState,
  createProfile,
  deleteProfile,
  overwriteProfile,
  renameProfile,
} from "./profile-flows.js";

import type {
  EditorDialog,
  FlowContext,
  FlowInput,
  FlowState,
  NameError,
  Navigation,
} from "./profile-flows.js";
import type { SaveErrorKind } from "./save-error.js";
import type { Accessor } from "solid-js";

/** The questions, saves and navigation of the editor. */
export interface ProfileActions {
  readonly busy: Accessor<boolean>;
  readonly saveError: Accessor<SaveErrorKind | undefined>;
  readonly nameError: Accessor<NameError | undefined>;
  readonly dialog: Accessor<EditorDialog | undefined>;
  /** Whether unsaved changes exist. */
  readonly dirty: Accessor<boolean>;
  readonly requestProfile: (profileId: string) => void;
  readonly requestLeave: () => void;
  /** Asks before the shell switches the view; returns true when it took the navigation over. */
  readonly interceptLeave: (proceed: () => void) => boolean;
  readonly confirmDiscard: () => void;
  readonly closeDialog: () => void;
  readonly openNew: () => void;
  readonly openRename: () => void;
  readonly openDelete: () => void;
  readonly save: () => void;
  readonly saveAndApply: () => void;
  readonly confirmName: (name: string) => void;
  readonly confirmDelete: () => void;
}

/** Whether the selected profile cannot be overwritten: a built-in one, or one that was deleted. */
function readOnly(input: FlowInput): boolean {
  const loaded = input.draft.loaded();
  return loaded?.kind !== "ready" || loaded.builtin;
}

function open(state: FlowState, next: EditorDialog): void {
  state.setNameError(undefined);
  state.setSaveError(undefined);
  state.setDialog(next);
}

function navigate(input: FlowInput, state: FlowState, next: Navigation): void {
  state.setDialog(undefined);
  switch (next.kind) {
    case "leave":
      input.draft.reset();
      input.onLeave();
      break;
    case "action":
      input.draft.reset();
      next.run();
      break;
    case "profile":
      input.draft.reset();
      input.selectProfile(next.profileId);
      break;
    default: {
      const unexpected: never = next;
      throw new Error(`Unknown navigation ${JSON.stringify(unexpected)}`);
    }
  }
}

/** The handlers that ask before changes are lost and open the dialogs. */
type QuestionHandlers = Pick<
  ProfileActions,
  | "requestProfile"
  | "requestLeave"
  | "interceptLeave"
  | "confirmDiscard"
  | "closeDialog"
  | "openNew"
  | "openRename"
  | "openDelete"
>;

function createQuestions(
  input: FlowInput,
  state: FlowState,
  dirty: Accessor<boolean>,
): QuestionHandlers {
  const guarded = (next: Navigation): void => {
    if (dirty()) {
      open(state, { kind: "discard", next });
    } else {
      navigate(input, state, next);
    }
  };
  return {
    requestProfile: (profileId): void => {
      guarded({ kind: "profile", profileId });
    },
    requestLeave: (): void => {
      guarded({ kind: "leave" });
    },
    interceptLeave: (proceed): boolean => {
      if (!dirty()) {
        return false;
      }
      open(state, { kind: "discard", next: { kind: "action", run: proceed } });
      return true;
    },
    confirmDiscard: (): void => {
      const current = state.dialog();
      if (current?.kind === "discard") {
        navigate(input, state, current.next);
      }
    },
    closeDialog: (): void => {
      state.setDialog(undefined);
    },
    openNew: (): void => {
      open(state, { kind: "saveAs", thenApply: false });
    },
    openRename: (): void => {
      open(state, { kind: "rename" });
    },
    openDelete: (): void => {
      open(state, { kind: "delete" });
    },
  };
}

/** The handlers that write to the server. */
type SaveHandlers = Pick<ProfileActions, "save" | "saveAndApply" | "confirmName" | "confirmDelete">;

function createSaves(context: FlowContext): SaveHandlers {
  const { input, state } = context;
  const startSave = (thenApply: boolean): void => {
    if (readOnly(input)) {
      open(state, { kind: "saveAs", thenApply });
    } else {
      void overwriteProfile(context, thenApply);
    }
  };
  return {
    save: (): void => {
      startSave(false);
    },
    saveAndApply: (): void => {
      startSave(true);
    },
    confirmName: (name): void => {
      const current = state.dialog();
      if (current?.kind === "saveAs") {
        void createProfile(context, name, current.thenApply);
      } else if (current?.kind === "rename") {
        void renameProfile(context, name);
      }
    },
    confirmDelete: (): void => {
      void deleteProfile(context);
    },
  };
}

/**
 * The actions of the settings editor: asking before changes are lost, saving to a custom profile or
 * as a new one, applying to the device, renaming and deleting (ST-05, ST-06, ST-07).
 *
 * @param input - Service, device, draft and callbacks.
 * @returns The state of the questions and the handlers.
 */
export function createProfileActions(input: FlowInput): ProfileActions {
  const state = createFlowState();
  const dirty = (): boolean => input.draft.changed().size > 0;
  return {
    busy: state.busy,
    saveError: state.saveError,
    nameError: state.nameError,
    dialog: state.dialog,
    dirty,
    ...createQuestions(input, state, dirty),
    ...createSaves({ input, state }),
  };
}

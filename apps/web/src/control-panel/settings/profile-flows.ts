import { createSignal } from "solid-js";

import {
  DeviceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  SetupProfileIdSchema,
  SetupProfileNameSchema,
} from "@openresus/protocol";
import type { CreateSetupProfileRequest, DeviceInstanceId } from "@openresus/protocol";

import { fieldErrorsFromServerMessage } from "./field-errors.js";
import { saveErrorKind } from "./save-error.js";

import type { InstructorCommandSender } from "../patient/send-command.js";
import type { ApiFailure, ApiResult, ProfileApi } from "./profile-api.js";
import type { SaveErrorKind } from "./save-error.js";
import type { ProfileDraft } from "./use-profile-draft.js";
import type { Accessor, Setter } from "solid-js";

/** Where the instructor is going when unsaved changes are in the way. */
export type Navigation = ProfileNavigation | LeaveNavigation | ActionNavigation;

/** Switching to another profile. */
export interface ProfileNavigation {
  readonly kind: "profile";
  readonly profileId: string;
}

/** Leaving the editor. */
export interface LeaveNavigation {
  readonly kind: "leave";
}

/** Something else the shell wants to do, such as switching the tab or the pane view. */
export interface ActionNavigation {
  readonly kind: "action";
  /** Runs the switch once the instructor agreed to lose the changes. */
  readonly run: () => void;
}

/** The question the editor asks the instructor, if any. */
export type EditorDialog = SaveAsDialog | RenameDialog | DeleteDialog | DiscardDialog;

/** Asks for the name of a new profile. */
export interface SaveAsDialog {
  readonly kind: "saveAs";
  /** Apply the new profile to the device after saving. */
  readonly thenApply: boolean;
}

/** Asks for the new name of the profile. */
export interface RenameDialog {
  readonly kind: "rename";
}

/** Asks whether to delete the profile. */
export interface DeleteDialog {
  readonly kind: "delete";
}

/** Asks whether to discard the changes before going on. */
export interface DiscardDialog {
  readonly kind: "discard";
  /** Where the instructor was going. */
  readonly next: Navigation;
}

/** Why the name in a dialog was refused. */
export type NameError = "invalid" | "taken";

/** What the flows need of the editor. */
export interface FlowInput {
  readonly api: ProfileApi;
  readonly client: InstructorCommandSender;
  readonly deviceId: string;
  readonly deviceInstanceId: DeviceInstanceId;
  readonly draft: ProfileDraft;
  /** Dot paths of the fields, to place the paths of a server rejection. */
  readonly fieldPaths: readonly string[];
  /** The profile the editor edits. */
  readonly profileId: Accessor<string>;
  /** The profile the editor opened with; where it goes back to after a delete. */
  readonly initialProfileId: string;
  /** Selects a profile and loads it, without asking about unsaved changes. */
  readonly selectProfile: (profileId: string) => void;
  /** Called after the profile list changed on the server; resolves when the new list is known. */
  readonly onProfilesChanged: () => Promise<void>;
  /** Closes the editor. */
  readonly onLeave: () => void;
}

/** The signals the flows write. */
export interface FlowState {
  readonly busy: Accessor<boolean>;
  readonly setBusy: Setter<boolean>;
  readonly saveError: Accessor<SaveErrorKind | undefined>;
  readonly setSaveError: Setter<SaveErrorKind | undefined>;
  readonly nameError: Accessor<NameError | undefined>;
  readonly setNameError: Setter<NameError | undefined>;
  readonly dialog: Accessor<EditorDialog | undefined>;
  readonly setDialog: Setter<EditorDialog | undefined>;
}

/** Input and state of one editor, passed to every flow. */
export interface FlowContext {
  readonly input: FlowInput;
  readonly state: FlowState;
}

/** Creates the signals of the flows. */
export function createFlowState(): FlowState {
  const [busy, setBusy] = createSignal(false);
  const [saveError, setSaveError] = createSignal<SaveErrorKind | undefined>();
  const [nameError, setNameError] = createSignal<NameError | undefined>();
  const [dialog, setDialog] = createSignal<EditorDialog | undefined>();
  return { busy, setBusy, saveError, setSaveError, nameError, setNameError, dialog, setDialog };
}

function fail(context: FlowContext, failure: ApiFailure): void {
  context.state.setSaveError(saveErrorKind(failure));
  if (failure.code === "invalidPayload") {
    context.input.draft.setServerErrors(
      fieldErrorsFromServerMessage(failure.message, context.input.fieldPaths),
    );
  }
}

/** Runs a request with the busy flag; a duplicate name is a name error, any other failure a save error. */
async function request<TData>(
  context: FlowContext,
  send: () => Promise<ApiResult<TData>>,
): Promise<TData | undefined> {
  context.state.setBusy(true);
  context.state.setSaveError(undefined);
  const result = await send();
  context.state.setBusy(false);
  if (result.ok) {
    return result.data;
  }
  if (result.failure.code === "conflict" && context.state.dialog() !== undefined) {
    context.state.setNameError("taken");
  } else {
    fail(context, result.failure);
  }
  return undefined;
}

/**
 * Assigns a saved profile to the device and closes the editor (ST-06).
 *
 * @param context - Input and state of the editor.
 * @param profileId - The profile to apply.
 */
export async function applyToDevice(context: FlowContext, profileId: string): Promise<void> {
  const id = SetupProfileIdSchema.safeParse(profileId);
  if (!id.success) {
    return;
  }
  context.state.setBusy(true);
  const outcome = await context.input.client.send({
    type: "setDeviceSetupProfile",
    deviceInstanceId: context.input.deviceInstanceId,
    profileId: id.data,
  });
  context.state.setBusy(false);
  if (outcome.ok) {
    context.input.onLeave();
  } else {
    context.state.setSaveError("applyFailed");
  }
}

/**
 * Saves the draft over the custom profile the editor edits, then optionally applies it (ST-06).
 *
 * @param context - Input and state of the editor.
 * @param thenApply - Whether to send the profile to the device afterwards.
 */
export async function overwriteProfile(context: FlowContext, thenApply: boolean): Promise<void> {
  const { input } = context;
  const profile = input.draft.draft();
  const id = input.profileId();
  if (profile !== undefined && input.draft.changed().size > 0) {
    const saved = await request(context, () => input.api.update(id, { profile }));
    if (saved === undefined) {
      return;
    }
    input.draft.markSaved();
    await input.onProfilesChanged();
  }
  if (thenApply) {
    await applyToDevice(context, id);
  }
}

function createRequestOf(
  context: FlowContext,
  name: string,
): CreateSetupProfileRequest | undefined {
  const { input } = context;
  const profile = input.draft.draft();
  const device = DeviceIdSchema.safeParse(input.deviceId);
  const deleted = input.draft.loaded()?.kind === "deleted";
  const base = SetupProfileIdSchema.safeParse(
    deleted ? FACTORY_SETUP_PROFILE_ID : input.profileId(),
  );
  if (profile === undefined || !device.success || !base.success) {
    return undefined;
  }
  return { deviceId: device.data, name, baseProfileId: base.data, profile };
}

/**
 * Saves the draft as a new custom profile, selects it, and optionally applies it (ST-06).
 *
 * @param context - Input and state of the editor.
 * @param rawName - The name the instructor typed.
 * @param thenApply - Whether to send the new profile to the device afterwards.
 */
export async function createProfile(
  context: FlowContext,
  rawName: string,
  thenApply: boolean,
): Promise<void> {
  const name = SetupProfileNameSchema.safeParse(rawName);
  if (!name.success) {
    context.state.setNameError("invalid");
    return;
  }
  const body = createRequestOf(context, name.data);
  if (body === undefined) {
    return;
  }
  context.state.setNameError(undefined);
  const created = await request(context, () => context.input.api.create(body));
  if (created === undefined) {
    return;
  }
  context.state.setDialog(undefined);
  context.input.draft.markSaved();
  await context.input.onProfilesChanged();
  context.input.selectProfile(created.id);
  if (thenApply) {
    await applyToDevice(context, created.id);
  }
}

/**
 * Renames the custom profile the editor edits (ST-07).
 *
 * @param context - Input and state of the editor.
 * @param rawName - The new name.
 */
export async function renameProfile(context: FlowContext, rawName: string): Promise<void> {
  const name = SetupProfileNameSchema.safeParse(rawName);
  if (!name.success) {
    context.state.setNameError("invalid");
    return;
  }
  context.state.setNameError(undefined);
  const { input } = context;
  const renamed = await request(context, () =>
    input.api.update(input.profileId(), { name: name.data }),
  );
  if (renamed !== undefined) {
    context.state.setDialog(undefined);
    await input.onProfilesChanged();
  }
}

/**
 * Deletes the custom profile the editor edits (ST-07). The editor goes back to the profile it opened
 * with; when that was the deleted one, it stays on it, loads it again and says it is deleted.
 *
 * @param context - Input and state of the editor.
 */
export async function deleteProfile(context: FlowContext): Promise<void> {
  const { input } = context;
  const id = input.profileId();
  const removed = await request(context, () => input.api.remove(id));
  context.state.setDialog(undefined);
  if (removed === undefined) {
    return;
  }
  await input.onProfilesChanged();
  if (input.initialProfileId === id) {
    input.draft.reload();
  } else {
    input.selectProfile(input.initialProfileId);
  }
}

import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";

import type { DerivedSetupValue } from "@openresus/device-sdk";
import type { SessionDevice } from "@openresus/protocol";

import { defaultProfileId } from "../preparation/device-groups.js";
import { searchTexts } from "./field-view.js";
import { summariseGroups, visibleSections } from "./setup-form-model.js";
import { createProfileActions } from "./use-profile-actions.js";
import { createProfileDraft } from "./use-profile-draft.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { DraftMemory } from "./draft-memory.js";
import type { FormModel } from "./field-view.js";
import type { FormContext } from "./form-context.js";
import type { ProfileApi } from "./profile-api.js";
import type { FieldSection, FormField, GroupSummary } from "./setup-form-model.js";
import type { ProfileActions } from "./use-profile-actions.js";
import type { ProfileDraft } from "./use-profile-draft.js";
import type { Accessor } from "solid-js";

/** What the editor needs of the instructor client: the session defaults and sending commands. */
export type SettingsClient = Pick<InstructorSessionClient, "send" | "sessionState">;

/** Inputs of {@link createSettingsEditor}. */
export interface SettingsEditorInput {
  readonly client: SettingsClient;
  readonly device: SessionDevice;
  readonly api: ProfileApi;
  readonly model: FormModel;
  readonly fields: readonly FormField[];
  readonly derived: readonly DerivedSetupValue<unknown>[];
  /** Keeps the unsaved draft while the editor is not on screen (ST-05). */
  readonly memory: DraftMemory;
  readonly onProfilesChanged: () => Promise<void>;
  readonly onClose: () => void;
}

/** What the group list and the search select. */
export interface FormView {
  readonly group: Accessor<string>;
  readonly query: Accessor<string>;
  readonly setGroup: (group: string) => void;
  readonly setQuery: (query: string) => void;
}

/** The state of one open settings editor. */
export interface SettingsEditorState {
  readonly form: FormContext;
  readonly draft: ProfileDraft;
  readonly actions: ProfileActions;
  /** The profile the draft edits. */
  readonly profileId: Accessor<string>;
  readonly view: FormView;
  readonly groups: Accessor<readonly GroupSummary[]>;
  readonly sections: Accessor<readonly FieldSection[]>;
  readonly changedFields: Accessor<readonly FormField[]>;
}

/** Whether two lists of sections show the same fields, so an edit does not rebuild the rows. */
function sameSections(left: readonly FieldSection[], right: readonly FieldSection[]): boolean {
  return (
    left.length === right.length &&
    left.every((section, index) => {
      const other = right.at(index);
      return (
        other?.group === section.group &&
        other.fields.length === section.fields.length &&
        section.fields.every((field, position) => other.fields.at(position) === field)
      );
    })
  );
}

function createView(firstGroup: string): FormView {
  const [group, setGroup] = createSignal(firstGroup);
  const [query, setQuery] = createSignal("");
  return { group, query, setGroup, setQuery };
}

/**
 * The profile the editor opens with: the device's own, else the session default of its model (ST-01).
 *
 * @param client - The instructor client.
 * @param device - The device instance.
 * @returns The profile id.
 */
export function initialProfileId(client: SettingsClient, device: SessionDevice): string {
  return (
    device.setupProfileId ??
    defaultProfileId(client.sessionState()?.defaultSetupProfiles, device.deviceId)
  );
}

/**
 * Keeps the unsaved draft in the memory while the selected profile is loaded, and forgets it when
 * nothing is changed, so a layout change that mounts the editor again finds the same draft (ST-05).
 */
function rememberDraft(
  input: SettingsEditorInput,
  owner: symbol,
  draft: ProfileDraft,
  profileId: Accessor<string>,
): void {
  onCleanup(() => {
    input.memory.release(owner);
  });
  createEffect(() => {
    const current = draft.draft();
    const loaded = draft.loaded();
    if (loaded !== undefined && loaded.kind !== "failed") {
      const entry =
        current !== undefined && draft.changed().size > 0
          ? { profileId: profileId(), draft: current }
          : undefined;
      input.memory.remember(input.device.deviceInstanceId, owner, entry);
    }
  });
}

/**
 * Creates the state of the settings editor: the draft of the selected profile, the actions, the
 * view (group, search) and what is shown (ST-05).
 *
 * @param input - Client, device, service, model and callbacks.
 * @returns The state.
 */
export function createSettingsEditor(input: SettingsEditorInput): SettingsEditorState {
  const owner = Symbol(input.device.deviceInstanceId);
  const kept = input.memory.adopt(input.device.deviceInstanceId, owner);
  const first = kept?.profileId ?? initialProfileId(input.client, input.device);
  const [profileId, selectProfile] = createSignal(first);
  const draft = createProfileDraft({
    api: input.api,
    deviceId: input.device.deviceId,
    schema: input.model.schema,
    fields: input.fields,
    profileId,
    restored: kept,
  });
  rememberDraft(input, owner, draft, profileId);
  const actions = createProfileActions({
    api: input.api,
    client: input.client,
    deviceId: input.device.deviceId,
    deviceInstanceId: input.device.deviceInstanceId,
    draft,
    fieldPaths: input.fields.map((field) => field.path),
    profileId,
    initialProfileId: first,
    selectProfile,
    onProfilesChanged: input.onProfilesChanged,
    onLeave: input.onClose,
  });
  const view = createView(summariseGroups(input.fields, new Set()).at(0)?.id ?? "");
  return {
    form: {
      model: input.model,
      fields: input.fields,
      derived: input.derived,
      draft,
      canEdit: () => !actions.busy(),
    },
    draft,
    actions,
    profileId,
    view,
    groups: createMemo(() => summariseGroups(input.fields, draft.changed())),
    sections: createMemo(
      () =>
        visibleSections({
          fields: input.fields,
          selected: view.group(),
          query: view.query(),
          textsOf: (field) => searchTexts(input.model.translator, field),
        }),
      [],
      { equals: sameSections },
    ),
    changedFields: createMemo(() =>
      input.fields.filter((field) => draft.changed().has(field.path)),
    ),
  };
}

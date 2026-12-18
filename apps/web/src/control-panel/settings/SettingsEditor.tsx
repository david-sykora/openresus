import { Show, createMemo, onCleanup, untrack } from "solid-js";

import { setupProfileSchemaOf } from "@openresus/protocol";
import type { SessionDevice, SetupProfileSummary } from "@openresus/protocol";

import { findSetupForm } from "../../devices/registry.js";
import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { AREA_FRAME_TITLE_ID } from "../shell/AreaFrame.js";
import { deviceTitle } from "../shell/device-title.js";
import { useNavigationGuard } from "../shell/navigation-guard.js";
import { DerivedCards } from "./DerivedCards.js";
import { useDraftMemory } from "./draft-memory.js";
import { FieldList } from "./FieldList.js";
import { FormToolbar } from "./FormToolbar.js";
import { GroupNav } from "./GroupNav.js";
import { ProfileDialogs } from "./ProfileDialogs.js";
import styles from "./settings.module.css";
import { SettingsFooter } from "./SettingsFooter.js";
import { createSettingsEditor } from "./use-settings-editor.js";

import type { SetupFormSource } from "../../devices/registry.js";
import type { ModelNamer } from "../shell/device-title.js";
import type { ViewDensity } from "../shell/view-density.js";
import type { LoadedProfile, ProfileLoad } from "./load-profile.js";
import type { ProfileApi } from "./profile-api.js";
import type { SettingsClient, SettingsEditorState } from "./use-settings-editor.js";
import type { Component } from "solid-js";
import type { ZodType } from "zod";

/** Props of {@link SettingsEditor}. */
export interface SettingsEditorProps {
  readonly client: SettingsClient;
  /** The joined device instance whose setup is edited (ST-01). */
  readonly device: SessionDevice;
  /** The setup profile service of the session. */
  readonly api: ProfileApi;
  /** The profiles of the device's model. */
  readonly profiles: readonly SetupProfileSummary[];
  /** Names the model of a device. */
  readonly modelNameOf: ModelNamer;
  readonly density: ViewDensity;
  /** The panel is joined to the session: the profile can be sent to the device. */
  readonly enabled: boolean;
  /** Called after a profile was created, renamed, changed or deleted. */
  readonly onProfilesChanged: () => Promise<void>;
  /** Closes the editor and shows the device again. */
  readonly onClose: () => void;
}

/** Props of the editor body: the editor props and the model of the device. */
interface BodyProps extends SettingsEditorProps {
  readonly source: SetupFormSource;
  readonly schema: ZodType;
}

/** Props of the form body. */
interface FormBodyProps {
  readonly state: SettingsEditorState;
}

/** The fields, derived cards and the state of loading the profile. */
const FormBody: Component<FormBodyProps> = (props) => {
  const { t } = useTranslator();
  const loaded = (): ProfileLoad | undefined => props.state.draft.loaded();
  return (
    <Show
      when={loaded()}
      fallback={
        <p class={styles["empty"]} role="status">
          {t("controlPanel.settings.loading")}
        </p>
      }
    >
      {(result) => (
        <Show
          when={result().kind !== "failed"}
          fallback={
            <p class={styles["fieldError"]} role="alert">
              {t("controlPanel.settings.loadFailed")}
            </p>
          }
        >
          <DerivedCards form={props.state.form} />
          <FieldList
            form={props.state.form}
            sections={props.state.sections()}
            headings={props.state.view.query().trim() !== ""}
          />
        </Show>
      )}
    </Show>
  );
};

/** The custom profile the editor edits, when it edits one: it can be renamed and deleted. */
function customProfileOf(state: SettingsEditorState): LoadedProfile | undefined {
  const result = state.draft.loaded();
  return result?.kind === "ready" && !result.builtin ? result : undefined;
}

/** Saving needs the selected profile: loaded, or known to be deleted (then it is saved as a new one). */
function profileIsReady(state: SettingsEditorState): boolean {
  const kind = state.draft.loaded()?.kind;
  return kind === "ready" || kind === "deleted";
}

/** Props of the parts of the editor that need the editor state. */
interface StateProps {
  readonly state: SettingsEditorState;
  readonly profiles: readonly SetupProfileSummary[];
  readonly deviceLabel: string;
  readonly enabled: boolean;
}

/** The profile select and search above the form, and the form itself. */
const EditorMain: Component<StateProps> = (props) => {
  return (
    <div class={styles["main"]}>
      <FormToolbar
        profiles={props.profiles}
        profileId={props.state.profileId()}
        managed={customProfileOf(props.state) !== undefined}
        canCreate={profileIsReady(props.state)}
        query={props.state.view.query()}
        disabled={props.state.actions.busy()}
        onProfile={props.state.actions.requestProfile}
        onQuery={props.state.view.setQuery}
        onNew={props.state.actions.openNew}
        onRename={props.state.actions.openRename}
        onDelete={props.state.actions.openDelete}
      />
      <FormBody state={props.state} />
    </div>
  );
};

/** The footer with the save buttons, and the questions it can open. */
const EditorFooter: Component<StateProps> = (props) => {
  const { t } = useTranslator();
  const custom = (): LoadedProfile | undefined => customProfileOf(props.state);
  const ready = (): boolean => profileIsReady(props.state);
  return (
    <>
      <SettingsFooter
        changedFields={props.state.changedFields()}
        deviceLabel={props.deviceLabel}
        valid={props.state.draft.valid()}
        busy={props.state.actions.busy()}
        canSave={ready() && (props.state.actions.dirty() || custom() === undefined)}
        canApply={ready() && props.enabled}
        error={props.state.actions.saveError()}
        onDiscard={props.state.draft.reset}
        onSave={props.state.actions.save}
        onSaveAndApply={props.state.actions.saveAndApply}
      />
      <ProfileDialogs
        dialog={props.state.actions.dialog()}
        initialName={custom()?.name ?? ""}
        profileName={custom()?.name ?? ""}
        changesText={t("controlPanel.settings.changes", {
          count: props.state.draft.changed().size,
        })}
        nameError={props.state.actions.nameError()}
        busy={props.state.actions.busy()}
        onClose={props.state.actions.closeDialog}
        onConfirmName={props.state.actions.confirmName}
        onConfirmDelete={props.state.actions.confirmDelete}
        onConfirmDiscard={props.state.actions.confirmDiscard}
      />
    </>
  );
};

const EditorBody: Component<BodyProps> = (props) => {
  const translator = useTranslator();
  const memory = useDraftMemory();
  const state = untrack(() =>
    createSettingsEditor({
      client: props.client,
      device: props.device,
      api: props.api,
      model: { schema: props.schema, labels: props.source.labels, translator },
      fields: props.source.fields,
      derived: props.source.derivedValues,
      memory,
      onProfilesChanged: props.onProfilesChanged,
      onClose: props.onClose,
    }),
  );
  const guard = useNavigationGuard();
  onCleanup(guard.register(state.actions.interceptLeave));
  const deviceLabel = (): string => deviceTitle(props.device, props.modelNameOf);
  return (
    <section
      class={styles["editor"]}
      data-density={props.density}
      aria-labelledby={AREA_FRAME_TITLE_ID}
    >
      <div class={styles["body"]}>
        <GroupNav
          model={state.form.model}
          groups={state.groups()}
          selected={state.view.group()}
          compact={props.density === "compact"}
          onSelect={state.view.setGroup}
        />
        <EditorMain
          state={state}
          profiles={props.profiles}
          deviceLabel={deviceLabel()}
          enabled={props.enabled}
        />
      </div>
      <EditorFooter
        state={state}
        profiles={props.profiles}
        deviceLabel={deviceLabel()}
        enabled={props.enabled}
      />
    </section>
  );
};

/**
 * The device settings editor: a form generated from the field descriptors of the device model, a
 * profile select, derived values with shortcuts, and the footer that saves and applies.
 */
export const SettingsEditor: Component<SettingsEditorProps> = (props) => {
  const { t } = useTranslator();
  const services = useServices();
  const found = createMemo(() => {
    const source = findSetupForm(props.device.deviceId, services.devices);
    const schema = setupProfileSchemaOf(props.device.deviceId);
    return source === undefined || schema === undefined ? undefined : { source, schema };
  });
  return (
    <Show
      when={found()}
      fallback={
        <p class={styles["empty"]} role="status">
          {t("controlPanel.settings.unsupported")}
        </p>
      }
    >
      {(model) => <EditorBody {...props} source={model().source} schema={model().schema} />}
    </Show>
  );
};

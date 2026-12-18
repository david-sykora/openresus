import { Show, createEffect, createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./settings.module.css";

import type { EditorDialog, NameError } from "./profile-flows.js";
import type { Component } from "solid-js";

/** Props of {@link ProfileDialogs}. */
export interface ProfileDialogsProps {
  readonly dialog: EditorDialog | undefined;
  /** The name the dialog starts with (the current name when renaming). */
  readonly initialName: string;
  /** The name of the profile, for the delete question. */
  readonly profileName: string;
  /** What is unsaved, as a phrase ("2 changes"), for the discard question. */
  readonly changesText: string;
  readonly nameError: NameError | undefined;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onConfirmName: (name: string) => void;
  readonly onConfirmDelete: () => void;
  readonly onConfirmDiscard: () => void;
}

/** Props of the name dialog. */
interface NameDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly initialName: string;
  readonly error: NameError | undefined;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (name: string) => void;
}

/** Props of the name field and its buttons. */
interface NameFormProps {
  readonly name: string;
  readonly error: NameError | undefined;
  readonly busy: boolean;
  readonly onName: (name: string) => void;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

const NameForm: Component<NameFormProps> = (props) => {
  const { t } = useTranslator();
  const errorText = (): string | undefined => {
    if (props.error === "taken") {
      return t("controlPanel.settings.saveAs.nameTaken");
    }
    return props.error === "invalid" ? t("controlPanel.settings.saveAs.nameInvalid") : undefined;
  };
  return (
    <div class={styles["dialogForm"]}>
      <label class={styles["dialogLabel"]} for="settings-name">
        {t("controlPanel.settings.saveAs.name")}
      </label>
      <input
        id="settings-name"
        data-analytics-mask=""
        type="text"
        class={styles["search"]}
        aria-describedby="settings-name-hint"
        aria-invalid={props.error !== undefined}
        value={props.name}
        onInput={(event) => {
          props.onName(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            props.onConfirm();
          }
        }}
      />
      <p id="settings-name-hint" class={styles["fieldHint"]}>
        {t("controlPanel.settings.saveAs.hint")}
      </p>
      <Show when={errorText()}>
        {(text) => (
          <p class={styles["fieldError"]} role="alert">
            {text()}
          </p>
        )}
      </Show>
      <div class={styles["dialogActions"]}>
        <Button
          label={t("controlPanel.settings.saveAs.cancel")}
          variant="secondary"
          onClick={props.onClose}
        />
        <Button
          label={t("controlPanel.settings.saveAs.confirm")}
          variant="primary"
          busy={props.busy}
          onClick={props.onConfirm}
        />
      </div>
    </div>
  );
};

const NameDialog: Component<NameDialogProps> = (props) => {
  const { t } = useTranslator();
  const [name, setName] = createSignal("");
  createEffect(() => {
    if (props.open) {
      setName(props.initialName);
    }
  });
  return (
    <Dialog
      open={props.open}
      title={props.title}
      titleId="settings-name-title"
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
    >
      <NameForm
        name={name()}
        error={props.error}
        busy={props.busy}
        onName={setName}
        onClose={props.onClose}
        onConfirm={() => {
          props.onConfirm(name());
        }}
      />
    </Dialog>
  );
};

/** Props of the confirmation dialog. */
interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly titleId: string;
  readonly body: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly danger: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

const ConfirmDialog: Component<ConfirmDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      title={props.title}
      titleId={props.titleId}
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
    >
      <p>{props.body}</p>
      <div class={styles["dialogActions"]}>
        <Button label={props.cancel} variant="secondary" onClick={props.onClose} />
        <Button
          label={props.confirm}
          variant={props.danger ? "danger" : "primary"}
          busy={props.busy}
          onClick={props.onConfirm}
        />
      </div>
    </Dialog>
  );
};

/**
 * The questions of the editor: the name of a new profile, the new name of a profile, deleting a
 * profile and discarding changes (ST-05, ST-06, ST-07).
 */
export const ProfileDialogs: Component<ProfileDialogsProps> = (props) => {
  const { t } = useTranslator();
  const kind = (): string | undefined => props.dialog?.kind;
  const named = (): boolean => kind() === "saveAs" || kind() === "rename";
  return (
    <>
      <NameDialog
        open={named()}
        title={
          kind() === "rename"
            ? t("controlPanel.settings.rename.title")
            : t("controlPanel.settings.saveAs.title")
        }
        initialName={kind() === "rename" ? props.initialName : ""}
        error={props.nameError}
        busy={props.busy}
        onClose={props.onClose}
        onConfirm={props.onConfirmName}
      />
      <ConfirmDialog
        open={kind() === "delete"}
        title={t("controlPanel.settings.delete.title")}
        titleId="settings-delete-title"
        body={t("controlPanel.settings.delete.body", { name: props.profileName })}
        confirm={t("controlPanel.settings.delete.confirm")}
        cancel={t("controlPanel.settings.saveAs.cancel")}
        danger
        busy={props.busy}
        onClose={props.onClose}
        onConfirm={props.onConfirmDelete}
      />
      <ConfirmDialog
        open={kind() === "discard"}
        title={t("controlPanel.settings.discard.title")}
        titleId="settings-discard-title"
        body={t("controlPanel.settings.discard.body", { changes: props.changesText })}
        confirm={t("controlPanel.settings.discard.confirm")}
        cancel={t("controlPanel.settings.discard.cancel")}
        danger={false}
        busy={false}
        onClose={props.onClose}
        onConfirm={props.onConfirmDiscard}
      />
    </>
  );
};

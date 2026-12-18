import { createSignal } from "solid-js";

import type { SetupProfileSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { MenuButton } from "../../ui/MenuButton.js";
import { Select } from "../../ui/Select.js";
import { profileSelectOptions } from "./profile-options.js";
import styles from "./settings.module.css";

import type { MenuAction } from "../../ui/MenuButton.js";
import type { Component } from "solid-js";

/** Props of {@link FormToolbar}. */
export interface FormToolbarProps {
  readonly profiles: readonly SetupProfileSummary[];
  readonly profileId: string;
  /** The selected profile is a custom one: it can be renamed and deleted. */
  readonly managed: boolean;
  /** The selected profile is loaded, so a new profile can be made from its draft. */
  readonly canCreate: boolean;
  readonly query: string;
  readonly disabled: boolean;
  readonly onProfile: (profileId: string) => void;
  readonly onQuery: (query: string) => void;
  readonly onNew: () => void;
  readonly onRename: () => void;
  readonly onDelete: () => void;
}

/** Profile actions: "New profile…" for every profile, rename and delete for custom ones only (ST-07). */
function profileActions(
  props: FormToolbarProps,
  labels: Record<"new" | "rename" | "delete", string>,
): MenuAction[] {
  const create: MenuAction = {
    id: "new",
    label: labels.new,
    disabled: !props.canCreate,
    onSelect: props.onNew,
  };
  if (!props.managed) {
    return [create];
  }
  return [
    create,
    { id: "rename", label: labels.rename, onSelect: props.onRename },
    { id: "delete", label: labels.delete, onSelect: props.onDelete },
  ];
}

/**
 * The top row of the form: the profile select with its menu and the search field (ST-07).
 */
export const FormToolbar: Component<FormToolbarProps> = (props) => {
  const { t } = useTranslator();
  const [resync, setResync] = createSignal(0);
  return (
    <div class={styles["toolbar"]}>
      <div class={styles["profileGroup"]}>
        <Select
          id="settings-profile"
          label={t("controlPanel.settings.profile")}
          value={props.profileId}
          options={profileSelectOptions(t, props.profiles, props.profileId)}
          disabled={props.disabled}
          resync={resync()}
          onChange={(profileId) => {
            props.onProfile(profileId);
            setResync((count) => count + 1);
          }}
        />
        <MenuButton
          label={t("controlPanel.settings.profileMenu")}
          text={t("controlPanel.settings.profileMenuGlyph")}
          menuId="settings-profile-menu"
          actions={profileActions(props, {
            new: t("controlPanel.settings.profileNew"),
            rename: t("controlPanel.settings.profileRename"),
            delete: t("controlPanel.settings.profileDelete"),
          })}
        />
      </div>
      <input
        type="search"
        data-analytics-mask=""
        class={styles["search"]}
        aria-label={t("controlPanel.settings.search")}
        placeholder={t("controlPanel.settings.search")}
        value={props.query}
        onInput={(event) => {
          props.onQuery(event.currentTarget.value);
        }}
      />
    </div>
  );
};

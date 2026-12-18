import { Show, createEffect, createSignal } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { silentDeviceLink, sessionModelLink } from "../../landing/links.js";
import { Button } from "../../ui/Button.js";
import { CopyButton } from "../../ui/CopyButton.js";
import { Dialog } from "../../ui/Dialog.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import { QrCode } from "../../ui/QrCode.js";
import { Select } from "../../ui/Select.js";
import { sendDefaultProfile } from "../preparation/commands.js";
import { defaultProfileId } from "../preparation/device-groups.js";
import { profileSelectOptions } from "../settings/profile-options.js";
import styles from "./device.module.css";
import { ModelChoiceCards } from "./ModelChoiceCards.js";
import { ProfileExplainerDialog } from "./ProfileExplainerDialog.js";
import { SheetSection } from "./SheetSection.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { SheetRequest } from "./use-device-sheet.js";
import type { ModelProfiles } from "./use-model-profiles.js";
import type { Component } from "solid-js";

/** Props of {@link AddMonitorSheet}. */
export interface AddMonitorSheetProps {
  readonly request: SheetRequest | undefined;
  readonly client: InstructorSessionClient;
  readonly profiles: ModelProfiles;
  readonly sessionCode: string;
  /** The panel is joined; the profile cannot be set otherwise. */
  readonly enabled: boolean;
  readonly onChoose: (model: DeviceId) => void;
  readonly onClose: () => void;
}

/** Props of the body of the sheet, which exists only while the sheet is open. */
interface BodyProps extends AddMonitorSheetProps {
  readonly request: SheetRequest;
}

/** Section 2: the profile of the chosen model, which becomes the session default of that model (PV-06). */
const ProfileSection: Component<BodyProps> = (props) => {
  const { t } = useTranslator();
  const [explaining, setExplaining] = createSignal(false);
  const current = (): string =>
    defaultProfileId(props.client.sessionState()?.defaultSetupProfiles, props.request.model);
  return (
    <SheetSection
      number={2}
      title={t("controlPanel.device.sheet.profileTitle")}
      hint={t("controlPanel.device.sheet.profileHint")}
    >
      <Select
        id="add-monitor-profile"
        block
        labelHidden
        label={t("controlPanel.device.profileRow")}
        value={current()}
        options={profileSelectOptions(t, props.profiles.of(props.request.model) ?? [], current())}
        disabled={!props.enabled}
        onChange={(profileId) => {
          sendDefaultProfile(props.client, props.request.model, profileId);
        }}
      />
      <p class={styles["sectionNote"]}>{t("controlPanel.device.sheet.profileNote")}</p>
      <div class={styles["quietLinkRow"]}>
        <Button
          label={t("controlPanel.device.profileCard.explain")}
          variant="quiet"
          onClick={() => {
            setExplaining(true);
          }}
        />
      </div>
      <ProfileExplainerDialog
        open={explaining()}
        onClose={() => {
          setExplaining(false);
        }}
      />
    </SheetSection>
  );
};

/** Section 3: the QR code, the link, the copy buttons and the way to open the monitor here (PV-06). */
const ConnectionSection: Component<BodyProps> = (props) => {
  const { t } = useTranslator();
  const [message, setMessage] = createSignal("");
  let heading: HTMLElement | undefined;
  // "Show QR" brings the sheet up at this section; the effect runs after the sheet took the focus.
  createEffect(() => {
    if (props.request.atConnection) {
      heading?.focus();
    }
  });
  const link = (): string =>
    sessionModelLink(window.location.origin, props.sessionCode, props.request.model);
  return (
    <SheetSection
      number={3}
      title={t("controlPanel.device.sheet.connectTitle")}
      hint={t("controlPanel.device.sheet.connectHint")}
      onHeading={(element) => {
        heading = element;
      }}
    >
      <div class={styles["qrBox"]}>
        <QrCode text={link()} label={t("controlPanel.device.scan")} showText={false} />
      </div>
      <p class={styles["linkField"]} aria-label={t("controlPanel.device.sheet.link")}>
        {link()}
      </p>
      <div class={styles["quietRow"]}>
        <CopyButton
          label={t("controlPanel.preparation.copyLink")}
          value={link()}
          variant="secondary"
          onMessage={setMessage}
        />
        <CopyButton
          label={t("controlPanel.preparation.copySilent")}
          value={silentDeviceLink(link())}
          variant="secondary"
          onMessage={setMessage}
        />
        <a class={styles["quietLink"]} href={link()} target="_blank" rel="noopener noreferrer">
          {t("controlPanel.device.sheet.openHere")}
        </a>
        <LiveRegion message={message()} />
      </div>
      <p class={styles["sectionNote"]}>{t("controlPanel.device.sheet.waitNote")}</p>
    </SheetSection>
  );
};

const SheetBody: Component<BodyProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["sheetBody"]}>
      <p class={styles["sheetLead"]}>{t("controlPanel.device.sheet.lead")}</p>
      <SheetSection
        number={1}
        title={t("controlPanel.device.sheet.modelTitle")}
        hint={t("controlPanel.device.sheet.modelHint")}
      >
        <ModelChoiceCards
          chosen={props.request.model}
          label={t("controlPanel.device.sheet.modelTitle")}
          disabled={!props.enabled}
          onChoose={props.onChoose}
        />
      </SheetSection>
      <ProfileSection {...props} />
      <ConnectionSection {...props} />
      <div class={styles["sheetFooter"]}>
        <Button
          label={t("controlPanel.device.close")}
          variant="secondary"
          onClick={props.onClose}
        />
        <Button
          label={t("controlPanel.device.sheet.done")}
          variant="accent"
          onClick={props.onClose}
        />
      </div>
    </div>
  );
};

/**
 * "Add a monitor" (PV-06, MX-75): an adaptive dialog (a bottom sheet below 700 px, centred from it)
 * with the model, the profile of that model and the connection (QR code and links). It stands over
 * the panel "Monitor". Closing keeps the pending slot. The model chosen here only decides the link
 * and the profile list; the session has no monitor model and the participant could pick another on
 * the device (ADR 0028).
 */
export const AddMonitorSheet: Component<AddMonitorSheetProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.request !== undefined}
      presentation="adaptive"
      sizeClass={styles["addMonitorDialog"]}
      title={t("controlPanel.device.sheet.title")}
      titleId="add-monitor-title"
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
    >
      <Show when={props.request}>{(request) => <SheetBody {...props} request={request()} />}</Show>
    </Dialog>
  );
};

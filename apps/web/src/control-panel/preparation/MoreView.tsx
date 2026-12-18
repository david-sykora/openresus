import { createSignal } from "solid-js";

import type { InstructorToken } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { AboutDialog } from "../../ui/AboutDialog.js";
import { LinkButton } from "../../ui/LinkButton.js";
import { AdvancedSection } from "./AdvancedSection.js";
import { ControlLinkSection } from "./ControlLinkSection.js";
import { EndActions } from "./EndActions.js";
import { EndDialog } from "./EndDialogs.js";
import styles from "./more-view.module.css";
import { UnitsSection } from "./UnitsSection.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { EndKind } from "./EndDialogs.js";
import type { Component } from "solid-js";

/** Props of {@link MoreView}. */
export interface MoreViewProps {
  readonly client: InstructorSessionClient;
  readonly token: InstructorToken;
}

/** Which dialog of the page is open. */
type MoreDialog = "about" | EndKind;

/**
 * The content of the page "More" (SX-76, SX-55): the sections "Control from another device", "Units
 * in this panel" and the folded "Advanced", each with an `h2` under the `h1` "More" of the title
 * row, then the end block: "End training…" with its confirmation and the underlined "About ·
 * version and licence" (SX-80). The language and the theme are in the header, so they are not
 * repeated here; the setup does not use `MoreMenu` (SX-47).
 */
export const MoreView: Component<MoreViewProps> = (props) => {
  const { t } = useTranslator();
  const [dialog, setDialog] = createSignal<MoreDialog | undefined>(undefined);
  const close = (): void => {
    setDialog(undefined);
  };
  const endKind = (): EndKind | undefined => {
    const open = dialog();
    return open === "endRun" || open === "endSession" ? open : undefined;
  };
  return (
    <div class={styles["more"]}>
      <ControlLinkSection sessionId={props.client.session()?.sessionId ?? ""} token={props.token} />
      <UnitsSection />
      <AdvancedSection client={props.client} token={props.token} />
      <div class={styles["end"]}>
        <EndActions client={props.client} onChoose={setDialog} />
        <div class={styles["about"]}>
          <LinkButton
            label={t("controlPanel.preparation.aboutLink")}
            onClick={() => {
              setDialog("about");
            }}
          />
        </div>
      </div>
      <AboutDialog open={dialog() === "about"} onClose={close} />
      <EndDialog
        kind={endKind()}
        onClose={close}
        onConfirm={(kind) => {
          close();
          void props.client.send({ type: kind });
        }}
      />
    </div>
  );
};

import { createSignal } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../../i18n/translator-context.js";
import { useThemeChoice } from "../../theme/theme-choice.js";
import { AboutDialog } from "../../ui/AboutDialog.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import { LanguageSwitch } from "../../ui/LanguageSwitch.js";
import { MenuButton } from "../../ui/MenuButton.js";
import { ShareDialog } from "./ShareDialog.js";
import { UnitsDialog } from "./UnitsDialog.js";

import type { MenuAction } from "../../ui/MenuButton.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Which more-menu dialog is open. */
type DialogName = "share" | "language" | "units" | "about" | "endRun" | "endSession";

/** Props of {@link MoreMenu}. */
export interface MoreMenuProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  /** "Debriefing" was chosen: show the debriefing in the frame (MX-86, MX-94). */
  readonly onShowDebriefing: () => void;
  /** This panel ended the run and the server accepted it: the debriefing opens by itself in the frame (MX-83, MX-94). */
  readonly onRunEnded: () => void;
}

/** Props of a confirm dialog. */
interface ConfirmProps {
  readonly open: boolean;
  readonly titleId: string;
  readonly title: string;
  readonly body: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

const ConfirmChoice: Component<ConfirmProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      title={props.title}
      titleId={props.titleId}
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <p>{props.body}</p>
      <Button variant="danger" label={t("controlPanel.shell.confirm")} onClick={props.onConfirm} />
    </Dialog>
  );
};

/** Confirms "End run": the dialog closes, `endRun` is sent, and the owner hears when it was accepted. */
function endRun(
  client: InstructorSessionClient,
  close: () => void,
  onAccepted: () => void,
): () => void {
  return (): void => {
    close();
    void client.send({ type: "endRun" }).then((outcome) => {
      if (outcome.ok) {
        onAccepted();
      }
    });
  };
}

/** Confirms "End training": the dialog closes and `endSession` is sent. */
function endSession(client: InstructorSessionClient, close: () => void): () => void {
  return (): void => {
    close();
    void client.send({ type: "endSession" });
  };
}
function choose(open: (name: DialogName) => void, name: DialogName): () => void {
  return (): void => {
    open(name);
  };
}

/** What the menu actions depend on. */
interface MenuState {
  /** The run is running or paused: "End run" is offered. */
  readonly running: boolean;
  readonly enabled: boolean;
  /** The action that switches the theme. */
  readonly theme: MenuAction;
  readonly onShowDebriefing: () => void;
}

/**
 * The items of "More" in their order (MX-86): "Connection QR", "Debriefing", "Language", "Units",
 * the theme, "About", a separator, "End run" (only while the run is not ended) and "End training",
 * both in the danger tone.
 */
function menuActions(
  t: Translator["t"],
  state: MenuState,
  open: (name: DialogName) => void,
): readonly MenuAction[] {
  const { running, enabled } = state;
  const ending: MenuAction[] = running
    ? [
        {
          id: "end-run",
          label: t("controlPanel.shell.endRun"),
          tone: "danger",
          separatorBefore: true,
          disabled: !enabled,
          onSelect: choose(open, "endRun"),
        },
      ]
    : [];
  return [
    { id: "share", label: t("controlPanel.shell.share"), onSelect: choose(open, "share") },
    {
      id: "debriefing",
      label: t("controlPanel.run.menu.debriefing"),
      onSelect: state.onShowDebriefing,
    },
    {
      id: "language",
      label: t("controlPanel.shell.language"),
      onSelect: choose(open, "language"),
    },
    { id: "units", label: t("controlPanel.shell.units"), onSelect: choose(open, "units") },
    state.theme,
    { id: "about", label: t("controlPanel.shell.about"), onSelect: choose(open, "about") },
    ...ending,
    {
      id: "end-session",
      label: t("controlPanel.shell.endSession"),
      tone: "danger",
      separatorBefore: !running,
      disabled: !enabled,
      onSelect: choose(open, "endSession"),
    },
  ];
}

/**
 * The menu action that switches the theme (CR-28, MX-71): the header has no toggle at any width, so
 * the menu offers it at every width.
 */
function useThemeAction(): () => MenuAction {
  const { t } = useTranslator();
  const theme = useThemeChoice();
  return (): MenuAction => {
    const light = theme.theme() === "light";
    return {
      id: "theme",
      label: light
        ? t("controlPanel.run.menu.themeToDark")
        : t("controlPanel.run.menu.themeToLight"),
      onSelect: (): void => {
        theme.setTheme(light ? "dark" : "light");
      },
    };
  };
}

/** The glyph of the menu button: the button's name is "More" (MX-71). */
const MORE_GLYPH = "\u2630";

/**
 * The "More" menu and its dialogs (MX-86): "Connection QR", "Debriefing", "Language"
 * (dialog), "Units" (dialog), the theme, "About", and in the danger tone "End run" and "End
 * training", each with a confirmation. The menu stays inside the window (FX-01).
 */
export const MoreMenu: Component<MoreMenuProps> = (props) => {
  const { t } = useTranslator();
  const [dialog, setDialog] = createSignal<DialogName | undefined>(undefined);
  const close = (): void => {
    setDialog(undefined);
  };
  const code = (): string => props.client.session()?.sessionCode ?? "";
  const running = (): boolean => props.client.sessionState()?.run.phase === "running";
  const themeAction = useThemeAction();
  return (
    <>
      <MenuButton
        align="end"
        label={t("controlPanel.shell.more")}
        text={MORE_GLYPH}
        menuId="control-more"
        actions={menuActions(
          t,
          {
            running: running(),
            enabled: props.enabled,
            theme: themeAction(),
            onShowDebriefing: props.onShowDebriefing,
          },
          setDialog,
        )}
      />
      <ShareDialog open={dialog() === "share"} code={code()} onClose={close} />
      <Dialog
        open={dialog() === "language"}
        title={t("controlPanel.shell.language")}
        titleId="control-language-title"
        closeLabel={t("controlPanel.shell.close")}
        onClose={close}
      >
        <LanguageSwitch />
      </Dialog>
      <UnitsDialog open={dialog() === "units"} onClose={close} />
      <AboutDialog open={dialog() === "about"} onClose={close} />
      <ConfirmChoice
        open={dialog() === "endRun"}
        titleId="control-end-run-title"
        title={t("controlPanel.shell.endRunTitle")}
        body={t("controlPanel.shell.endRunBody")}
        onClose={close}
        onConfirm={endRun(props.client, close, props.onRunEnded)}
      />
      <ConfirmChoice
        open={dialog() === "endSession"}
        titleId="control-end-session-title"
        title={t("controlPanel.shell.endSessionTitle")}
        body={t("controlPanel.shell.endSessionBody")}
        onClose={close}
        onConfirm={endSession(props.client, close)}
      />
    </>
  );
};

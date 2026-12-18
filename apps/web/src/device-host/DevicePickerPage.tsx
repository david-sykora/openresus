import { useParams } from "@solidjs/router";
import { For, Match, Show, Switch, createMemo, createResource, createUniqueId } from "solid-js";

import { SessionCodeSchema } from "@openresus/protocol";
import type { SessionCode } from "@openresus/protocol";

import { useTranslator } from "../i18n/translator-context.js";
import { useServices } from "../services/services-context.js";
import { AppHeader } from "../ui/AppHeader.js";
import { InlineAlert } from "../ui/InlineAlert.js";
import { LanguageSwitch } from "../ui/LanguageSwitch.js";
import { LinkButton } from "../ui/LinkButton.js";
import { ThemeToggle } from "../ui/ThemeToggle.js";
import styles from "./DevicePickerPage.module.css";
import { publicInfoErrorText } from "./failure-messages.js";
import { loadPickerOutcome } from "./picker-outcome.js";
import { PickerRow } from "./PickerRow.js";

import type { PickerFailed, PickerReady } from "./picker-outcome.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link PickerHead}. */
interface PickerHeadProps {
  /** The code of the address when it is a valid code; the line "Training <code>" is not drawn without it. */
  readonly code: SessionCode | undefined;
  /** The heading above the line, drawn only when the models are listed. */
  readonly children?: JSX.Element;
}

/** Props of {@link StatusHead}. */
interface StatusHeadProps {
  readonly code: SessionCode | undefined;
}

/** Props of {@link TrainingLine}. */
interface TrainingLineProps {
  readonly code: SessionCode;
}

/** Props of {@link Notice}. */
interface NoticeProps {
  readonly text: string;
}

/** Props of {@link DeviceList}. */
interface DeviceListProps {
  readonly session: PickerReady;
}

/** The plain header of the paper pages: the name, the language and the theme (MP-21). */
const PickerHeader: Component = () => {
  return (
    <AppHeader
      width="full"
      variant="plain"
      trailing={
        <>
          <LanguageSwitch variant="globe" />
          <ThemeToggle variant="icon" />
        </>
      }
    />
  );
};

/** The line "Training <code>": the word, then the code in the monospaced font (SX-81). */
const TrainingLine: Component<TrainingLineProps> = (props) => {
  const { t } = useTranslator();
  return (
    <p class={styles["training"]}>
      <span>{t("common.deviceHost.picker.trainingLabel")}</span>{" "}
      <span class={styles["code"]}>{props.code}</span>
    </p>
  );
};

/** The top of the picker: the heading, when the models are listed, and the line "Training <code>" (SX-81, SX-82). */
const PickerHead: Component<PickerHeadProps> = (props) => {
  return (
    <div class={styles["head"]}>
      {props.children}
      <Show when={props.code}>{(code) => <TrainingLine code={code()} />}</Show>
    </div>
  );
};

/** The top of a state without models: the line "Training <code>" when the address holds a valid code (SX-82). */
const StatusHead: Component<StatusHeadProps> = (props) => {
  return <Show when={props.code}>{(code) => <PickerHead code={code()} />}</Show>;
};

/** An error or an empty session: the text in the error line and the way back to the landing page (MP-25). */
const Notice: Component<NoticeProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["notice"]}>
      <InlineAlert tone="error" text={props.text} />
      <div class={styles["back"]}>
        <LinkButton href="/" label={t("common.deviceHost.picker.back")} />
      </div>
    </div>
  );
};

/**
 * The heading, the line "Training <code>" and one row for each model the session allows and the app
 * can run (SX-81).
 */
const DeviceList: Component<DeviceListProps> = (props) => {
  const { t } = useTranslator();
  const titleId = createUniqueId();
  return (
    <>
      <PickerHead code={props.session.code}>
        <h1 id={titleId} class={styles["title"]}>
          {t("common.deviceHost.picker.title")}
        </h1>
      </PickerHead>
      <nav aria-labelledby={titleId}>
        <ul class={styles["devices"]}>
          <For each={props.session.devices}>
            {(device) => <PickerRow device={device} code={props.session.code} />}
          </For>
        </ul>
      </nav>
    </>
  );
};

/**
 * Route `/d/:code`: the participant's screen "Choose a device" in the paper look and in the viewer's
 * theme (MP-20..MP-25, SX-81, SX-82). It lists the devices the session allows and this app can run, in registry
 * order; a model the chosen scenario cannot run is a disabled row with the reason in words
 * (MP-24). Loading, an unknown code, an ended session and a session without a usable device show
 * their text in the same look, with the way back to the landing page.
 */
export const DevicePickerPage: Component = () => {
  const translator = useTranslator();
  const services = useServices();
  const params = useParams();
  const [outcome] = createResource(
    () => params["code"] ?? "",
    (rawCode) => loadPickerOutcome(rawCode, services),
  );

  const code = createMemo((): SessionCode | undefined => {
    const parsed = SessionCodeSchema.safeParse(params["code"] ?? "");
    return parsed.success ? parsed.data : undefined;
  });
  const ready = createMemo((): PickerReady | undefined => {
    const current = outcome();
    return current?.kind === "ready" ? current : undefined;
  });
  const failed = createMemo((): PickerFailed | undefined => {
    const current = outcome();
    return current?.kind === "failed" ? current : undefined;
  });

  return (
    <div class={styles["page"]}>
      <div class={styles["frame"]}>
        <PickerHeader />
      </div>
      <main class={styles["frame"]}>
        <div class={styles["column"]}>
          <Switch>
            <Match when={failed()}>
              {(problem) => (
                <>
                  <StatusHead code={code()} />
                  <Notice text={publicInfoErrorText(translator, problem().error)} />
                </>
              )}
            </Match>
            <Match when={ready()?.devices.length === 0}>
              <StatusHead code={code()} />
              <Notice text={translator.t("common.deviceHost.picker.noDevices")} />
            </Match>
            <Match when={ready()}>{(session) => <DeviceList session={session()} />}</Match>
            <Match when={true}>
              <StatusHead code={code()} />
              <p class={styles["quiet"]} role="status">
                {translator.t("common.deviceHost.picker.loading")}
              </p>
            </Match>
          </Switch>
        </div>
      </main>
    </div>
  );
};

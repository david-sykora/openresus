import { A, useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { Match, Show, Switch, createMemo, untrack } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { DEVICE_LEFT_EVENT } from "../services/analytics/event-names.js";
import { useServices } from "../services/services-context.js";
import { DeviceHost } from "./DeviceHost.js";
import styles from "./DevicePage.module.css";
import { pageFailureText } from "./failure-messages.js";
import { LeftPage } from "./LeftPage.js";
import { useDeviceSession } from "./use-device-session.js";

import type { PageFailure } from "./failure-messages.js";
import type {
  DeviceSessionFailed,
  DeviceSessionLeft,
  DeviceSessionReady,
} from "./use-device-session.js";
import type { Component } from "solid-js";

/** The optional `profileId` prop of the device host. */
interface ProfileProps {
  readonly profileId?: string;
}

/**
 * The `profileId` prop for the query parameter `profile`: only a single value counts.
 * The parameter is for development and tests. A joined device then follows
 * `applySetupProfile` from the server.
 */
function profileProps(value: string | string[] | undefined): ProfileProps {
  return typeof value === "string" && value !== "" ? { profileId: value } : {};
}

/** The `sound=off` query is read once: a later change does not unmute (PR-07). */
function soundOff(value: string | string[] | undefined): boolean {
  if (value === "off") {
    return true;
  }
  return Array.isArray(value) && value.length === 1 && value[0] === "off";
}

/** Props of {@link FailedPage}. */
interface FailedPageProps {
  readonly failure: PageFailure;
}

/**
 * The message of a failed join or address. A refusal for the scenario (`scenarioNeedsMonitor`, a
 * race with the instructor's choice) also offers the way back to the picker of the session (MP-08).
 */
const FailedPage: Component<FailedPageProps> = (props) => {
  const translator = useTranslator();
  const params = useParams();
  return (
    <main class={styles["page"]}>
      <p role="alert">{pageFailureText(translator, props.failure, params["deviceId"] ?? "")}</p>
      <Show when={props.failure === "scenarioNeedsMonitor"}>
        <A href={`/d/${params["code"] ?? ""}`}>
          {translator.t("common.deviceHost.error.chooseAnother")}
        </A>
      </Show>
    </main>
  );
};

/** Props of {@link ReadyDevice}. */
interface ReadyDeviceProps {
  readonly session: DeviceSessionReady;
  /** `?sound=off`, read once by the page. */
  readonly silent: boolean;
  /** Leaves the training from the menu. */
  readonly onLeave: () => void;
}

/** The running device with the menu of the page (DM-01, DM-08, DM-09). */
const ReadyDevice: Component<ReadyDeviceProps> = (props) => {
  const services = useServices();
  const params = useParams();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  // One audio service per device: a prop expression would run again on every read.
  // The page makes a new `ReadyDevice` for every join, so the session is read once.
  const session = untrack(() => props.session);
  const silent = untrack(() => props.silent);
  // The three ways out of the menu leave the training on purpose (AE-04).
  const leaving = (go: () => void): (() => void) => {
    return () => {
      services.analytics.track(DEVICE_LEFT_EVENT);
      go();
    };
  };
  const audio = services.createAudioService(session.client.clock);
  if (silent) {
    audio.setVolume(0);
  }
  return (
    <DeviceHost
      definition={session.definition}
      client={session.client}
      audio={audio}
      clientId={session.clientId}
      logger={services.logger}
      {...(silent ? { silent: true } : {})}
      {...profileProps(query["profile"])}
      menu={{
        code: params["code"] ?? "",
        // Leaving the page ends the client (`leave()` of the cleanup), as when a tab is closed.
        onChangeDevice: leaving(() => {
          navigate(`/d/${params["code"] ?? ""}`);
        }),
        onHome: leaving(() => {
          navigate("/");
        }),
        onLeave: leaving(props.onLeave),
      }}
    />
  );
};

/**
 * Route `/d/:code/:deviceId`: joins the session as that device and runs it. While joining, and when
 * the join fails, it shows a translated message instead of the device. The menu of the running
 * device changes the device, goes home or leaves the training and shows the page "Disconnected from
 * the training" (DM-08..DM-11, ADR 0031).
 */
export const DevicePage: Component = () => {
  const translator = useTranslator();
  const services = useServices();
  const params = useParams();
  const [query] = useSearchParams();
  const silent = untrack(() => soundOff(query["sound"]));
  const { state, leave, rejoin } = useDeviceSession(
    () => ({ code: params["code"] ?? "", deviceId: params["deviceId"] ?? "" }),
    services,
  );

  const ready = createMemo((): DeviceSessionReady | undefined => {
    const current = state();
    return current.kind === "ready" ? current : undefined;
  });
  const failed = createMemo((): DeviceSessionFailed | undefined => {
    const current = state();
    return current.kind === "failed" ? current : undefined;
  });
  const left = createMemo((): DeviceSessionLeft | undefined => {
    const current = state();
    return current.kind === "left" ? current : undefined;
  });

  return (
    <Switch>
      <Match when={ready()}>
        {(session) => <ReadyDevice session={session()} silent={silent} onLeave={leave} />}
      </Match>
      <Match when={failed()}>{(problem) => <FailedPage failure={problem().failure} />}</Match>
      <Match when={left()}>
        {(gone) => (
          <LeftPage definition={gone().definition} code={params["code"] ?? ""} onRejoin={rejoin} />
        )}
      </Match>
      <Match when={true}>
        <main class={styles["page"]}>
          <p role="status">{translator.t("common.deviceHost.joining")}</p>
        </main>
      </Match>
    </Switch>
  );
};

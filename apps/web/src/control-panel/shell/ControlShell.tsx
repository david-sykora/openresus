import {
  Match,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";

import type { InstructorToken, PresetSummary, RhythmSummary, SessionId } from "@openresus/protocol";

import { useTextLocale } from "../../i18n/use-text-locale.js";
import { useServices } from "../../services/services-context.js";
import { createInstructorSessionClient } from "../client/instructor-session-client.js";
import { loadPresets } from "../patient/presets.js";
import { SessionSetupScreen } from "../preparation/SessionSetupScreen.js";
import { NoticePage } from "./NoticePage.js";
import { loadRhythms } from "./rhythms.js";
import { RunScreen } from "./RunScreen.js";
import { UnitsContext, createUnitsStore } from "./units-store.js";

import type { HttpGet } from "../../services/app-services.js";
import type { Component } from "solid-js";

/** Which control route is rendering the shell. */
export type ControlShellMode = "setup" | "run";

/** Props of the joined panel. */
export interface ControlShellProps {
  readonly sessionId: SessionId;
  readonly token: InstructorToken;
  readonly mode: ControlShellMode;
}

function rememberList<TItem>(
  load: Promise<readonly TItem[]>,
  live: () => boolean,
  setItems: (items: readonly TItem[]) => void,
): void {
  void load.then((items) => {
    if (live()) {
      setItems(items);
    }
  });
}

/** Reads the rhythms and the presets once the panel is mounted, and forgets them when it is gone. */
function loadCatalogueLists(
  httpGet: HttpGet,
  setRhythms: (rhythms: readonly RhythmSummary[]) => void,
  setPresets: (presets: readonly PresetSummary[]) => void,
): void {
  onMount(() => {
    let live = true;
    onCleanup(() => {
      live = false;
    });
    rememberList(loadRhythms(httpGet), () => live, setRhythms);
    rememberList(loadPresets(httpGet), () => live, setPresets);
  });
}

/**
 * The joined control panel: setup/connection on the setup route, or the run screen on the run route
 * in every phase.
 */
export const ControlShell: Component<ControlShellProps> = (props) => {
  const services = useServices();
  const sessionId = untrack(() => props.sessionId);
  const token = untrack(() => props.token);
  const textLocale = useTextLocale();
  const client = createInstructorSessionClient({
    socket: services.createSocket(),
    clock: services.clock,
    logger: services.logger,
    httpGet: services.httpGet,
    sessionId,
    token,
    locale: untrack(textLocale),
    analytics: services.analytics,
  });
  // The scenario follows the language of the app, at once and without a reload.
  createEffect(
    on(
      textLocale,
      (locale) => {
        client.setLocale(locale);
      },
      { defer: true },
    ),
  );
  const [rhythms, setRhythms] = createSignal<readonly RhythmSummary[]>([]);
  const [presets, setPresets] = createSignal<readonly PresetSummary[]>([]);
  onCleanup(() => {
    client.leave();
  });
  loadCatalogueLists(services.httpGet, setRhythms, setPresets);
  const units = createUnitsStore(services.localStore);
  return (
    <UnitsContext.Provider value={units}>
      <Switch fallback={<NoticePage kind="connecting" />}>
        <Match
          when={
            (client.state() === "refused" || client.state() === "full") &&
            client.sessionState() === undefined
          }
        >
          <NoticePage kind="refused" full={client.state() === "full"} />
        </Match>
        <Match when={client.sessionState()?.status === "ended"}>
          <NoticePage kind="ended" />
        </Match>
        <Match when={client.sessionState() !== undefined && props.mode === "setup"}>
          <SessionSetupScreen client={client} token={token} />
        </Match>
        <Match when={client.sessionState() !== undefined}>
          <RunScreen client={client} rhythms={rhythms()} presets={presets()} />
        </Match>
      </Switch>
    </UnitsContext.Provider>
  );
};

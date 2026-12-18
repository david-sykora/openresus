import { useNavigate } from "@solidjs/router";
import { Show, createSignal } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { rememberControlToken } from "../control-panel/shell/token-key.js";
import { useTranslator } from "../i18n/translator-context.js";
import { useLandingServices } from "../services/services-context.js";
import { Button } from "../ui/Button.js";
import { InlineAlert } from "../ui/InlineAlert.js";
import styles from "./CreateSessionSection.module.css";
import { controlSetupPath } from "./links.js";
import { startSession } from "./start-session.js";

import type { CreateSessionError } from "./create-session.js";
import type { Component } from "solid-js";

/** Translates one key. */
type Translate = Translator["t"];

function createErrorText(t: Translate, error: CreateSessionError): string {
  switch (error) {
    case "rateLimited":
      return t("landing.create.rateLimited");
    case "network":
      return t("landing.create.network");
    case "rejected":
      return t("landing.create.rejected");
    default: {
      const unexpected: never = error;
      return unexpected;
    }
  }
}

/**
 * "New training" (LL-09, LL-10): creates a training and opens the setup. The token of the new
 * training is stored in the tab and never put into an address of this page (AN-07). The button is the ink
 * button across the column. While the request runs it is disabled and shows a spinner and "Creating
 * the training…" inside, in a status container; an error line stays under it until the
 * next press.
 */
export const CreateSessionSection: Component = () => {
  const { t } = useTranslator();
  const services = useLandingServices();
  const navigate = useNavigate();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<CreateSessionError | undefined>();
  const create = (): void => {
    if (busy()) {
      return;
    }
    setBusy(true);
    setError(undefined);
    void startSession(services).then((result) => {
      if (!result.ok) {
        setBusy(false);
        setError(result.error);
        return;
      }
      const { session } = result.created;
      try {
        // The token goes into the tab storage here, where the setup page looks for it (CP-01),
        // and the address stays clean: this page's analytics scripts must never see a `#t=` fragment
        // (AN-07, ADR 0034).
        rememberControlToken(session.sessionId, session.instructorToken, services.sessionStore);
        navigate(`/control/${session.sessionId}/setup`, { resolve: false });
      } catch {
        // A store that throws (the browser store keeps the token in the page instead): the link with
        // the fragment still works as a full page load, which ends the scripts of this page, so the new
        // page meets the address gate (AN-05).
        window.location.assign(controlSetupPath(session.sessionId, session.instructorToken));
      }
    });
  };
  return (
    <div class={styles["group"]}>
      <div role="status">
        <Button
          label={busy() ? t("landing.create.busy") : t("landing.create.action")}
          variant="ink"
          block
          busy={busy()}
          onClick={create}
        />
      </div>
      <Show when={error()}>
        {(current) => <InlineAlert tone="error" text={createErrorText(t, current())} />}
      </Show>
    </div>
  );
};

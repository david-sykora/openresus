import { useNavigate } from "@solidjs/router";
import { Show, createSignal } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../i18n/translator-context.js";
import { useLandingServices } from "../services/services-context.js";
import { Button } from "../ui/Button.js";
import { InlineAlert } from "../ui/InlineAlert.js";
import { TextField } from "../ui/TextField.js";
import styles from "./JoinSessionSection.module.css";
import { sessionFieldValue } from "./session-field.js";
import { findSession } from "./start-session.js";

import type { JoinSessionError } from "./join-session.js";
import type { Component } from "solid-js";

/** Translates one key. */
type Translate = Translator["t"];

/** Id of the error line, which the code field names in `aria-describedby`. */
const ERROR_ID = "landing-code-error";

function joinErrorText(t: Translate, error: JoinSessionError): string {
  switch (error) {
    case "invalidCode":
      return t("landing.join.invalidCode");
    case "notFound":
      return t("landing.join.notFound");
    case "ended":
      return t("landing.join.ended");
    case "rateLimited":
      return t("landing.join.rateLimited");
    case "network":
      return t("landing.join.network");
    default: {
      const unexpected: never = error;
      return unexpected;
    }
  }
}

/**
 * The code group (LL-02, LL-06..LL-08): the visible label "Training code", the code field and the
 * "Connect" button in one row, and under the row the error line. A valid code, or a device link that
 * holds one, opens the device picker (LN-28..LN-30). The button is never disabled for an empty
 * or short code; while a lookup runs it is disabled and busy without a change of its text.
 */
export const JoinSessionSection: Component = () => {
  const { t } = useTranslator();
  const services = useLandingServices();
  const navigate = useNavigate();
  // `equals: false` writes the field even when the filtered text is the same as before, so a seventh
  // character typed after a full code is removed from the input as well (LN-28).
  const [code, setCode] = createSignal("", { equals: false });
  const [error, setError] = createSignal<JoinSessionError | undefined>();
  const [busy, setBusy] = createSignal(false);
  const join = (): void => {
    if (busy()) {
      return;
    }
    setBusy(true);
    setError(undefined);
    void findSession(services, code(), (found) => {
      setCode(found);
    }).then((result) => {
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      navigate(`/d/${result.code}`);
    });
  };
  return (
    <div class={styles["group"]}>
      <div class={styles["row"]}>
        <TextField
          id="landing-code"
          label={t("landing.join.code")}
          variant="code"
          capitals
          analyticsMask
          value={code()}
          invalid={error() !== undefined}
          describedBy={error() === undefined ? undefined : ERROR_ID}
          onInput={(value) => {
            setError(undefined);
            setCode(sessionFieldValue(value));
          }}
          onSubmit={join}
        />
        <Button
          label={t("landing.join.action")}
          variant="ink"
          busy={busy()}
          spinner={false}
          onClick={join}
        />
      </div>
      <Show when={error()}>
        {(current) => <InlineAlert id={ERROR_ID} tone="error" text={joinErrorText(t, current())} />}
      </Show>
    </div>
  );
};

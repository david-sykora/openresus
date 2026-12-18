import { onCleanup } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { refusalToastText } from "./refusal-toast.js";
import { useToasts } from "./toast-store.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";

/**
 * Shows a danger toast for every command of the run screen that was not accepted (MX-84): the words
 * of {@link refusalToastText}, one at a time, closed after 5 s or with ×. The controls roll back to
 * the state of the server on their own and say it in their live regions. Call it once, inside the
 * run screen.
 *
 * @param client - The instructor client whose commands are watched.
 */
export function useRefusalToasts(client: InstructorSessionClient): void {
  const { t } = useTranslator();
  const toasts = useToasts();
  const stop = client.onRefused((command, outcome) => {
    toasts.show(refusalToastText(t, command, outcome), "danger");
  });
  onCleanup(stop);
}

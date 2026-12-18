import { createSignal } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { problemOfOutcome } from "./import-problem.js";
import { sendScenarioImport } from "./import-request.js";
import { modelName } from "./model-name.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ImportProblem } from "./import-problem.js";
import type { ImportFile } from "./import-request.js";
import type { Accessor } from "solid-js";

/** The import of a scenario from a file in the setup (SI-62..SI-66). */
export interface ScenarioImport {
  /** A request is in flight: the button is busy and the rest of the section is disabled (SI-62). */
  readonly busy: Accessor<boolean>;
  /** What the last upload came to, until the next upload or until the list is left (SI-65). */
  readonly problem: Accessor<ImportProblem | undefined>;
  /** Reads and sends a file; resolves to whether the scenario was imported and chosen. One request at a time. */
  readonly upload: (file: ImportFile) => Promise<boolean>;
  /** Forgets the problem: the list was left. */
  readonly clear: () => void;
}

/** What {@link createScenarioImport} needs. */
export interface ScenarioImportInput {
  readonly client: InstructorSessionClient;
  /** The id of the session the file is imported into; read when the file is sent. */
  readonly sessionId: Accessor<string>;
  /** The instructor token. Never logged. */
  readonly token: string;
  /** The models of the connected monitors, named in the refusal of a scenario they cannot run. */
  readonly models: Accessor<readonly DeviceId[]>;
}

/**
 * The state of the import block: whether a request is in flight and what the last upload came to.
 * An imported scenario is chosen by the server like a tap on a row (SI-63); the client reads the list
 * of the imports again so that the card and the lookups know its definition (SI-67, SI-68).
 *
 * @param input - The client, the session, the token and the connected models.
 */
export function createScenarioImport(input: ScenarioImportInput): ScenarioImport {
  const translator = useTranslator();
  const services = useServices();
  const [busy, setBusy] = createSignal(false);
  const [problem, setProblem] = createSignal<ImportProblem | undefined>(undefined);
  return {
    busy,
    problem,
    clear: (): void => {
      setProblem(undefined);
    },
    upload: async (file): Promise<boolean> => {
      if (busy()) {
        return false;
      }
      setBusy(true);
      setProblem(undefined);
      const outcome = await sendScenarioImport({
        httpPost: services.httpPost,
        sessionId: input.sessionId(),
        token: input.token,
        file,
      });
      if (outcome.kind === "imported") {
        await input.client.imports.refresh();
      }
      setProblem(
        problemOfOutcome(
          translator,
          outcome,
          new Intl.ListFormat(translator.locale, { style: "long", type: "conjunction" }).format(
            input.models().map((model) => modelName(translator, model, services.devices)),
          ),
        ),
      );
      setBusy(false);
      return outcome.kind === "imported";
    },
  };
}

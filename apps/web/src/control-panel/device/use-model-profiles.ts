import { createResource } from "solid-js";

import { InstructorTokenSchema } from "@openresus/protocol";
import type { DeviceId, SessionId, SetupProfileSummary } from "@openresus/protocol";

import { loadSetupProfiles } from "../preparation/load-profiles.js";
import { controlTokenKey } from "../shell/token-store.js";

import type { AppServices } from "../../services/app-services.js";
import type { Accessor } from "solid-js";

/** The setup profile lists of the monitor models, by model id (PV-04, PV-06, PV-09). */
export interface ModelProfiles {
  /** The listed profiles of a model; `undefined` while they are loading or could not be loaded. */
  readonly of: (model: DeviceId | undefined) => readonly SetupProfileSummary[] | undefined;
  /** Loads the lists again after the settings editor changed them. */
  readonly refresh: () => Promise<void>;
}

/** One loaded list. */
interface ModelList {
  readonly model: DeviceId;
  readonly profiles: readonly SetupProfileSummary[];
}

async function loadList(
  services: AppServices,
  sessionId: SessionId,
  model: DeviceId,
): Promise<ModelList | undefined> {
  const token = InstructorTokenSchema.safeParse(
    services.sessionStore.getItem(controlTokenKey(sessionId)),
  );
  if (!token.success) {
    return undefined;
  }
  const profiles = await loadSetupProfiles(
    services.httpGet,
    sessionId,
    model,
    token.data,
    services.logger,
  );
  return profiles === undefined ? undefined : { model, profiles };
}

/**
 * The profile lists of the given models, loaded when the session is known and again on `refresh`.
 * The control panel lists the profiles of every monitor model at once, because the device list
 * names the profile of each row and the add-monitor sheet offers those of every model.
 *
 * @param services - The app services (HTTP and the tab's token).
 * @param sessionId - The session shown.
 * @param models - The models to list.
 */
export function createModelProfiles(
  services: AppServices,
  sessionId: Accessor<SessionId | undefined>,
  models: Accessor<readonly DeviceId[]>,
): ModelProfiles {
  const [lists, { refetch }] = createResource(
    () => {
      const id = sessionId();
      return id === undefined ? undefined : { id, models: models() };
    },
    async (source): Promise<readonly ModelList[]> => {
      const loaded = await Promise.all(
        source.models.map((model) => loadList(services, source.id, model)),
      );
      return loaded.filter((list): list is ModelList => list !== undefined);
    },
  );
  return {
    of: (model) => lists()?.find((list) => list.model === model)?.profiles,
    refresh: async (): Promise<void> => {
      await refetch();
    },
  };
}

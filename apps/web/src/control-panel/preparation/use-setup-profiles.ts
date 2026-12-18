import { createResource } from "solid-js";

import type { DeviceId, SetupProfileSummary } from "@openresus/protocol";

import { useServices } from "../../services/services-context.js";
import { loadSetupProfiles } from "./load-profiles.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Accessor } from "solid-js";

/** The setup profile list of one monitor model. */
export interface ModelProfileList {
  readonly model: DeviceId;
  readonly profiles: readonly SetupProfileSummary[];
}

/**
 * The profiles every listed model has, in the order of the first list: the ones the setup offers
 * before a monitor is connected ("Factory", "ALS training"), MP-09. A custom profile belongs to one
 * model, so it is never common unless every model lists it.
 *
 * @param lists - The profile list of each monitor model that loaded.
 */
export function commonProfiles(lists: readonly ModelProfileList[]): readonly SetupProfileSummary[] {
  const [first, ...others] = lists;
  if (first === undefined) {
    return [];
  }
  return first.profiles.filter((profile) =>
    others.every((list) => list.profiles.some((other) => other.id === profile.id)),
  );
}

/**
 * The monitor models a choice of a profile is sent to (MP-09): every model that lists the profile,
 * and every model whose list did not load (the server refuses what it does not know).
 *
 * @param models - The monitor models of the registry.
 * @param lists - The profile list of each model that loaded.
 * @param profileId - The chosen profile.
 */
export function modelsOfProfile(
  models: readonly DeviceId[],
  lists: readonly ModelProfileList[],
  profileId: string,
): readonly DeviceId[] {
  return models.filter((model) => {
    const list = lists.find((entry) => entry.model === model);
    return list === undefined || list.profiles.some((profile) => profile.id === profileId);
  });
}

/** The setup's profile lists. */
export interface SetupProfiles {
  /** The lists that loaded; `undefined` while loading. */
  readonly lists: Accessor<readonly ModelProfileList[] | undefined>;
  /** Every list failed to load: the choice shows a warning. */
  readonly unavailable: Accessor<boolean>;
}

/**
 * Loads the profile list of every given monitor model once the session is known (MP-09).
 *
 * @param client - The instructor client.
 * @param token - Reads the instructor token for the requests. Never logged.
 * @param models - The monitor models of the registry.
 */
export function createSetupProfiles(
  client: InstructorSessionClient,
  token: Accessor<string>,
  models: Accessor<readonly DeviceId[]>,
): SetupProfiles {
  const services = useServices();
  const [lists] = createResource(
    () => {
      const sessionId = client.session()?.sessionId;
      return sessionId === undefined ? undefined : { sessionId, models: models() };
    },
    async (source): Promise<readonly ModelProfileList[]> => {
      const loaded = await Promise.all(
        source.models.map(async (model) => ({
          model,
          profiles: await loadSetupProfiles(
            services.httpGet,
            source.sessionId,
            model,
            token(),
            services.logger,
          ),
        })),
      );
      return loaded.flatMap((entry) =>
        entry.profiles === undefined ? [] : [{ model: entry.model, profiles: entry.profiles }],
      );
    },
  );
  return {
    lists,
    unavailable: (): boolean => lists.state === "ready" && lists().length === 0,
  };
}

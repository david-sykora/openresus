import { createResource } from "solid-js";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { DeviceId } from "@openresus/protocol";

import { loadProfile } from "../settings/load-profile.js";

import type { ProfileLoad } from "../settings/load-profile.js";
import type { ProfileApi } from "../settings/profile-api.js";
import type { Accessor } from "solid-js";

/** What {@link createProfileValues} loads. */
export interface ProfileValuesInput {
  /** The profile service of the session; `undefined` without a token. */
  readonly api: Accessor<ProfileApi | undefined>;
  readonly model: Accessor<DeviceId | undefined>;
  readonly definition: Accessor<AnyDeviceDefinition | undefined>;
  /** The profile in force for the device. */
  readonly profileId: Accessor<string>;
  /** Changes when the profile lists changed, so the values are read again. */
  readonly revision: Accessor<unknown>;
}

/** The values source of {@link createProfileValues}. */
interface ValuesSource {
  readonly api: ProfileApi;
  readonly model: DeviceId;
  readonly definition: AnyDeviceDefinition;
  readonly profileId: string;
  readonly revision: unknown;
}

/**
 * The values of the profile in force, checked with the schema of the model, for the summary chips
 * of the profile card (PV-09). A deleted profile gives the factory values, like the editor.
 *
 * @param input - Service, model, profile id and the revision of the profile lists.
 * @returns The loaded profile; `undefined` while it loads or when there is nothing to load.
 */
export function createProfileValues(input: ProfileValuesInput): Accessor<ProfileLoad | undefined> {
  const [values] = createResource(
    (): ValuesSource | undefined => {
      const api = input.api();
      const model = input.model();
      const definition = input.definition();
      return api === undefined || model === undefined || definition === undefined
        ? undefined
        : { api, model, definition, profileId: input.profileId(), revision: input.revision() };
    },
    (source) =>
      loadProfile(source.api, source.definition.setupProfileSchema, source.profileId, source.model),
  );
  // The latest values stay while the next ones load, so the chips do not flash dashes.
  return () => values.latest;
}

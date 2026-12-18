import { conditionsViewOf } from "@openresus/protocol";
import type { DeviceConditionsEnvelope, MonitorConditionsView } from "@openresus/protocol";

/**
 * Conditions of one instance as the model-neutral view, if any (DV-04).
 *
 * @param envelopes - `device:conditions` from the client.
 * @param deviceInstanceId - Selected instance.
 */
export function conditionsOfInstance(
  envelopes: readonly DeviceConditionsEnvelope[],
  deviceInstanceId: string,
): MonitorConditionsView | undefined {
  const found = envelopes.find((item) => item.deviceInstanceId === deviceInstanceId);
  return found === undefined ? undefined : conditionsViewOf(found);
}

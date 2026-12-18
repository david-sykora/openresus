import type { DeviceId } from "@openresus/protocol";

/**
 * The device model that server tests and fixtures use whenever a test needs some model. The
 * routing tests of a second model name their own, so a test that only needs a model does not
 * change when a model is added. It keeps its literal type, so an envelope built with it
 * is the envelope of that model.
 */
export const FIXTURE_DEVICE_ID = "monitor-l15" satisfies DeviceId;

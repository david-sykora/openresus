import { createWebAudioService } from "@openresus/device-sdk";
import { systemClock } from "@openresus/kernel";

import { deviceRegistry } from "../devices/registry.js";
import { generateClientUuid, loadClientId } from "../session/client-id.js";
import { createBrowserSessionSocket } from "../session/socket-io-session-socket.js";
import { createLandingServices } from "./browser-landing-services.js";

import type { AppServices, LandingServices } from "./app-services.js";

/**
 * The services of the routes in a real browser: the ones of the landing page plus Socket.IO, the
 * system clock, Web Audio, the client id in the tab store and the device registry. The first route
 * loads this module (LB-01); the landing page never does (LB-05).
 *
 * @param landing - The services of the landing page, shared with the app root; the browser's by default.
 */
export function createBrowserServices(
  landing: LandingServices = createLandingServices(),
): AppServices {
  return {
    ...landing,
    devices: deviceRegistry,
    createSocket: createBrowserSessionSocket,
    clock: systemClock,
    createAudioService: (clock) => createWebAudioService(() => new AudioContext(), clock),
    loadClientId: () => loadClientId(landing.sessionStore, () => generateClientUuid(crypto)),
  };
}

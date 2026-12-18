/**
 * The MonitorL15 device plugin (machine, screen, layout, assets). The entry
 * exports what the device registry of the web app needs: the definition, the
 * device front image and the generated layout.
 *
 * @packageDocumentation
 */
export { monitorL15 } from "./definition.js";
export { deviceFrontUrl } from "./device-front.js";
export { deviceLayout as layout } from "./layout.generated.js";

/**
 * The MonitorD3 device plugin (definition, setup descriptors, layout, assets).
 * The entry exports what the device registry of the web app needs: the
 * definition, the device front image and the generated layout.
 *
 * @packageDocumentation
 */
export { monitorD3 } from "./definition.js";
export { deviceFrontUrl } from "./device-front.js";
export { deviceLayout as layout } from "./layout.generated.js";

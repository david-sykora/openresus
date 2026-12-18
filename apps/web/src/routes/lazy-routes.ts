import { lazyRoute } from "./lazy-route.js";

// Every route except the landing page loads its code when it is opened (LB-01). The dynamic imports
// are the only references to these modules from the entry, so each route has its own chunk. The
// device pages are dark whatever the viewer chose, the others follow the viewer, the participant's
// picker included (DS-12, ADR 0021, MP-20, ADR 0028).

/** `/control/:sessionId/setup`. */
export const ControlSetupRoute = lazyRoute({
  scope: "viewer",
  load: () =>
    import("./ControlPanelPage.js").then((module) => ({ default: module.ControlSetupPage })),
});

/** `/control/:sessionId`. */
export const ControlRunRoute = lazyRoute({
  scope: "viewer",
  load: () =>
    import("./ControlPanelPage.js").then((module) => ({ default: module.ControlRunPage })),
});

/** `/d/:code`: an app page in the viewer's theme (MP-20). */
export const DevicePickerRoute = lazyRoute({
  scope: "viewer",
  load: () =>
    import("../device-host/DevicePickerPage.js").then((module) => ({
      default: module.DevicePickerPage,
    })),
});

/** `/d/:code/:deviceId`. */
export const DeviceRoute = lazyRoute({
  scope: "dark",
  load: () =>
    import("../device-host/DevicePage.js").then((module) => ({ default: module.DevicePage })),
});

/** `/dev/layout/:deviceId`. */
export const DevLayoutRoute = lazyRoute({
  scope: "dark",
  load: () => import("./DevLayoutPage.js").then((module) => ({ default: module.DevLayoutPage })),
});

/** `/dev/instructor/:sessionId`. */
export const DevInstructorRoute = lazyRoute({
  scope: "viewer",
  load: () =>
    import("./DevInstructorPage.js").then((module) => ({ default: module.DevInstructorPage })),
});

/** `/dev/ui`. */
export const DevUiRoute = lazyRoute({
  scope: "viewer",
  load: () => import("./DevUiPage.js").then((module) => ({ default: module.DevUiPage })),
});

/** `/dev/twelve-lead`. */
export const DevTwelveLeadRoute = lazyRoute({
  scope: "viewer",
  load: () =>
    import("./DevTwelveLeadPage.js").then((module) => ({ default: module.DevTwelveLeadPage })),
});

// Dependency rules from docs/architecture/overview.md.
/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "not-to-unresolvable",
      comment: "every import must resolve; this also catches imports of undeclared packages",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "no-non-package-json",
      comment: "npm packages must be declared in a package.json of the importing workspace",
      severity: "error",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "kernel-is-a-leaf",
      comment:
        "kernel source imports nothing internal and no npm packages or Node built-ins; tests may import test libraries",
      severity: "error",
      from: { path: "^packages/kernel/src/", pathNot: "\\.test\\.ts$" },
      to: { pathNot: "^packages/kernel/src/" },
    },
    {
      name: "kernel-tests-stay-in-kernel",
      comment:
        "kernel tests may import kernel and npm test libraries, but no other workspace package",
      severity: "error",
      from: { path: "^packages/kernel/src/.*\\.test\\.ts$" },
      to: { path: "^(apps|devices|tools)/|^packages/(?!kernel/)" },
    },
    {
      name: "protocol-and-i18n-are-leaves",
      comment: "protocol and i18n may depend only on kernel (and on each other)",
      severity: "error",
      from: { path: "^packages/(protocol|i18n)/" },
      to: { path: "^(apps|devices|tools)/|^packages/(?!kernel/|protocol/|i18n/)" },
    },
    {
      name: "pure-packages-stay-pure",
      comment:
        "physiology and waveforms may depend only on kernel, protocol and external pure libraries",
      severity: "error",
      from: { path: "^packages/(physiology|waveforms)/" },
      to: { path: "^(apps|devices|tools)/|^packages/(device-sdk|i18n)/" },
    },
    {
      name: "timeline-stays-pure",
      comment:
        "timeline may depend only on kernel, protocol and external pure libraries; the server and the web app may import it",
      severity: "error",
      from: { path: "^packages/timeline/" },
      to: { path: "^(apps|devices|tools)/|^packages/(?!kernel/|protocol/|timeline/)" },
    },
    {
      name: "scenario-engine-stays-pure",
      comment:
        "scenario-engine may depend only on kernel, protocol, timeline and external pure libraries; the server, the web app and the data codegen may import it",
      severity: "error",
      from: { path: "^packages/scenario-engine/" },
      to: {
        path: "^(apps|devices|tools)/|^packages/(?!kernel/|protocol/|timeline/|scenario-engine/)",
      },
    },
    {
      name: "no-node-builtins-in-pure-or-browser-code",
      severity: "error",
      from: {
        path: "^(packages/(kernel|protocol|physiology|waveforms|timeline|scenario-engine|device-sdk|i18n)|devices|apps/web)/",
      },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "devices-are-isolated",
      severity: "error",
      from: { path: "^devices/([^/]+)/" },
      to: { path: "^(apps/|packages/physiology/|devices/(?!$1/))" },
    },
    {
      name: "server-has-no-ui",
      severity: "error",
      from: { path: "^apps/server/" },
      to: { path: "^(packages/device-sdk/|devices/|apps/web/)|node_modules/solid-js" },
    },
    {
      name: "web-imports-devices-via-registry-only",
      severity: "error",
      from: { path: "^apps/web/", pathNot: "^apps/web/src/devices/registry\\.ts$" },
      to: { path: "^devices/" },
    },
    {
      name: "no-deep-imports-into-packages",
      comment:
        "import other workspace packages through their public entries only: src/index.ts and subpath entries src/<name>/index.ts (a test-only subpath entry is src/<name>/index.test-support.ts)",
      severity: "error",
      from: { path: "^((apps|packages|devices|tools)/[^/]+)/" },
      to: {
        path: "^(packages|devices)/[^/]+/src/(?!index\\.ts$|[^/]+/index\\.ts$|[^/]+/index\\.test-support\\.ts$)",
        pathNot: "^$1/",
      },
    },
    {
      name: "no-test-support-in-source",
      comment:
        "test-only modules (*.test-support.ts(x), TE-14) are imported only by tests and other test-only modules",
      severity: "error",
      from: { pathNot: "\\.test\\.tsx?$|\\.test-support\\.tsx?$|^e2e/" },
      to: { path: "\\.test-support\\.tsx?$" },
    },
    {
      name: "device-sdk-imports-no-device-app-or-tool",
      comment:
        "the device SDK is the contract that devices and the web app build on; it imports no device, no app and no tool",
      severity: "error",
      from: { path: "^packages/device-sdk/" },
      to: { path: "^(apps|devices|tools)/" },
    },
    {
      name: "no-unimported-source",
      comment:
        "a source file that no non-test file imports is dead code. Excluded: tests and test-only modules, the entry points of the apps and tools (main.ts, lint-main.ts, main.tsx), the test setup of the web app, the device template (copied, never imported), and the two panels of MonitorL15 that belong to an option the device does not offer yet (docs/ideas.md). A new exception needs a reason here.",
      severity: "error",
      scope: "module",
      module: {
        path: "^(apps|packages|devices|tools)/[^/]+/src/.*\\.tsx?$",
        pathNot: [
          "\\.test\\.tsx?$",
          "\\.test-support\\.tsx?$",
          "/(main|lint-main)\\.tsx?$",
          "^apps/web/src/test-setup\\.ts$",
          "^devices/_template/",
          "^devices/monitor-l15/src/screen/panels/(FullScreenPanel|CharacterEntry)\\.tsx$",
        ],
        numberOfDependentsLessThan: 1,
      },
      from: { pathNot: "\\.test\\.tsx?$|\\.test-support\\.tsx?$" },
    },
    {
      name: "no-relative-imports-across-packages",
      comment: "reach other workspace packages by package name, not by relative path",
      severity: "error",
      from: { path: "^((apps|packages|devices|tools)/[^/]+)/" },
      to: { path: "^(apps|packages|devices|tools)/", pathNot: "^$1/", dependencyTypes: ["local"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|coverage)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    combinedDependencies: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs", ".json"],
    },
  },
};

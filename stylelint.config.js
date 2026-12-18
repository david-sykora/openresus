// Rules from docs/standards/css-ui.md (UI-xx).
export default {
  extends: ["stylelint-config-standard"],
  plugins: ["stylelint-declaration-strict-value"],
  ignoreFiles: [
    "**/node_modules/**",
    "**/dist/**",
    "**/coverage/**",
    "**/playwright-report/**",
    "**/test-results/**",
    ".verify-gate/**",
    ".worktrees/**",
    "reference/**",
    "assets-src/**",
  ],
  rules: {
    // UI-21: control panel values come from design tokens.
    "scale-unlimited/declaration-strict-value": [
      ["/color$/", "background-color", "border-color", "fill", "stroke"],
      { ignoreValues: ["transparent", "currentcolor", "inherit", "none", "initial", "unset"] },
    ],
    "selector-class-pattern": "^[a-z][a-zA-Z0-9]+$",
  },
  overrides: [
    {
      // UI-01, UI-02: device scenes use px only and no media or container queries.
      files: ["devices/**/*.css", "packages/device-sdk/**/*.css"],
      rules: {
        "unit-allowed-list": ["px", "deg", "ms", "s"],
        "at-rule-disallowed-list": ["media", "container"],
        "scale-unlimited/declaration-strict-value": null,
      },
    },
    {
      // Design tokens are where raw values are defined.
      files: ["apps/web/src/styles/tokens.css", "apps/web/src/styles/reset.css"],
      rules: {
        "scale-unlimited/declaration-strict-value": null,
        // Keep the written hex: #000c must stay short, #ffcc66 must stay long (the design reference).
        "color-hex-length": null,
        "at-rule-no-unknown": [true, { ignoreAtRules: ["custom-media"] }],
      },
    },
    {
      // UI-22: app modules use the named custom media (and reduced motion), not raw widths.
      files: ["apps/web/**/*.module.css"],
      rules: {
        "media-feature-name-allowed-list": [
          "--split",
          "--wide",
          "--large",
          "prefers-reduced-motion",
        ],
      },
    },
  ],
};

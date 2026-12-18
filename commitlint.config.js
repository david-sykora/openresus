// Conventional Commits as described in docs/standards/git-workflow.md. This file is the single
// source of the allowed types and scopes; the standard points here instead of repeating the list.
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [
      2,
      "always",
      ["feat", "fix", "docs", "test", "refactor", "chore", "build", "ci", "perf", "style"],
    ],
    "scope-enum": [
      2,
      "always",
      [
        "kernel",
        "protocol",
        "server",
        "web",
        "device-sdk",
        "monitor-l15",
        "monitor-c3",
        "monitor-b8",
        "monitor-d3",
        "monitor-g1",
        "physiology",
        "scenario-engine",
        "waveforms",
        "timeline",
        "i18n",
        "tools",
        "docs",
        "deps",
        "visual",
        "scenarios",
        "e2e",
        "docker",
        "rpi",
      ],
    ],
    "subject-case": [2, "always", "lower-case"],
    "header-max-length": [2, "always", 72],
  },
};

// Flat-config equivalent of the Tweag base (eslint:recommended +
// plugin:security/recommended) plus the project rules in
// docs/standards/typescript.md. Removing any part of the base is not allowed.
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import js from "@eslint/js";
import { recommended as eslintCommentsRecommended } from "@eslint-community/eslint-plugin-eslint-comments/configs";
import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier/flat";
import i18next from "eslint-plugin-i18next";
import { importX } from "eslint-plugin-import-x";
import security from "eslint-plugin-security";
import solid from "eslint-plugin-solid/configs/typescript";
import unicorn from "eslint-plugin-unicorn";
import globals from "globals";
import { configs as tsEslintConfigs } from "typescript-eslint";

/**
 * Every workspace package folder (`apps/*`, `packages/*`, `devices/*`, `tools/*` with a
 * `package.json`).
 */
const WORKSPACE_PACKAGE_DIRS = ["apps", "packages", "devices", "tools"].flatMap((group) =>
  readdirSync(join(import.meta.dirname, group))
    .map((name) => join(import.meta.dirname, group, name))
    .filter((dir) => existsSync(join(dir, "package.json"))),
);

/**
 * An import must be declared in a `package.json`. Types count (`includeTypes`), and so do
 * the workspace packages (`includeInternal`), which resolve to a folder outside `node_modules`.
 * Tests, test support and configuration files may also use what only the root declares (`vitest`,
 * `fast-check`); the code in `src/` may use only what its own package declares, because the root
 * also declares `@openresus/kernel`, `@openresus/protocol` and `zod`, and a package that forgot
 * them would still resolve them through the root `node_modules`.
 */
const EXTRANEOUS_OPTIONS = { includeInternal: true, includeTypes: true };

const TIME_AND_RANDOM_MESSAGE =
  "Domain code must use the injected Clock and Rng (docs/standards/typescript.md TS-40).";

const DOMAIN_CODE = [
  "packages/kernel/src/**",
  "packages/physiology/src/**",
  "packages/waveforms/src/**",
  "packages/timeline/src/**",
  "packages/scenario-engine/src/**",
  "packages/protocol/src/**",
  "devices/*/src/machine/**",
  "apps/server/src/domain/**",
];

const DEVICE_CODE = ["devices/*/src/**", "packages/device-sdk/src/**"];

/**
 * TS-62: never inject HTML. A block that sets `no-restricted-properties` replaces the whole rule,
 * so every such block spreads this list.
 */
const HTML_BAN = [
  { property: "innerHTML", message: "Never inject HTML (TS-62)." },
  { property: "outerHTML", message: "Never inject HTML (TS-62)." },
  { property: "insertAdjacentHTML", message: "Never inject HTML (TS-62)." },
  { object: "document", property: "write", message: "Never inject HTML (TS-62)." },
];

export default defineConfig(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "**/*.generated.ts",
      "reference/**",
      "assets-src/**",
      "playwright-report/**",
      // Git-ignored scratch output, which may hold whole copies of the repository.
      "build/**",
      "test-results/**",
      ".verify-gate/**",
      // Git worktrees hold copies of the repository; each one is linted by its own `pnpm verify`,
      // never by the main checkout.
      ".worktrees/**",
    ],
  },

  // Tweag base.
  js.configs.recommended,
  security.configs.recommended,

  // Strict TypeScript.
  ...tsEslintConfigs.strictTypeChecked,
  ...tsEslintConfigs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.es2024 },
    },
  },

  eslintCommentsRecommended,
  importX.flatConfigs.recommended,
  // The typescript preset sets the import-x resolver to `typescript`, which is the package
  // `eslint-import-resolver-typescript`. Without it `import-x/no-cycle`, `order` and
  // `no-unresolved` stop working, so the package stays a dev dependency.
  importX.flatConfigs.typescript,

  {
    plugins: { unicorn },
    rules: {
      // TS-01
      "@typescript-eslint/no-explicit-any": "error",
      // TS-03: no inline object type literals outside type aliases and interfaces.
      "no-restricted-syntax": [
        "error",
        {
          selector: ":not(TSTypeAliasDeclaration) > TSTypeLiteral",
          message: "Use a named interface or type alias instead of an inline object type (TS-03).",
        },
        {
          selector: "TSEnumDeclaration",
          message: "Use a string literal union instead of an enum (TS-14).",
        },
        {
          selector: "ExportDefaultDeclaration",
          message: "Use named exports (TS-35).",
        },
      ],
      // TS-04
      "@typescript-eslint/explicit-function-return-type": [
        "error",
        { allowTypedFunctionExpressions: true, allowHigherOrderFunctions: false },
      ],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      // TS-05
      "@typescript-eslint/prefer-readonly": "error",
      // TS-07
      "@typescript-eslint/consistent-type-definitions": ["error", "interface"],
      // TS-08
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "as", objectLiteralTypeAssertions: "never" },
      ],
      // TS-10
      "@typescript-eslint/prefer-nullish-coalescing": "error",
      "@typescript-eslint/strict-boolean-expressions": [
        "error",
        { allowString: false, allowNumber: false, allowNullableObject: true },
      ],
      // TS-11
      "@typescript-eslint/no-non-null-assertion": "error",
      // TS-15
      "@typescript-eslint/naming-convention": [
        "error",
        {
          selector: "typeParameter",
          format: ["PascalCase"],
          custom: { regex: "^T[A-Z][A-Za-z]+$", match: true },
        },
        { selector: "typeLike", format: ["PascalCase"] },
        { selector: "variable", format: ["camelCase", "UPPER_CASE", "PascalCase"] },
        { selector: "function", format: ["camelCase", "PascalCase"] },
      ],
      // TS-16
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      // TS-20, TS-21
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/only-throw-error": "error",
      "@typescript-eslint/prefer-promise-reject-errors": "error",
      // TS-23
      "no-empty": ["error", { allowEmptyCatch: false }],
      // TS-32
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { fixStyle: "separate-type-imports" },
      ],
      "import-x/order": [
        "error",
        {
          groups: ["builtin", "external", "internal", ["parent", "sibling", "index"], "type"],
          pathGroups: [{ pattern: "@openresus/**", group: "internal" }],
          pathGroupsExcludedImportTypes: ["builtin"],
          "newlines-between": "always",
          alphabetize: { order: "asc", caseInsensitive: true },
        },
      ],
      "import-x/no-default-export": "error",
      "import-x/no-cycle": "error",
      "import-x/no-commonjs": "error",
      // TS-33
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ["error", 10],
      // TS-34
      "unicorn/filename-case": ["error", { cases: { kebabCase: true, pascalCase: true } }],
      // TS-37
      "no-console": "error",
      // TS-62
      "no-restricted-properties": ["error", ...HTML_BAN],
      // TS-81
      "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }],
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
      "@eslint-community/eslint-comments/disable-enable-pair": "error",
      // TS-83
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description", "ts-ignore": true, "ts-nocheck": true },
      ],
    },
  },

  // Undeclared imports, as [files, ignores, package folders whose package.json counts].
  // Files outside the packages read the root `package.json`; the code in `src/` only its own.
  ...[
    [["**/*"], [], [import.meta.dirname]],
    ...WORKSPACE_PACKAGE_DIRS.flatMap((dir) => {
      const folder = relative(import.meta.dirname, dir);
      const tests = [
        `${folder}/src/**/*.test.{ts,tsx}`,
        `${folder}/src/**/*.test-support.{ts,tsx}`,
      ];
      return [
        [[`${folder}/**`], [], [dir, import.meta.dirname]],
        [[`${folder}/src/**`], tests, [dir]],
      ];
    }),
  ].map(([files, ignores, packageDir]) => ({
    files,
    ignores,
    rules: {
      "import-x/no-extraneous-dependencies": ["error", { ...EXTRANEOUS_OPTIONS, packageDir }],
    },
  })),

  // TS-40: no time or randomness globals in domain code.
  // The system clock is the only kernel file allowed to use real timers and time.
  {
    files: DOMAIN_CODE,
    ignores: ["packages/kernel/src/system-clock.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "setTimeout", message: TIME_AND_RANDOM_MESSAGE },
        { name: "setInterval", message: TIME_AND_RANDOM_MESSAGE },
        { name: "performance", message: TIME_AND_RANDOM_MESSAGE },
        { name: "window", message: "Domain code has no DOM access." },
        { name: "document", message: "Domain code has no DOM access." },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.name='Date'][property.name='now']",
          message: TIME_AND_RANDOM_MESSAGE,
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: TIME_AND_RANDOM_MESSAGE,
        },
        {
          selector: "MemberExpression[object.name='Math'][property.name='random']",
          message: TIME_AND_RANDOM_MESSAGE,
        },
        {
          selector: ":not(TSTypeAliasDeclaration) > TSTypeLiteral",
          message: "Use a named interface or type alias instead of an inline object type (TS-03).",
        },
        {
          selector: "TSEnumDeclaration",
          message: "Use a string literal union instead of an enum (TS-14).",
        },
        {
          selector: "ExportDefaultDeclaration",
          message: "Use named exports (TS-35).",
        },
      ],
    },
  },

  // Solid components.
  {
    files: ["**/*.tsx"],
    ...solid,
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser },
    },
    rules: {
      ...solid.rules,
      "solid/no-innerhtml": ["error", { allowStatic: false }],
    },
  },

  // UI-42: no literal user-visible text in JSX; use t().
  {
    files: ["**/*.tsx"],
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": ["error", { mode: "jsx-text-only" }],
    },
  },

  // UI-04: only FixedStage may read the viewport.
  {
    files: DEVICE_CODE,
    ignores: ["packages/device-sdk/src/stage/FixedStage.tsx"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "window",
          property: "innerWidth",
          message: "Only FixedStage reads the viewport (UI-04).",
        },
        {
          object: "window",
          property: "innerHeight",
          message: "Only FixedStage reads the viewport (UI-04).",
        },
        {
          object: "window",
          property: "screen",
          message: "Only FixedStage reads the viewport (UI-04).",
        },
        ...HTML_BAN,
      ],
    },
  },

  // Tests: allow longer files and functions, Vitest globals not used (explicit imports).
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "e2e/**/*.ts"],
    rules: {
      "max-lines": "off",
      "max-lines-per-function": "off",
    },
  },

  // Build-time tools and tests read files whose paths come from git or the
  // test itself, never from end users (TS-63 scope note).
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "eslint.config.js"],
    rules: { "security/detect-non-literal-fs-filename": "off" },
  },
  {
    files: ["**/*.ts"],
    ignores: ["apps/**", "packages/**", "devices/**"],
    rules: {
      "security/detect-non-literal-fs-filename": "off",
    },
  },

  // Configuration files may use default exports and Node globals.
  {
    files: ["*.config.{js,ts,cjs,mjs}", "**/*.config.{js,ts,cjs,mjs}", ".dependency-cruiser.cjs"],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "no-restricted-syntax": "off",
      "import-x/no-default-export": "off",
      "import-x/no-commonjs": "off",
    },
  },
  {
    files: ["**/*.{js,cjs,mjs}"],
    ...tsEslintConfigs.disableTypeChecked,
  },

  // Must stay last: turns off stylistic rules that conflict with Prettier.
  prettier,
);

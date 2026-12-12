// Lint rules: catch real mistakes (unused / undefined names, unreachable code), not style (Prettier does that).
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/**", "e2e-out/**", ".venv/**", "extension/core/vendor/**"] },
  js.configs.recommended,
  {
    files: ["extension/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none", varsIgnorePattern: "^_" }],
      "no-empty": ["warn", { allowEmptyCatch: true }],
      "no-control-regex": "error",
    },
  },
  {
    // page-side scripts are classic scripts, not modules
    files: ["extension/features/orders/page/*.js", "extension/features/publish/page/*.js"],
    languageOptions: { sourceType: "script" },
  },
  {
    files: ["tests/**/*.{js,mjs}", "scripts/**/*.{js,mjs}", "eslint.config.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node } },
    rules: { "no-unused-vars": ["warn", { args: "none", varsIgnorePattern: "^_" }] },
  },
  {
    // components and their framework (.claude/skills/mygrail-conventions): a blank line around every getter and method, none
    // between fields
    files: [
      "extension/core/ui/component/**/*.js",
      "extension/components/**/*.js",
      "extension/features/*/components/**/*.js",
      "extension/app/components/**/*.js",
    ],
    rules: {
      "lines-between-class-members": [
        "warn",
        {
          enforce: [
            { blankLine: "always", prev: "*", next: "method" },
            { blankLine: "always", prev: "method", next: "*" },
            { blankLine: "never", prev: "field", next: "field" },
          ],
        },
      ],
    },
  },
  {
    files: ["tools/**/*.cjs"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
  },
];

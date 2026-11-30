// Lint rules: catch real mistakes (unused / undefined names, unreachable code), not style (Prettier does that).
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/**", "e2e-out/**", ".venv/**"] },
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
    files: ["tests/**/*.{js,mjs}", "eslint.config.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node } },
    rules: { "no-unused-vars": ["warn", { args: "none", varsIgnorePattern: "^_" }] },
  },
];

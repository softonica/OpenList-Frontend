import js from "@eslint/js"
import globals from "globals"
import tseslint from "typescript-eslint"
import solid from "eslint-plugin-solid"

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "public/**",
      "coverage/**",
      "src/lang/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  solid.configs["flat/recommended"],
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      // The codebase uses these patterns deliberately; keep ESLint as a
      // regression guard for new work instead of forcing a mass refactor.
      "@typescript-eslint/no-explicit-any": "off",
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-expressions": "warn",
      "@typescript-eslint/ban-ts-comment": "warn",
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-namespace": ["error", { allowDeclarations: true }],
      "@typescript-eslint/no-this-alias": "warn",
      "prefer-const": "warn",
      "no-useless-assignment": "warn",
      "no-useless-escape": "warn",
      "no-empty": "warn",
      "no-setter-return": "warn",
      "preserve-caught-error": "warn",
      // `on:click` / explicit <For>-style maps are established conventions.
      "solid/no-unknown-namespaces": "off",
      "solid/no-innerhtml": "warn",
      "solid/prefer-for": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
)

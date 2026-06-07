import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// eslint-config-next 16 ships native flat configs — import them directly
// (no FlatCompat wrapper, which the validator rejects).
const config = [
  {
    ignores: [
      "tests/**",
      "playwright.config.ts",
      ".next/**",
      "node_modules/**",
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
];

export default config;

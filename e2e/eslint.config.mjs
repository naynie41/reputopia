import base from "@sr/config/eslint";

export default [
  ...base,
  { ignores: ["playwright-report/**", "test-results/**", "playwright/**"] },
];

import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  client: "@hey-api/client-fetch",
  // 用补过入参的副本生成，见 scripts/patch-openapi.mjs
  input: "./.openapi.patched.json",
  output: {
    path: "./src/api",
    postProcess: ["eslint", "prettier"],
  },
  types: {
    enums: "javascript",
  },
  services: {
    asClass: true,
  },
  plugins: [
    {
      name: '@hey-api/client-next',
      runtimeConfigPath: '../runtime.config',
    },
  ],
});

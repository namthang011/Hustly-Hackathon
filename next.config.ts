import type { NextConfig } from "next";
const config: NextConfig = {
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  serverExternalPackages: ["pdf-parse", "mammoth", "@napi-rs/canvas"],
  outputFileTracingIncludes: {
    "/api/rules/preview": [
      "./node_modules/@napi-rs/canvas/**/*",
      "./node_modules/@napi-rs/canvas-*/**/*",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
};
export default config;

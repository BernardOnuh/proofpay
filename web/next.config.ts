import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (local Postgres) ships WASM and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Hide Next.js's floating developer button; it looks like part of the app in demos.
  devIndicators: { appIsrStatus: false, buildActivity: false },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (local Postgres) ships WASM and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
};

export default nextConfig;

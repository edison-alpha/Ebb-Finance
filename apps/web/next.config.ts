import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  reactStrictMode: true,
  // The workspace root: @ebb/sdk lives next to this app and is used as TypeScript source.
  turbopack: { root: path.resolve("../..") },
  transpilePackages: ["@ebb/sdk"],
};

export default config;

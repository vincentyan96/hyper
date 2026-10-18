import type { NextConfig } from "next";

// Static export: every page is generated at build time from public/data/*.json
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;

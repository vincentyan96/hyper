import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { NextConfig } from "next";

// The public NEXT_PUBLIC_* values (Firebase web config, LINE channel ID) live in the project root
// .env next to the other variables; Next.js only reads web/.env*, so copy them in here.
// Values already in the environment (update.sh sources .env) win.
function rootPublicEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const line of readFileSync(join(__dirname, "..", ".env"), "utf-8").split("\n")) {
      const m = /^\s*(NEXT_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) out[m[1]] = process.env[m[1]] ?? m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    // no .env (fresh clone): login stays switched off
  }
  return out;
}

// Static export: every page is generated at build time from public/data/*.json
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  env: rootPublicEnv(),
};

export default nextConfig;

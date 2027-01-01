import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The home session sheet reads these part files (src/lib/next-steps.ts);
  // trace them so ISR regeneration on the server finds them too.
  outputFileTracingIncludes: {
    "/": [
      "../../templates/parts/*/*/files/apps/*/.env*.example",
      "../../templates/parts/data/*/compose.service.yml",
    ],
  },
};

export default nextConfig;

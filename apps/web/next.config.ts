import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The home session sheet reads these template files (src/lib/next-steps.ts);
  // trace them so ISR regeneration on the server finds them too.
  outputFileTracingIncludes: {
    "/": [
      "../../templates/templates/*/apps/*/.env*.example",
      "../../templates/templates/*/docker-compose.yml",
    ],
  },
};

export default nextConfig;

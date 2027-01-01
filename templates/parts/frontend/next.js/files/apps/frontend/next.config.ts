import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // apps/frontend/Dockerfile sets NEXT_OUTPUT=standalone: the image then runs the
  // minimal server.js from .next/standalone. Local `next build` and `next start` stay as usual.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
};

export default nextConfig;

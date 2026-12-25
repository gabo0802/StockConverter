import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  // Stop `next dev` from writing an AGENTS.md into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

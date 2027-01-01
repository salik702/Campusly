import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root so Turbopack does not walk up into a parent lockfile.
  turbopack: {
    root: process.cwd(),
  },
  images: {
    // Campus photographs are pre-optimised to WebP by scripts/prepare-images.mjs.
    unoptimized: true,
  },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;

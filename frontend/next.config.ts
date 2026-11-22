import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The floating dev badge sits over the sidebar account menu; errors still surface in the overlay.
  devIndicators: false,
  // Lets a second dev server run from this directory (for example to test against
  // another backend) without fighting over the .next lock. Unset in normal use.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;

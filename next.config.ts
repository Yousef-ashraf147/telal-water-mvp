import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Product images are already compressed WebP assets. Serving them directly also keeps
  // localhost independent from Cloudflare's production-only image binding.
  images: { unoptimized: true },
};

export default nextConfig;

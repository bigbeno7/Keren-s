import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600, 2000],
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
  },
  // Allow opening the dev server from a phone on the same Wi‑Fi network.
  allowedDevOrigins: ["*.local", "192.168.*.*", "10.*.*.*"],
  async redirects() {
    return [{ source: "/sell", destination: "/lend", permanent: true }];
  },
  experimental: {
    // Phone photos are resized in the browser, but leave headroom for several at once.
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;

// `next dev` gets local D1 / KV bindings (same as `wrangler dev`).
initOpenNextCloudflareForDev();

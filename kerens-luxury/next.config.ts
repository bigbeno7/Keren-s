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
  // Route groups like app/(site) end up in client chunk file names. Some clients request "(" as "%28",
  // and Cloudflare static assets answer that with a redirect to the same URL, which loops and breaks the page.
  // Keep browser chunk names free of parentheses.
  webpack(config, { isServer, dev }) {
    if (!isServer && !dev) {
      const clean = (name: string) => name.replace(/[()]/g, "");
      config.output.filename = (data: { chunk?: { name?: string | null } }) =>
        data.chunk?.name ? `static/chunks/${clean(data.chunk.name)}-[chunkhash].js` : "static/chunks/[name]-[chunkhash].js";
    }
    return config;
  },
  experimental: {
    // Phone photos are resized in the browser, but leave headroom for several at once.
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;

// `next dev` gets local D1 / KV bindings (same as `wrangler dev`).
initOpenNextCloudflareForDev();

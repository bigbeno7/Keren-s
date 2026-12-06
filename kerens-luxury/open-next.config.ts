import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Default config: the prototype has no server data, so no KV/R2 cache is needed yet.
// Phase B (bookings, uploads) will add R2/D1 bindings here.
export default defineCloudflareConfig();

// Secrets for KEREN'S Media Connect, set in Cloudflare (Workers → keren-s → Settings → Variables and Secrets).
// Never in the repo. Each one is a long random key; a client sends it as "Authorization: Bearer <key>".
interface CloudflareEnv {
  /** Email Routing: alerts to Keren (server/alerts.ts). Delivers only to addresses verified in the Cloudflare account. */
  EMAIL?: SendEmail;
  CONNECT_KEY_CHATGPT?: string;
  CONNECT_KEY_CLAUDE?: string;
  /** Optional: comma-separated hosts imports may come from (e.g. "fal.media,*.fal.media"). Unset = any public host. */
  CONNECT_ALLOWED_HOSTS?: string;
  /** fal.ai key for videos made in the admin ("סרטון על דוגמנית"). Secret, set in Cloudflare only. */
  FAL_KEY?: string;
  /** Optional: the fal image-to-video model (default in server/genvideo.ts). */
  FAL_VIDEO_MODEL?: string;
}

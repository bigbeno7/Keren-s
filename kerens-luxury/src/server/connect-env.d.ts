// Secrets for KEREN'S Media Connect, set in Cloudflare (Workers → keren-s → Settings → Variables and Secrets).
// Never in the repo. Each one is a long random key; a client sends it as "Authorization: Bearer <key>".
interface CloudflareEnv {
  CONNECT_KEY_CHATGPT?: string;
  CONNECT_KEY_CLAUDE?: string;
  /** Optional: comma-separated hosts imports may come from (e.g. "fal.media,*.fal.media"). Unset = any public host. */
  CONNECT_ALLOWED_HOSTS?: string;
}

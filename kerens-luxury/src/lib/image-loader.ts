/**
 * next/image loader: photos uploaded in the admin app (/media/...) are already
 * resized in the browser and served from KV — pass a width hint so small slots
 * get the thumbnail. Everything else goes through Next's image optimiser as usual.
 */
export default function loader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  if (src.startsWith("/media/")) return `${src}?w=${width}`;
  // Local `next dev` has no image optimiser binding — serve the original.
  if (process.env.NODE_ENV === "development") return src;
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality || 75}`;
}

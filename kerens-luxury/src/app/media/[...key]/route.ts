import { getPhoto } from "@/server/media";

/** Serves photos uploaded from the admin app. `?w=` ≤ 828 → the 640px thumbnail. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const base = key.join("/");
  if (!/^p\/[a-z0-9]+$/.test(base)) return new Response("Not found", { status: 404 });
  const w = Number(new URL(req.url).searchParams.get("w") || 0);
  let got = w && w <= 828 ? await getPhoto(`${base}-t`) : null;
  if (!got?.value) got = await getPhoto(base);
  if (!got?.value) return new Response("Not found", { status: 404 });
  return new Response(got.value, {
    headers: {
      "Content-Type": got.metadata?.type ?? "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

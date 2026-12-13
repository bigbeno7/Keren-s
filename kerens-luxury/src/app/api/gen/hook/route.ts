import { advanceVideo, hookOk } from "@/server/genvideo";

/** fal calls this when a video job ends. The body is not trusted: we only check the job with fal ourselves. */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get("job") ?? "";
  try {
    if (!/^gen_[a-z0-9]+$/.test(id) || !(await hookOk(id, q.get("t") ?? ""))) return new Response("forbidden", { status: 403 });
    await advanceVideo(id);
    return new Response("ok");
  } catch (e) {
    console.error("gen hook", e);
    return new Response("error", { status: 500 });
  }
}

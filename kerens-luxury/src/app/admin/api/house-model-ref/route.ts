import { isAdmin } from "@/server/auth";
import { ConnectError } from "@/server/connect";
import { addModelRef } from "@/server/house-models";

/**
 * POST the raw bytes of one house-model reference photo, exactly as in the package (not resized).
 *   ?model=KR-HM-ELLA&kind=body&status=anchor&label=…&source=<path in the package>&sha256=<registry checksum, optional>
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  try {
    const out = await addModelRef(q.get("model") ?? "", new Uint8Array(await req.arrayBuffer()), {
      kind: q.get("kind") ?? "", status: q.get("status") ?? "", label: q.get("label") ?? "", source: q.get("source") ?? "", sha256: q.get("sha256") ?? undefined,
    });
    return Response.json({ result: out.result, ref: { id: out.ref.id, src: out.ref.src, sha256: out.ref.sha256, bytes: out.ref.bytes, status: out.ref.status } });
  } catch (e) {
    const status = e instanceof ConnectError ? e.status : 500;
    if (!(e instanceof ConnectError)) console.error("house model ref", e);
    return Response.json({ error: e instanceof Error ? e.message : "שגיאה בשמירה" }, { status });
  }
}

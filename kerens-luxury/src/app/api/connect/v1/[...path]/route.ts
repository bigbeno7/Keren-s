/**
 * KEREN'S Media Connect — REST API. Key in "Authorization: Bearer <key>".
 *   GET  /api/connect/v1/openapi.json          (no key) the API description
 *   GET  /whoami · /items[?status] · /items/{KR-…} · /models · /models/{HM-…}
 *   POST /imports  JSON { item_id, kind, url, model_id?, note?, generator?, ai_generated?, idempotency_key? }
 *   POST /imports?item_id=…&kind=…[&model_id&note&generator&idempotency_key]  with the file itself as the body
 *   GET  /imports[?item_id] · /imports/{job_id}
 * Everything imported is a preview; nothing here can publish, delete, change prices or read customers.
 */
import { authenticate, logFailedAuth, ConnectError, importMedia, jobView, logConnect, rateLimit, parseItemId } from "@/server/connect";
import { runTool, openApi } from "@/server/connect-api";

export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (e: unknown) => {
  const err = e instanceof ConnectError ? e : new ConnectError("server_error", "Server error", 500);
  const job = (e as { job?: { id: string; status: string; error: string } }).job;
  return json({ error: { code: err.code, message: err.message }, ...(job ? { job: { job_id: job.id, status: job.status, error: job.error } } : {}) }, err.status);
};
const ipOf = (req: Request) => req.headers.get("cf-connecting-ip") ?? "";

async function handle(req: Request, path: string[]) {
  const route = path.join("/");
  if (req.method === "GET" && route === "openapi.json") return json(openApi());
  const actor = await authenticate(req);
  if (!actor) {
    await logFailedAuth(ipOf(req), `${req.method} /${route}`).catch(() => {});
    return json({ error: { code: "unauthorized", message: "Missing or wrong key (Authorization: Bearer <key>)." } }, 401);
  }
  const ip = ipOf(req);
  const q = Object.fromEntries(new URL(req.url).searchParams);
  try {
    const [a, b, extra] = path;
    if (extra) throw new ConnectError("not_found", "No such endpoint.", 404);
    if (req.method === "GET") {
      if (a === "whoami" && !b) return json(await runTool("whoami", {}, actor, ip));
      if (a === "items") return json(b ? await runTool("get_item", { item_id: b }, actor, ip) : await runTool("list_items", { status: q.status }, actor, ip));
      if (a === "models") return json(b ? await runTool("get_house_model", { model_id: b }, actor, ip) : await runTool("list_house_models", { include_inactive: q.include_inactive === "true" }, actor, ip));
      if (a === "imports") return json(b ? await runTool("get_import", { job_id: b }, actor, ip) : await runTool("list_imports", q.item_id ? { item_id: q.item_id } : {}, actor, ip));
    }
    if (req.method === "POST" && a === "imports" && !b) {
      const ct = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (ct === "application/json") {
        const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
        if (!body || typeof body !== "object") throw new ConnectError("bad_json", "Send a JSON object.");
        const out = (await runTool("import_media", body, actor, ip)) as { status: string };
        return json(out, out.status === "done" ? 201 : 200);
      }
      // The file itself in the body (used when the file is not on a public link, e.g. from the Drive inbox).
      if (!req.body) throw new ConnectError("no_source", "Send JSON with url, or the file as the request body.");
      const declared = Number(req.headers.get("content-length") || 0);
      if (declared > 100 * 1024 * 1024) throw new ConnectError("too_large", "The file is too large.", 413);
      await rateLimit(actor, true);
      let itemId = "";
      try { itemId = parseItemId(q.item_id); } catch { /* importMedia reports it */ }
      try {
        const { via, ...rest } = q;
        const job = await importMedia(actor === "claude" && via === "drive" ? "drive" : actor, { ...rest, ai_generated: rest.ai_generated === "false" ? false : true }, req.body);
        await logConnect(actor, "upload_media", itemId, true, { job: job.id, status: job.status, asset: job.asset_id, bytes: declared }, ip);
        return json(await jobView(job), job.status === "done" ? 201 : 200);
      } catch (e) {
        await logConnect(actor, "upload_media", itemId, false, { message: e instanceof Error ? e.message : "" }, ip).catch(() => {});
        throw e;
      }
    }
    throw new ConnectError("not_found", "No such endpoint.", 404);
  } catch (e) {
    return fail(e);
  }
}

type Ctx = { params: Promise<{ path: string[] }> };
export async function GET(req: Request, { params }: Ctx) { return handle(req, (await params).path); }
export async function POST(req: Request, { params }: Ctx) { return handle(req, (await params).path); }

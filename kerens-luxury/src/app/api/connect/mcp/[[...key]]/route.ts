/**
 * KEREN'S Media Connect — MCP server (Streamable HTTP, stateless, JSON answers).
 *   URL: /api/connect/mcp            key in "Authorization: Bearer <key>" (preferred)
 *        /api/connect/mcp/<key>      for MCP clients that cannot send a header (treat that link as the key)
 * Same tools as the REST API (server/connect-api.ts). Nothing here can publish, delete or read customers.
 */
import { authenticate, logFailedAuth, ConnectError } from "@/server/connect";
import { TOOLS, runTool } from "@/server/connect-api";

export const dynamic = "force-dynamic";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS =
  "KEREN'S Media Connect. Workflow for item media: 1) get_item for the garment and its source photos; " +
  "2) the house model: when a model is named (e.g. \"אלה\" / \"Ella\"), call get_house_model with that name; otherwise use the item's house_model or ask. " +
  "Fetch ALL her identity_references (fixed face / full-body anchors) and keep her identity, face and body exactly. candidate_references are not approved: never use them as identity masters. " +
  "If the model is not found or an identity reference cannot be opened, STOP: never substitute another model or a lookalike, and never rename or recreate a model; " +
  "3) make the image/video; the garment comes only from the item's photos; check fidelity to the original garment (cut, colour, fabric, details) and to the model; " +
  "4) import_media with the direct https file link, model_id and your quality notes; " +
  "5) give Ben/Keren the preview_url. Imports are previews only: never say something is published — only they publish, in the admin.";

type Msg = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const rpcError = (id: Msg["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function answer(m: Msg, actor: Awaited<ReturnType<typeof authenticate>> & string, ip: string) {
  const id = m.id;
  switch (m.method) {
    case "initialize": {
      const want = String(m.params?.protocolVersion ?? "");
      return {
        jsonrpc: "2.0", id,
        result: {
          protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[1],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "kerens-media-connect", title: "KEREN'S Media Connect", version: "1.0.0" },
          instructions: INSTRUCTIONS,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0", id,
        result: {
          tools: TOOLS.map((t) => ({
            name: t.name, title: t.title, description: t.description, inputSchema: t.input,
            annotations: { title: t.title, readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: true, openWorldHint: !t.readOnly },
          })),
        },
      };
    case "tools/call": {
      const name = String(m.params?.name ?? "");
      const args = (m.params?.arguments ?? {}) as Record<string, unknown>;
      if (!TOOLS.some((t) => t.name === name)) return rpcError(id, -32602, `Unknown tool: ${name}`);
      try {
        const out = await runTool(name, args, actor, ip);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: out } };
      } catch (e) {
        const err = e instanceof ConnectError ? e : new ConnectError("server_error", "Server error", 500);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Error (${err.code}): ${err.message}` }], isError: true } };
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${m.method}`);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ key?: string[] }> }) {
  const urlKey = (await params).key?.[0] ?? "";
  const ip = req.headers.get("cf-connecting-ip") ?? "";
  const actor = await authenticate(req, urlKey);
  if (!actor) {
    await logFailedAuth(ip, "POST /mcp").catch(() => {});
    return Response.json(rpcError(null, -32001, "Unauthorized: missing or wrong key."), { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="kerens-media-connect"' } });
  }
  const body = (await req.json().catch(() => null)) as Msg | Msg[] | null;
  if (!body || typeof body !== "object") return Response.json(rpcError(null, -32700, "Parse error"), { status: 400 });
  const list = Array.isArray(body) ? body : [body];
  const out = [];
  for (const m of list) {
    if (m.id === undefined || m.id === null) continue; // notifications (e.g. notifications/initialized) get no answer
    out.push(await answer(m, actor, ip));
  }
  if (!out.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? out : out[0], { headers: { "Cache-Control": "no-store" } });
}

const notAllowed = () => new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;

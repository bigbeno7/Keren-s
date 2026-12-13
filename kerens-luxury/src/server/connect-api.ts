import "server-only";
/**
 * Media Connect operations, shared by the REST API (/api/connect/v1) and the MCP server (/api/connect/mcp).
 * One list of tools: same names, same inputs, same answers. None of them can publish, delete, change prices
 * or see customers.
 */
import { getItem } from "./repo";
import { brand } from "@/config/brand";
import {
  ConnectError, LIMITS, getJob, importMedia, itemDetail, jobView, listItemSummaries, listJobs,
  parseItemId, logConnect, rateLimit, type Actor,
} from "./connect";
import { connectGetModel, connectListModels } from "./house-models";

type Schema = Record<string, unknown>;
export interface Tool { name: string; title: string; description: string; input: Schema; readOnly: boolean; run: (args: Record<string, unknown>, actor: Actor) => Promise<unknown> }

const itemIdProp = { type: "string", description: "The item number from the site, e.g. KR-CPYXZ22B." };

export const TOOLS: Tool[] = [
  {
    name: "whoami",
    title: "Check the connection",
    description: "Checks the key and returns who is connected, what this connection may do and the limits.",
    input: { type: "object", properties: {}, additionalProperties: false },
    readOnly: true,
    run: async (_a, actor) => ({
      connected_as: actor, service: "KEREN'S Media Connect", version: "1.0", site: brand.siteUrl,
      can: ["read the collection, item details and source photos", "read the house models", "import images and videos by item number (saved as preview only)", "check import status and get a preview link"],
      cannot: ["publish or hide media", "delete anything", "change prices or item details", "see customers, rentals or inquiries"],
      limits: { video_max_mb: LIMITS.videoBytes / 1048576, image_max_mb: LIMITS.imageBytes / 1048576, video_types: ["mp4", "mov", "webm"], image_types: ["jpeg", "png", "webp"], requests_per_minute: LIMITS.requestsPerMinute, imports_per_hour: LIMITS.importsPerHour },
    }),
  },
  {
    name: "list_items",
    title: "List the collection",
    description: "Lists the items of the KEREN'S collection: number (KR-…), title, designer, category, size, colour, status, chosen house model, photo count, whether a video is live, and how many imported media wait for approval.",
    input: { type: "object", properties: { status: { type: "string", enum: ["published", "draft", "all"], description: "published (default) = on the site; draft = not yet on the site; all = both." } }, additionalProperties: false },
    readOnly: true,
    run: async (a) => ({ items: await listItemSummaries(typeof a.status === "string" ? a.status : "published") }),
  },
  {
    name: "get_item",
    title: "Item details and source photos",
    description: "One item: description, condition, the gallery photos in order (full-size URLs, with the house model if tagged), the reference photos (labels, details — for fidelity checks, never shown on the site), the live video, and every imported media with its status and preview link.",
    input: { type: "object", properties: { item_id: itemIdProp }, required: ["item_id"], additionalProperties: false },
    readOnly: true,
    run: async (a) => {
      const it = await getItem(parseItemId(a.item_id));
      if (!it || it.status === "archived") throw new ConnectError("item_not_found", `No item ${String(a.item_id)}.`, 404);
      return itemDetail(it);
    },
  },
  {
    name: "list_house_models",
    title: "House models",
    description:
      "The KEREN'S house models: the fixed cast of fictional AI models (permanent ids KR-HM-…, e.g. KR-HM-ELLA). Each has her Hebrew and English name, " +
      "identity description, identity_references (the fixed face / full-body anchors: always use ALL of them) and candidate_references (not approved: never an identity master). " +
      "Also returns the production rules. When asked to show an item on a model by name, use get_house_model with that name.",
    input: { type: "object", properties: { include_inactive: { type: "boolean" } }, additionalProperties: false },
    readOnly: true,
    run: async (a) => connectListModels(a.include_inactive === true),
  },
  {
    name: "get_house_model",
    title: "One house model",
    description:
      "One house model by permanent id (KR-HM-… / HM-…) or by her exact Hebrew or English name (e.g. \"אלה\" or \"Ella\"). " +
      "Returns her identity_references (fixed anchors to pass to every generation of her), candidate_references (not approved), her description and the production rules. " +
      "If she is not found or a reference cannot be opened, stop: never substitute another model or a lookalike.",
    input: {
      type: "object",
      properties: { model_id: { type: "string", description: "e.g. KR-HM-ELLA" }, name: { type: "string", description: "Exact Hebrew or English name, e.g. אלה / Ella" } },
      additionalProperties: false,
    },
    readOnly: true,
    run: async (a) => connectGetModel(String(a.model_id ?? a.name ?? "")),
  },
  {
    name: "import_media",
    title: "Import an image or video for an item",
    description:
      "Downloads a finished image or video from a direct https link (e.g. a fal.media result) to the KEREN'S server and attaches it to the item as a PREVIEW. It is not published: Ben or Keren approve it in the admin. Returns the job with a preview_url to send them. The same link, idempotency_key or identical file returns the existing media instead of a copy.",
    input: {
      type: "object",
      properties: {
        item_id: itemIdProp,
        kind: { type: "string", enum: ["video", "image"] },
        url: { type: "string", description: "Direct https link to the file itself (not a web page)." },
        model_id: { type: "string", description: "House model in the media (HM-…). Defaults to the model chosen for the item." },
        note: { type: "string", description: "Quality-check notes: fidelity to the garment, what was checked, the prompt." },
        generator: { type: "string", description: "Tool that made it, e.g. fal-kling-2.1, sora, gpt-image." },
        ai_generated: { type: "boolean", description: "true (default) for AI-made media." },
        idempotency_key: { type: "string", description: "Your own id for this import; sending it again returns the first result." },
      },
      required: ["item_id", "kind", "url"],
      additionalProperties: false,
    },
    readOnly: false,
    run: async (a, actor) => {
      await rateLimit(actor, true);
      // Jobs Claude carries over from the Google Drive inbox are marked as such.
      const { via, ...rest } = a;
      return jobView(await importMedia(actor === "claude" && via === "drive" ? "drive" : actor, rest));
    },
  },
  {
    name: "get_import",
    title: "Import status",
    description: "Status of an import job (running, done, duplicate, failed) with the media and its preview link.",
    input: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"], additionalProperties: false },
    readOnly: true,
    run: async (a) => {
      const j = await getJob(String(a.job_id ?? ""));
      if (!j) throw new ConnectError("job_not_found", "No such job.", 404);
      return jobView(j);
    },
  },
  {
    name: "list_imports",
    title: "Recent imports",
    description: "The latest import jobs, for one item or for all.",
    input: { type: "object", properties: { item_id: itemIdProp }, additionalProperties: false },
    readOnly: true,
    run: async (a) => ({ jobs: await Promise.all((await listJobs(a.item_id ? parseItemId(a.item_id) : undefined, 30)).map(jobView)) }),
  },
];

/** Runs a tool for a signed-in client and writes the log line. */
export async function runTool(name: string, args: Record<string, unknown>, actor: Actor, ip: string) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new ConnectError("unknown_tool", `Unknown tool ${name}.`, 404);
  const itemId = (() => { try { return args.item_id ? parseItemId(args.item_id) : ""; } catch { return ""; } })();
  try {
    if (tool.readOnly) await rateLimit(actor);
    const out = await tool.run(args ?? {}, actor);
    const o = out as { status?: string; job_id?: string; asset?: { id?: string } | null };
    await logConnect(actor, name, itemId, true, name === "import_media" ? { job: o.job_id, status: o.status, asset: o.asset?.id, url: String(args.url ?? "").slice(0, 300) } : "", ip);
    return out;
  } catch (e) {
    const err = e instanceof ConnectError ? e : new ConnectError("server_error", e instanceof Error ? e.message : "Server error", 500);
    await logConnect(actor, name, itemId, false, { code: err.code, message: err.message, url: args.url ? String(args.url).slice(0, 300) : undefined }, ip).catch(() => {});
    throw err;
  }
}


/** OpenAPI 3.1 description of the REST API (for GPT Actions or any HTTP client). */
export function openApi() {
  const op = (t: Tool, method: "get" | "post", params: string[] = []) => ({
    operationId: t.name,
    summary: t.title,
    description: t.description,
    ...(method === "get"
      ? { parameters: params.map((p) => ({ name: p, in: p === "item_id" && t.name === "get_item" ? "path" : p === "job_id" || p === "model_id" ? "path" : "query", required: ["get_item", "get_import", "get_house_model"].includes(t.name), schema: (t.input.properties as Record<string, Schema>)[p] })) }
      : { requestBody: { required: true, content: { "application/json": { schema: t.input } } } }),
    responses: { "200": { description: "OK" }, "201": { description: "Imported (preview)" }, "401": { description: "Missing or wrong key" }, "4XX": { description: "Error: { error: { code, message } }" } },
  });
  const t = (n: string) => TOOLS.find((x) => x.name === n)!;
  return {
    openapi: "3.1.0",
    info: { title: "KEREN'S Media Connect", version: "1.0.0", description: "Read the KEREN'S collection and house models; import item images and videos as previews. Nothing is published through this API." },
    servers: [{ url: `${brand.siteUrl}/api/connect/v1` }],
    components: { securitySchemes: { key: { type: "http", scheme: "bearer" } } },
    security: [{ key: [] }],
    paths: {
      "/whoami": { get: op(t("whoami"), "get") },
      "/items": { get: op(t("list_items"), "get", ["status"]) },
      "/items/{item_id}": { get: op(t("get_item"), "get", ["item_id"]) },
      "/models": { get: op(t("list_house_models"), "get", ["include_inactive"]) },
      "/models/{model_id}": { get: op(t("get_house_model"), "get", ["model_id"]) },
      "/imports": { post: op(t("import_media"), "post"), get: op(t("list_imports"), "get", ["item_id"]) },
      "/imports/{job_id}": { get: op(t("get_import"), "get", ["job_id"]) },
    },
  };
}

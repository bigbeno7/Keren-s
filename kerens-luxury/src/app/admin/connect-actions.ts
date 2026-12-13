"use server";
/** Admin side of Media Connect: house models, and Ben / Keren's decisions on imported media. */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { approveAsset, rejectAsset, saveModel, setAssetPoster, setMediaModel, setItemHouseModel, ConnectError } from "@/server/connect";
import { advanceVideo, startVideo } from "@/server/genvideo";
import { addModelRefFromUrl, decideRef, healthCheck, importRegistry, modelChoices, type PlanItem } from "@/server/house-models";

type Result = { ok: true; data?: unknown } | { ok: false; error: string };
const wrap = async (fn: () => Promise<unknown>): Promise<Result> => {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof ConnectError ? e.message : e instanceof Error ? e.message : "שגיאה" };
  }
};

export async function saveModelAction(id: string | null, input: { name: string; face: string; body: string; refs: string[]; notes: string; active: boolean }): Promise<Result> {
  await requireAdmin();
  return wrap(async () => {
    const out = await saveModel(id, input);
    revalidatePath("/admin/models");
    return out;
  });
}

/** Publish: the media goes into the item's gallery (image) or becomes its live video. */
export async function approveAssetAction(id: string): Promise<Result> {
  await requireAdmin();
  return wrap(async () => {
    const a = await approveAsset(id);
    revalidatePath("/", "layout");
    return a.item_id;
  });
}

export async function rejectAssetAction(id: string): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { await rejectAsset(id); revalidatePath("/admin", "layout"); });
}

export async function setAssetPosterAction(id: string, poster: string, w: number, h: number): Promise<Result> {
  await requireAdmin();
  return wrap(() => setAssetPoster(id, poster, w, h));
}

export async function setMediaModelAction(itemId: string, kind: "image" | "video", src: string, modelId: string): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { await setMediaModel(itemId, kind, src, modelId); revalidatePath("/admin", "layout"); });
}

export async function setItemHouseModelAction(itemId: string, modelId: string): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { await setItemHouseModel(itemId, modelId); revalidatePath("/admin", "layout"); });
}

/* ── House Models library (official registry, KR-HM-…) ── */
export async function importRegistryAction(registryJson: string): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { const out = await importRegistry(registryJson); revalidatePath("/admin/models", "layout"); return out; });
}

/** A remote reference (e.g. Naomi's fal files): downloaded by the server; on failure nothing is stored or substituted. */
export async function addModelRefUrlAction(modelId: string, item: PlanItem): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { const out = await addModelRefFromUrl(modelId, item); return { result: out.result, sha256: out.ref.sha256, bytes: out.ref.bytes }; });
}

export async function decideRefAction(refId: string, decision: "approved" | "rejected" | "candidate"): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { const id = await decideRef(refId, decision); revalidatePath(`/admin/models/${id}`); revalidatePath("/admin/models"); });
}

export async function healthCheckAction(): Promise<Result> {
  await requireAdmin();
  return wrap(() => healthCheck());
}

export async function modelChoicesAction(): Promise<Result> {
  await requireAdmin();
  return wrap(() => modelChoices());
}

/** "סרטון על דוגמנית": submits the video (the still was made in the studio). */
export async function startVideoAction(input: { itemId: string; imageSrc: string; modelId: string; notes?: string; seconds?: number; still?: boolean }): Promise<Result> {
  await requireAdmin();
  return wrap(async () => { const j = await startVideo(input); revalidatePath(`/admin/items/${input.itemId}/media`); return j; });
}

export async function checkVideoAction(id: string): Promise<Result> {
  await requireAdmin();
  return wrap(() => advanceVideo(id));
}

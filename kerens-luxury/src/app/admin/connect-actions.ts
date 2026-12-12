"use server";
/** Admin side of Media Connect: house models, and Ben / Keren's decisions on imported media. */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { approveAsset, rejectAsset, saveModel, setAssetPoster, setMediaModel, setItemHouseModel, ConnectError } from "@/server/connect";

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

import type { Metadata } from "next";
import { getCatalog } from "@/server/catalog";
import { getDesigner } from "@/data/catalog";
import { remainingFor, sessionImages, tryonSettings, KEEP_DAYS, MAX_PIECES } from "@/server/tryon";
import { currentTryon, deviceId, tryonOpen } from "@/server/tryon-cookies";
import { FittingRoom, type RoomItem } from "@/components/FittingRoom";

export const metadata: Metadata = {
  title: "תא המדידה",
  description: "מעלות תמונה, בוחרות שמלה, ורואות איך היא נראית עלייך — הדמיית AI של הפריטים של KEREN'S.",
  alternates: { canonical: "/fitting-room" },
};
export const dynamic = "force-dynamic";

export default async function FittingRoomPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { item } = await searchParams;
  const [open, cfg, me, catalog] = await Promise.all([tryonOpen(), tryonSettings(), currentTryon(), getCatalog()]);
  const items: RoomItem[] = catalog.filter((p) => p.live && p.images[0]?.startsWith("/media/")).map((p) => ({
    id: p.id.replace(/^KR-/, "").toLowerCase(),
    code: p.id,
    name: `${getDesigner(p.designer).name} · ${p.nameHe}`,
    image: p.images[0],
    size: p.size ?? "",
    slug: p.slug,
  }));
  const device = await deviceId();
  const [images, remaining] = me ? await Promise.all([sessionImages(me.id), remainingFor(me, device)]) : [[], 0];
  return (
    <FittingRoom
      open={open}
      perUser={cfg.perUser}
      keepDays={KEEP_DAYS}
      maxPieces={MAX_PIECES}
      items={items}
      preselect={item ? item.replace(/^KR-/i, "").toLowerCase() : undefined}
      me={me ? { first: me.name.split(" ")[0], height: me.height, size: me.usual_size, hasPhoto: !!me.photo } : null}
      remaining={remaining}
      results={images.map((i) => ({ id: i.id, items: JSON.parse(i.item_ids) as string[], at: i.created_at }))}
    />
  );
}

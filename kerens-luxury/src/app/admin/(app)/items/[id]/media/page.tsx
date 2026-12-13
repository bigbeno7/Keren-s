import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { getItem } from "@/server/repo";
import { listAssets, listModels, onSite } from "@/server/connect";
import { PageTitle } from "@/components/admin/ui";
import { MediaPanel } from "@/components/admin/MediaPanel";
import { falReady, listGenJobs } from "@/server/genvideo";

export const metadata = { title: "מדיה ודוגמניות" };

export default async function ItemMediaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const item = await getItem(id);
  if (!item) notFound();
  const [assets, models, jobs, fal] = await Promise.all([listAssets(item.id), listModels(), listGenJobs(item.id), falReady()]);
  return (
    <>
      <PageTitle title="מדיה ודוגמניות" sub={`${item.title} · KR-${item.id.toUpperCase()}`} action={<Link href={`/admin/items/${item.id}`} className="text-[0.92rem] underline underline-offset-4">לפריט</Link>} />
      <MediaPanel
        itemId={item.id}
        houseModel={item.house_model ?? ""}
        images={item.images}
        video={item.video?.published ? item.video : null}
        assets={assets.map((a) => ({ ...a, on_site: onSite(a, item) }))}
        models={models.map((m) => ({ id: m.id, name: m.name, face: m.face || m.body, active: m.active }))}
        jobs={jobs}
        falReady={fal}
      />
    </>
  );
}

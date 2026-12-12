import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { getModel } from "@/server/connect";
import { PageTitle } from "@/components/admin/ui";
import { ModelForm } from "@/components/admin/ModelForm";

export const metadata = { title: "דוגמנית" };

export default async function ModelPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (id === "new") return (<><PageTitle title="דוגמנית חדשה" sub="House Models" /><ModelForm /></>);
  const m = await getModel(id);
  if (!m) notFound();
  return (<><PageTitle title={m.name} sub={`House Models · ${m.id}`} /><ModelForm model={m} /></>);
}

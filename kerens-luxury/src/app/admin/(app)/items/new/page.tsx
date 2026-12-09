import { requireAdmin } from "@/server/auth";
import { ItemForm } from "@/components/admin/ItemForm";
import { PageTitle } from "@/components/admin/ui";
import { listItems } from "@/server/repo";

export const metadata = { title: "פריט חדש" };

export default async function NewItemPage() {
  await requireAdmin();
  const all = await listItems();
  return (
    <>
      <PageTitle title="פריט חדש" sub="מצלמים, ממלאים פרטים ושומרים" />
      <ItemForm others={all.map((x) => ({ id: x.id, title: x.title, image: x.images[0] ?? "", set_id: x.set_id, price: x.rental_price }))} />
    </>
  );
}

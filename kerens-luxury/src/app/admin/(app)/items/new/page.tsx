import { requireAdmin } from "@/server/auth";
import { ItemForm } from "@/components/admin/ItemForm";
import { PageTitle } from "@/components/admin/ui";

export const metadata = { title: "פריט חדש" };

export default async function NewItemPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="פריט חדש" sub="מצלמים, ממלאים פרטים ושומרים" />
      <ItemForm />
    </>
  );
}

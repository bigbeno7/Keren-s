import { requireAdmin } from "@/server/auth";
import { listCustomers, listItems } from "@/server/repo";
import { PasteInquiry } from "@/components/admin/PasteInquiry";
import { QuickLead } from "@/components/admin/QuickLead";
import { PageTitle } from "@/components/admin/ui";

export const metadata = { title: "פנייה חדשה" };

export default async function NewLeadPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  await requireAdmin();
  const { customer } = await searchParams;
  const [customers, items] = await Promise.all([listCustomers(), listItems()]);
  return (
    <>
      <PageTitle title="פנייה חדשה" sub="לקוחה פנתה ועוד לא בחרה פריט" />
      {!customer && <QuickLead />}
      <PasteInquiry customers={customers} items={items} preselectCustomer={customer} />
    </>
  );
}

import { requireAdmin } from "@/server/auth";
import { listCustomers, listItems, setPrices } from "@/server/repo";
import { RentalForm } from "@/components/admin/RentalForm";
import { PageTitle } from "@/components/admin/ui";

export const metadata = { title: "השכרה חדשה" };

export default async function NewRentalPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  await requireAdmin();
  const { customer } = await searchParams;
  const [customers, items, prices] = await Promise.all([listCustomers(), listItems(), setPrices()]);
  return (
    <>
      <PageTitle title="השכרה חדשה" />
      <RentalForm customers={customers} items={items} preselectCustomer={customer} setPrices={prices} />
    </>
  );
}

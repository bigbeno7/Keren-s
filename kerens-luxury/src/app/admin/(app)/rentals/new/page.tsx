import { requireAdmin } from "@/server/auth";
import { listCustomers, listItems, setPrices, getLead } from "@/server/repo";
import { RentalForm } from "@/components/admin/RentalForm";
import { PageTitle } from "@/components/admin/ui";

export const metadata = { title: "השכרה חדשה" };

export default async function NewRentalPage({ searchParams }: { searchParams: Promise<{ customer?: string; lead?: string }> }) {
  await requireAdmin();
  const { customer, lead: leadId } = await searchParams;
  const [customers, items, prices, lead] = await Promise.all([listCustomers(), listItems(), setPrices(), leadId ? getLead(leadId) : null]);
  const fromLead = lead && (lead.status === "new" || lead.status === "fitting") ? lead : null;
  return (
    <>
      <PageTitle title="השכרה חדשה" sub={fromLead ? `מתוך הפנייה של ${fromLead.customer?.name ?? ""}` : undefined} />
      <RentalForm
        customers={customers}
        items={items}
        preselectCustomer={fromLead?.customer_id ?? customer}
        preselectEvent={fromLead?.event_date}
        preselectItems={fromLead?.items}
        leadId={fromLead?.id}
        setPrices={prices}
      />
    </>
  );
}

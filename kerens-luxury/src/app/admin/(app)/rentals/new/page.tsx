import { requireAdmin } from "@/server/auth";
import { listCustomers, listItems, setPrices, getLead, openLeadForCustomer } from "@/server/repo";
import { PaperContractStart } from "@/components/admin/PaperContractStart";
import { PageTitle } from "@/components/admin/ui";

export const metadata = { title: "השכרה חדשה" };

export default async function NewRentalPage({ searchParams }: { searchParams: Promise<{ customer?: string; lead?: string }> }) {
  await requireAdmin();
  const { customer, lead: leadId } = await searchParams;
  // Opened from the customer card while she has an open inquiry → that inquiry closes with this rental.
  const [customers, items, prices, lead] = await Promise.all([listCustomers(), listItems(), setPrices(), leadId ? getLead(leadId) : customer ? openLeadForCustomer(customer) : null]);
  const fromLead = lead && (lead.status === "new" || lead.status === "fitting") ? lead : null;
  return (
    <>
      <PageTitle title="השכרה חדשה" sub={fromLead ? `מתוך הפנייה של ${fromLead.customer?.name ?? ""}` : undefined} />
      <PaperContractStart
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

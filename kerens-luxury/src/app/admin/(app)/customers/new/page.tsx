import { requireAdmin } from "@/server/auth";
import { CustomerForm } from "@/components/admin/CustomerForm";
import { PageTitle } from "@/components/admin/ui";

export const metadata = { title: "לקוחה חדשה" };

export default async function NewCustomerPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="לקוחה חדשה" />
      <CustomerForm />
    </>
  );
}

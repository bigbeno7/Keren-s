import { requireAdmin } from "@/server/auth";
import { getSettings, secretHint } from "@/server/repo";
import { OpenAIKeyForm } from "@/components/admin/OpenAIKeyForm";
import { PageTitle } from "@/components/admin/ui";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { PasswordForm } from "@/components/admin/PasswordForm";
import { logoutAction } from "../../actions";

export const metadata = { title: "הגדרות" };

export default async function SettingsPage() {
  await requireAdmin();
  const [s, keyHint] = await Promise.all([getSettings(), secretHint("openai_key")]);
  return (
    <>
      <PageTitle title="הגדרות" />
      <SettingsForm settings={s} />
      <OpenAIKeyForm hint={keyHint} />
      <PasswordForm />
      <form action={logoutAction} className="mt-10">
        <button type="submit" className="text-[0.9rem] text-taupe underline underline-offset-4">יציאה מהחשבון</button>
      </form>
    </>
  );
}

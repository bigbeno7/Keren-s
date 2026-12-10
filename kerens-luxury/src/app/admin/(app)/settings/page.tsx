import { requireAdmin } from "@/server/auth";
import { getSettings, secretHint, getInternal } from "@/server/repo";
import { MetaForm } from "@/components/admin/MetaForm";
import { OpenAIKeyForm } from "@/components/admin/OpenAIKeyForm";
import { PageTitle } from "@/components/admin/ui";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { HeroImageForm } from "@/components/admin/HeroImageForm";
import { PasswordForm } from "@/components/admin/PasswordForm";
import { logoutAction } from "../../actions";

export const metadata = { title: "הגדרות" };

export default async function SettingsPage() {
  await requireAdmin();
  const [s, keyHint, metaToken, pageId, igId] = await Promise.all([getSettings(), secretHint("openai_key"), getInternal("meta_token"), getInternal("meta_page_id"), getInternal("meta_ig_id")]);
  return (
    <>
      <PageTitle title="הגדרות" />
      <HeroImageForm image={s.hero_image} mobile={s.hero_image_mobile} />
      <SettingsForm settings={s} />
      <OpenAIKeyForm hint={keyHint} />
      <MetaForm pageId={pageId} hasToken={!!metaToken} igLinked={!!igId} />
      <PasswordForm />
      <form action={logoutAction} className="mt-10">
        <button type="submit" className="text-[0.9rem] text-taupe underline underline-offset-4">יציאה מהחשבון</button>
      </form>
    </>
  );
}

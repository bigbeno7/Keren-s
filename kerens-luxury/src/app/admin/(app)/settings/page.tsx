import { requireAdmin } from "@/server/auth";
import { getSettings, secretHint, getInternal, listFittingBlocks } from "@/server/repo";
import { FittingBlocks } from "@/components/admin/FittingBlocks";
import { todayIL } from "@/lib/rental";
import { MetaForm } from "@/components/admin/MetaForm";
import { OpenAIKeyForm } from "@/components/admin/OpenAIKeyForm";
import { PageTitle } from "@/components/admin/ui";
import Link from "next/link";
import { helpGuides } from "@/lib/help";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { AlertsForm } from "@/components/admin/AlertsForm";
import { HeroImageForm } from "@/components/admin/HeroImageForm";
import { PasswordForm } from "@/components/admin/PasswordForm";
import { logoutAction, fittingsOnBlockAction } from "../../actions";

export const metadata = { title: "הגדרות" };

export default async function SettingsPage() {
  await requireAdmin();
  const [s, keyHint, metaToken, pageId, igId, alertEmail] = await Promise.all([getSettings(), secretHint("openai_key"), getInternal("meta_token"), getInternal("meta_page_id"), getInternal("meta_ig_id"), getInternal("alert_email")]);
  const blocks = await listFittingBlocks(todayIL());
  const affected = Object.fromEntries(await Promise.all(blocks.map(async (b) => [b.id, await fittingsOnBlockAction(b.date, b.start, b.end)] as const)));
  return (
    <>
      <PageTitle title="הגדרות" />
      <Link href="/admin/help" className="mb-4 flex min-h-12 items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]">
        <span>עזרה ומדריכים</span><span className="text-taupe">{helpGuides.length} מדריכים ←</span>
      </Link>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Link href="/admin/connect" className="flex min-h-12 items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]"><span>Media Connect</span><span className="text-taupe">←</span></Link>
        <Link href="/admin/models" className="flex min-h-12 items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]"><span>House Models</span><span className="text-taupe">←</span></Link>
      </div>
      <Link href="/admin/stats" className="mb-4 flex min-h-12 items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]"><span>כניסות לאתר</span><span className="text-taupe">מאיפה הגיעו ועל מה הסתכלו ←</span></Link>
      <AlertsForm email={alertEmail} />
      <HeroImageForm image={s.hero_image} mobile={s.hero_image_mobile} />
      <SettingsForm settings={s} />
      <div className="mt-4"><FittingBlocks blocks={blocks} affected={affected} /></div>
      <OpenAIKeyForm hint={keyHint} />
      <MetaForm pageId={pageId} hasToken={!!metaToken} igLinked={!!igId} />
      <PasswordForm />
      <form action={logoutAction} className="mt-10">
        <button type="submit" className="inline-flex min-h-11 items-center px-2 text-[0.9rem] text-taupe underline underline-offset-4">יציאה מהחשבון</button>
      </form>
    </>
  );
}

import { redirect } from "next/navigation";
import { isAdmin, adminPassword } from "@/server/auth";
import { Wordmark } from "@/components/Wordmark";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "כניסה" };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  const configured = !!(await adminPassword());
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-6 pb-16">
      <Wordmark size="lg" />
      <p className="mt-3 text-[0.9rem] text-taupe">ניהול הבוטיק</p>
      <div className="mt-10 w-full max-w-sm">
        {configured ? (
          <LoginForm />
        ) : (
          <div className="rounded-2xl bg-cream p-5 text-[0.9rem] leading-relaxed text-mocha">
            <p className="font-medium text-espresso">עוד לא הוגדרה סיסמה לניהול.</p>
            <p className="mt-2">ב-Cloudflare: Workers &amp; Pages ← keren-s ← Settings ← Variables and Secrets ← Add ← Type: Secret, Name: <bdi dir="ltr" className="font-mono">ADMIN_PASSWORD</bdi>, ובשדה Value הסיסמה שתבחרו.</p>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { signContractAction } from "@/app/(site)/actions";

/** Name + "I agree" + sign. The server checks the name, the version and that nothing changed. */
export function ContractSign({ token }: { token: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-10 space-y-5 border-t border-espresso/15 pt-8"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await signContractAction(token, name, agree);
          if (!r.ok) { setError(r.error); return; }
          router.refresh();
        });
      }}
    >
      <h2 className="display text-[1.5rem]">אישור וחתימה</h2>
      <label className="block">
        <span className="mb-1.5 block text-[0.9rem] text-mocha">שם מלא</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required
          className="h-12 w-full border border-espresso/20 bg-white px-4 text-[1rem] focus:border-espresso focus:outline-none" />
      </label>
      <label className="flex items-start gap-3 text-[0.95rem]">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#2a1d15]" />
        קראתי את החוזה ואת תנאי ההשכרה, ואני מסכימה להם.
      </label>
      {error && <p role="alert" className="bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
      <button type="submit" disabled={pending || !name.trim() || !agree} className="btn-primary w-full disabled:opacity-40">
        {pending ? "שומרת…" : "אישור וחתימה"}
      </button>
      <p className="text-[0.8rem] text-taupe">בלחיצה נשמרים השם, המועד והמכשיר שממנו נחתם החוזה.</p>
    </form>
  );
}

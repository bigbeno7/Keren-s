"use client";

import { useActionState } from "react";
import { loginAction } from "../actions";
import { inputCls, btnPrimary } from "@/components/admin/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-[0.92rem] text-mocha">סיסמה</span>
        <input name="password" type="password" autoComplete="current-password" required autoFocus className={inputCls} dir="ltr" />
      </label>
      {state && !state.ok && <p role="alert" className="text-[0.95rem] text-[#9a4a33]">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>{pending ? "נכנסת…" : "כניסה"}</button>
    </form>
  );
}

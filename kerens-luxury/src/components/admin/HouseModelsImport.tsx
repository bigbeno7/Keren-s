"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { unzip } from "fflate";
import { CheckCircle2, FileArchive, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { runAction } from "./useAct";
import { Card, btnGhost, btnPrimary, okCls, alertCls } from "./ui";
import { addModelRefUrlAction, healthCheckAction, importRegistryAction } from "@/app/admin/connect-actions";
import type { ImportResult, ModelHealth, PlanItem } from "@/server/house-models";
import { cn } from "@/lib/format";

type Line = { model: string; text: string; ok: boolean | null };
type Health = { ok: boolean; version: string; expected: number; models: ModelHealth[] };

const unzipAsync = (data: Uint8Array) =>
  new Promise<Record<string, Uint8Array>>((res, rej) => unzip(data, (err, out) => (err ? rej(err) : res(out))));
const STATUS_HE: Record<string, string> = { anchor: "עוגן", candidate: "מועמד – לא מאושר" };

/**
 * Imports the official house-models package (ZIP with house_models_registry.json): the profiles under
 * their permanent ids, the original photos byte for byte, the candidates marked as not approved, and
 * remote references (Naomi) downloaded by the server. Ends with the health check.
 */
export function HouseModelsImport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const log = (l: Line) => setLines((x) => [...x, l]);

  async function check() {
    setBusy("בודק את הפרופילים…");
    const r = await runAction(() => healthCheckAction());
    setBusy(null);
    if (!r.ok) { setError(r.error); return; }
    setHealth(r.data as Health);
  }

  async function importZip(file: File) {
    setError(null); setLines([]); setHealth(null);
    try {
      setBusy("פותח את הקובץ…");
      const files = await unzipAsync(new Uint8Array(await file.arrayBuffer()));
      const regKey = Object.keys(files).filter((k) => /(^|\/)house_models_registry\.json$/.test(k)).sort((a, b) => a.length - b.length)[0];
      if (!regKey) throw new Error("בקובץ אין house_models_registry.json.");
      const root = regKey.slice(0, regKey.length - "house_models_registry.json".length);
      setBusy("רושם את הפרופילים…");
      const r = await runAction(() => importRegistryAction(new TextDecoder().decode(files[regKey])));
      if (!r.ok) throw new Error(r.error);
      const { models } = r.data as { version: string; models: ImportResult[] };
      for (const m of models) log({ model: m.id, text: `${m.name}: ${m.message}`, ok: m.result === "conflict" ? false : true });

      for (const m of models) {
        for (const p of m.plan) {
          setBusy(`${m.name}: ${p.label}`);
          const tag = `${p.label} · ${STATUS_HE[p.status]}`;
          if (p.url) {
            const u = await runAction(() => addModelRefUrlAction(m.id, p));
            log(u.ok
              ? { model: m.id, text: `${tag}: ${(u.data as { result: string }).result === "exists" ? "כבר שמור" : "הורד ונשמר"}`, ok: true }
              : { model: m.id, text: `${tag}: ההורדה נכשלה — ${u.error}. לא נוצרה דוגמנית או תמונה חלופית.`, ok: false });
            continue;
          }
          const bytes = files[root + p.path];
          if (!bytes) { log({ model: m.id, text: `${tag}: הקובץ ${p.path} חסר בחבילה`, ok: false }); continue; }
          const q = new URLSearchParams({ model: m.id, kind: p.kind, status: p.status, label: p.label, source: p.path!, ...(p.sha256 ? { sha256: p.sha256 } : {}) });
          const type = /\.png$/i.test(p.path!) ? "image/png" : "image/jpeg";
          let res: Response | null = null;
          try { res = await fetch(`/admin/api/house-model-ref?${q}`, { method: "POST", headers: { "Content-Type": type }, body: new Blob([bytes as BlobPart], { type }) }); } catch { /* below */ }
          const out = res ? ((await res.json().catch(() => ({}))) as { result?: string; error?: string }) : { error: "אין חיבור לשרת" };
          log(res?.ok
            ? { model: m.id, text: `${tag}: ${out.result === "exists" ? "כבר שמור" : "נשמר (מקורי, ללא שינוי)"}`, ok: true }
            : { model: m.id, text: `${tag}: ${out.error ?? "שגיאה"}`, ok: false });
        }
      }
      setBusy(null);
      router.refresh();
      await check();
    } catch (e) {
      setBusy(null);
      setError(e instanceof Error ? e.message : "הייבוא נכשל");
    }
  }

  const failed = lines.filter((l) => l.ok === false).length;
  return (
    <Card className="mb-4 space-y-3">
      <div>
        <p className="text-[1rem]">ספריית דוגמניות הבית</p>
        <p className="text-[0.85rem] leading-relaxed text-taupe">
          ייבוא החבילה הרשמית (ZIP עם house_models_registry.json): הפרופילים נוצרים במזהה הקבוע שלהם (KR-HM-…), תמונות העוגן נשמרות כמו שהן, ותמונות מועמדות מסומנות כלא מאושרות. שום דבר לא מתפרסם.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={!!busy} className={cn(btnPrimary, "w-full")}>
          <FileArchive strokeWidth={1.4} className="h-5 w-5" /> ייבוא ZIP
        </button>
        <button type="button" onClick={check} disabled={!!busy} className={cn(btnGhost, "w-full")}>
          <ShieldCheck strokeWidth={1.4} className="h-5 w-5" /> בדיקת תקינות
        </button>
      </div>
      <input ref={input} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importZip(f); e.target.value = ""; }} />
      {busy && <p className="flex items-center gap-2 text-[0.88rem] text-mocha"><Loader2 className="h-4 w-4 animate-spin" />{busy}</p>}
      {error && <p role="alert" className={alertCls}>{error}</p>}
      {lines.length > 0 && (
        <details open={failed > 0} className="rounded-xl bg-cream/60 p-3 text-[0.84rem]">
          <summary className="cursor-pointer">יומן הייבוא: {lines.length - failed} תקין, {failed} נכשל</summary>
          <ul className="mt-2 space-y-1">
            {lines.map((l, i) => (
              <li key={i} className="flex gap-1.5">
                {l.ok === false ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#a04a2c]" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3d5230]" />}
                <span><bdi dir="ltr" className="text-taupe">{l.model}</bdi> {l.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {health && (
        <div className="space-y-2" data-testid="health">
          <p className={health.ok ? okCls : alertCls}>
            {health.expected === 0 ? "עוד לא יובאה ספרייה." : health.ok ? `כל ${health.expected} הפרופילים תקינים (גרסת רישום ${health.version}).` : `נמצאו בעיות ב-${health.models.filter((m) => !m.ok).length} מתוך ${health.expected} פרופילים.`}
          </p>
          <ul className="space-y-1.5 text-[0.84rem]">
            {health.models.map((m) => (
              <li key={m.id} className="rounded-lg border border-espresso/8 p-2">
                <p className="flex items-center gap-1.5">
                  {m.ok ? <CheckCircle2 className="h-4 w-4 text-[#3d5230]" /> : <XCircle className="h-4 w-4 text-[#a04a2c]" />}
                  {m.name || "—"} <bdi dir="ltr" className="text-taupe">{m.id}</bdi>
                </p>
                <p className="text-taupe">{m.anchors} עוגנים · {m.approved} מאושרות · {m.candidates} מועמדות · {m.checked_files} קבצים נבדקו באחסון</p>
                {m.errors.map((x, i) => <p key={`e${i}`} className="text-[#a04a2c]">✗ {x}</p>)}
                {m.warnings.map((x, i) => <p key={`w${i}`} className="text-[#6b4a12]">! {x}</p>)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import { transcribeAudio } from "./upload";
import { inputCls } from "./ui";
import { cn } from "@/lib/format";

const MAX_SEC = 120;

/** Styling directions for the AI: record a voice note (transcribed to text) or type. */
export function VoiceNotes({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [sec, setSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("הטלפון לא מאפשר הקלטה כאן. אפשר להקליד, או ללחוץ על המיקרופון במקלדת.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        const blob = new Blob(chunks, { type: (r.mimeType || type || "audio/webm").split(";")[0] });
        setState("busy");
        try {
          const text = await transcribeAudio(blob);
          if (text) onChange(latest.current ? `${latest.current.trim()}\n${text}` : text);
          else setError("לא נשמע דיבור בהקלטה. נסי שוב.");
        } catch (e) {
          setError(e instanceof Error ? e.message : "התמלול לא הצליח");
        } finally {
          setState("idle");
        }
      };
      rec.current = r;
      r.start();
      setSec(0);
      setState("rec");
      timer.current = setInterval(() => setSec((s) => {
        if (s + 1 >= MAX_SEC) r.state === "recording" && r.stop();
        return s + 1;
      }), 1000);
    } catch {
      setError("אין הרשאה למיקרופון. אפשר לאשר בהגדרות של ספארי, או להקליד.");
    }
  }

  const stop = () => rec.current?.state === "recording" && rec.current.stop();

  return (
    <div className="rounded-2xl border border-espresso/10 bg-white p-4">
      <p className="text-[0.95rem] text-espresso">איך זה ייראה?</p>
      <p className="mt-0.5 text-[0.85rem] leading-relaxed text-taupe">
        הקליטי או כתבי: עם מה לשלב (נעליים, תיק, חגורה, מעיל), כיסוי ראש, תנוחה, אווירה, רקע. הבגד עצמו לא ישתנה.
      </p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || state !== "idle"}
        rows={3}
        placeholder="למשל: עם נעלי עקב סגורות בשחור, תיק קטן של שאנל, שיער אסוף, אווירה של ערב"
        className={cn(inputCls, "mt-3 h-auto py-3 text-[0.92rem] leading-relaxed")}
      />
      <div className="mt-2 flex items-center gap-3">
        {state === "rec" ? (
          <button type="button" onClick={stop} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#9a3b2a] px-4 text-[0.9rem] text-white">
            <Square className="h-4 w-4 fill-current" /> עצירה · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
          </button>
        ) : (
          <button type="button" onClick={start} disabled={disabled || state === "busy"} className="inline-flex h-11 items-center gap-2 rounded-full border border-espresso/15 px-4 text-[0.9rem] text-espresso active:bg-cream disabled:opacity-50">
            {state === "busy" ? <><Loader2 className="h-4 w-4 animate-spin" /> מתמללת…</> : <><Mic strokeWidth={1.5} className="h-4 w-4" /> הקלטת הנחיות</>}
          </button>
        )}
        {state === "rec" && <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#9a3b2a]" aria-hidden />}
        {value && state === "idle" && <button type="button" onClick={() => onChange("")} className="text-[0.88rem] text-taupe underline underline-offset-4">ניקוי</button>}
      </div>
      {error && <p role="alert" className="mt-2 text-[0.9rem] text-[#7a3a24]">{error}</p>}
    </div>
  );
}

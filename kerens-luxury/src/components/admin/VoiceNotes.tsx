"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import { transcribeAudio } from "./upload";
import { inputCls } from "./ui";
import { cn } from "@/lib/format";

const MAX_SEC = 120;

/** Record from the mic (max 2 min) → Hebrew text via /admin/api/transcribe. */
function useRecorder(onText: (text: string) => void) {
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [sec, setSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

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
          if (text) cb.current(text);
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
  return { state, sec, error, start, stop };
}

/** Round mic button: tap to record, tap again to stop. */
export function RecordButton({ onText, label, busyLabel = "מתמללת…", disabled, className }: { onText: (text: string) => void; label: string; busyLabel?: string; disabled?: boolean; className?: string }) {
  const { state, sec, error, start, stop } = useRecorder(onText);
  return (
    <>
      {state === "rec" ? (
        <button type="button" onClick={stop} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#9a3b2a] px-4 text-[0.9rem] text-white", className)}>
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" aria-hidden />
          <Square className="h-4 w-4 fill-current" /> סיום הקלטה · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
        </button>
      ) : (
        <button type="button" onClick={start} disabled={disabled || state === "busy"} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-full border border-espresso/15 bg-white px-4 text-[0.9rem] text-espresso active:bg-cream disabled:opacity-50", className)}>
          {state === "busy" ? <><Loader2 className="h-4 w-4 animate-spin" /> {busyLabel}</> : <><Mic strokeWidth={1.5} className="h-4 w-4" /> {label}</>}
        </button>
      )}
      {error && <p role="alert" className="mt-2 w-full text-[0.9rem] text-[#7a3a24]">{error}</p>}
    </>
  );
}

/** Styling directions for the AI: record a voice note (transcribed to text) or type. */
export function VoiceNotes({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const latest = useRef(value);
  latest.current = value;
  return (
    <div className="rounded-2xl border border-espresso/10 bg-white p-4">
      <p className="text-[0.95rem] text-espresso">איך זה ייראה?</p>
      <p className="mt-0.5 text-[0.85rem] leading-relaxed text-taupe">
        הקליטי או כתבי: עם מה לשלב (נעליים, תיק, חגורה, מעיל), כיסוי ראש, תנוחה, אווירה, רקע. הבגד עצמו לא ישתנה.
      </p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={3}
        placeholder="למשל: עם נעלי עקב סגורות בשחור, תיק קטן של שאנל, שיער אסוף, אווירה של ערב"
        className={cn(inputCls, "mt-3 h-auto py-3 text-[0.92rem] leading-relaxed")}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <RecordButton label="הקלטת הנחיות" disabled={disabled} onText={(text) => onChange(latest.current ? `${latest.current.trim()}\n${text}` : text)} />
        {value && <button type="button" onClick={() => onChange("")} className="inline-flex min-h-11 items-center px-2 text-[0.88rem] text-taupe underline underline-offset-4">ניקוי</button>}
      </div>
    </div>
  );
}

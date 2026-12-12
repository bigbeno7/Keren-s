/**
 * Item videos from Keren's phone. Phone videos are big (4K, 100 MB+), so before upload the video is
 * re-recorded in the browser at up to 1080 px and ~3.5 Mbps (canvas + MediaRecorder, no sound: the site
 * plays it muted). It runs in real time, so a 30-second video takes about 30 seconds. Small videos, or
 * browsers that cannot record MP4, upload as they are. The upload goes in 16 MB parts.
 */
import { resizeImage } from "./resize";
import { uploadPhoto } from "./upload";

export const VIDEO_MAX_SECONDS = 60;
const PART = 16 * 1024 * 1024;
const KEEP_AS_IS = 20 * 1024 * 1024; // already small enough to upload as it is
const MAX_UPLOAD = 90 * 1024 * 1024;
const LONG_SIDE = 1080;

export interface ItemVideo { src: string; poster: string; w: number; h: number }
type Progress = (stage: "compress" | "upload", ratio: number) => void;

function loadVideo(file: Blob | string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = typeof file === "string" ? file : URL.createObjectURL(file);
    // Safari plays and draws only an element that is in the page.
    Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: "0", pointerEvents: "none" });
    document.body.appendChild(v);
    v.onloadeddata = () => resolve(v);
    v.onerror = () => { v.remove(); reject(new Error("הסרטון לא נפתח. נסי סרטון אחר (MP4 / MOV).")); };
    if (typeof file === "string") v.load();
  });
}

function seek(v: HTMLVideoElement, t: number) {
  return new Promise<void>((r) => { v.onseeked = () => r(); v.currentTime = t; });
}

function size(v: HTMLVideoElement) {
  const s = Math.min(1, LONG_SIDE / Math.max(v.videoWidth, v.videoHeight));
  return { w: Math.round((v.videoWidth * s) / 2) * 2, h: Math.round((v.videoHeight * s) / 2) * 2 };
}

/** A still frame (shown before the video plays and as its thumbnail). */
async function posterOf(v: HTMLVideoElement): Promise<Blob> {
  await seek(v, Math.min(0.4, (v.duration || 1) / 3));
  const c = document.createElement("canvas");
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext("2d")!.drawImage(v, 0, 0);
  return new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("poster"))), "image/jpeg", 0.9));
}

function mp4Type() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["video/mp4;codecs=avc1", "video/mp4"]) if (MediaRecorder.isTypeSupported(t)) return t;
  return "";
}

async function compress(v: HTMLVideoElement, type: string, onProgress: Progress): Promise<Blob> {
  const { w, h } = size(v);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 3_500_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });
  await seek(v, 0);
  let raf = 0;
  const draw = () => {
    ctx.drawImage(v, 0, 0, w, h);
    onProgress("compress", Math.min(1, v.currentTime / (v.duration || 1)));
    raf = requestAnimationFrame(draw);
  };
  draw();
  rec.start(1000);
  await v.play();
  await new Promise<void>((r) => { v.onended = () => r(); });
  cancelAnimationFrame(raf);
  rec.stop();
  await done;
  return new Blob(chunks, { type: type.split(";")[0] });
}

async function post(url: string, body?: Blob | string) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": typeof body === "string" ? "application/json" : "application/octet-stream" }, body });
  const j = (await r.json().catch(() => null)) as { id?: string; path?: string; error?: string } | null;
  if (!r.ok || !j) throw new Error(j?.error ?? `השרת לא הגיב כמו שצריך (קוד ${r.status}). נסי שוב.`);
  return j;
}

async function uploadParts(file: Blob, type: string, onProgress: Progress): Promise<string> {
  const parts = Math.ceil(file.size / PART);
  let id = "";
  for (let n = 0; n < parts; n++) {
    const j = await post(`/admin/api/video?part=${n}${id ? `&id=${id}` : ""}`, file.slice(n * PART, (n + 1) * PART));
    id = j.id ?? id;
    onProgress("upload", (n + 1) / parts);
  }
  const j = await post(`/admin/api/video?id=${id}&done=1&parts=${parts}&size=${file.size}&type=${encodeURIComponent(type)}`);
  return j.path!;
}

export async function uploadItemVideo(file: File, onProgress: Progress): Promise<ItemVideo> {
  const v = await loadVideo(file);
  try {
    if (v.duration > VIDEO_MAX_SECONDS + 1) throw new Error(`הסרטון ארוך מדי (${Math.round(v.duration)} שניות). עד ${VIDEO_MAX_SECONDS} שניות.`);
    const still = await posterOf(v);
    const stillFile = new File([still], "poster.jpg", { type: "image/jpeg" });
    const type = mp4Type();
    let out: Blob = file;
    if (file.size > KEEP_AS_IS || Math.max(v.videoWidth, v.videoHeight) > 1920) {
      if (!type) {
        if (file.size > MAX_UPLOAD) throw new Error("הסרטון גדול מדי לדפדפן הזה. נסי מהטלפון (ספארי), או סרטון קצר יותר.");
      } else {
        out = await compress(v, type, onProgress);
      }
    }
    if (out.size > MAX_UPLOAD) throw new Error("הסרטון גדול מדי גם אחרי כיווץ. נסי סרטון קצר יותר.");
    const videoType = out === file ? (file.type === "video/quicktime" ? "video/quicktime" : file.type || "video/mp4") : out.type || "video/mp4";
    const [src, poster] = await Promise.all([
      uploadParts(out, videoType === "video/webm" || videoType === "video/quicktime" ? videoType : "video/mp4", onProgress),
      uploadPoster(stillFile),
    ]);
    return { src, poster, w: v.videoWidth, h: v.videoHeight };
  } finally {
    URL.revokeObjectURL(v.src);
    v.remove();
  }
}

function uploadPoster(still: File) {
  return Promise.all([resizeImage(still, 1600, 0.86), resizeImage(still, 640, 0.8)]).then(([full, thumb]) => uploadPhoto(full, thumb));
}

/**
 * Import a video from a link (e.g. a file ChatGPT made): the server downloads it and keeps its own copy,
 * then the browser opens that copy for the still frame and the size. The file is kept as it is.
 */
export async function importItemVideo(url: string, onProgress: Progress): Promise<ItemVideo> {
  onProgress("upload", 0.15);
  const j = await post("/admin/api/video?import=1", JSON.stringify({ url: url.trim() }));
  const src = j.path!;
  onProgress("upload", 0.8);
  const v = await loadVideo(src);
  try {
    if (v.duration > VIDEO_MAX_SECONDS * 3) throw new Error(`הסרטון ארוך מדי (${Math.round(v.duration)} שניות).`);
    const still = new File([await posterOf(v)], "poster.jpg", { type: "image/jpeg" });
    const poster = await uploadPoster(still);
    onProgress("upload", 1);
    return { src, poster, w: v.videoWidth, h: v.videoHeight };
  } finally {
    v.remove();
  }
}

/** Still frame + size for a video already stored here (e.g. imported by Media Connect). */
export async function makePoster(src: string): Promise<{ poster: string; w: number; h: number }> {
  const v = await loadVideo(src);
  try {
    const still = new File([await posterOf(v)], "poster.jpg", { type: "image/jpeg" });
    return { poster: await uploadPoster(still), w: v.videoWidth, h: v.videoHeight };
  } finally {
    v.remove();
  }
}

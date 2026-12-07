/** Resize a phone photo in the browser → JPEG blob (keeps uploads small and fast on mobile data). */
async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

export async function resizeImage(file: File, max: number, quality = 0.85): Promise<Blob> {
  const src = await decode(file);
  const scale = Math.min(1, max / Math.max(src.width, src.height));
  const w = Math.round(src.width * scale);
  const h = Math.round(src.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("לא הצלחתי לעבד את התמונה"))), "image/jpeg", quality));
}

/**
 * Site photos are shown in a 4:5 frame everywhere. Fit any photo to exactly 4:5 so nothing important
 * (a head, the shoes, the hem) gets cut by the site:
 *  - close to 4:5 (incl. 3:4 phone shots): a light centre crop;
 *  - anything else (2:3, 9:16, landscape…): the whole photo, with the sides/top filled by a soft,
 *    blurred extension of the same photo.
 */
export async function frameImage(file: File | Blob, width = 1600, quality = 0.88): Promise<Blob> {
  const src = await decode(file instanceof File ? file : new File([file], "photo.jpg", { type: file.type || "image/jpeg" }));
  const W = width, H = Math.round(width * 1.25);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  const r = src.width / src.height;
  const cover = Math.max(W / src.width, H / src.height);
  if (r >= 0.74 && r <= 0.86) {
    const dw = src.width * cover, dh = src.height * cover;
    ctx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    // Blur by drawing tiny and scaling up (works in every browser, unlike ctx.filter on older Safari).
    const tiny = document.createElement("canvas");
    tiny.width = 24;
    tiny.height = 30;
    const t = tiny.getContext("2d")!;
    const tc = Math.max(24 / src.width, 30 / src.height);
    t.drawImage(src, (24 - src.width * tc) / 2, (30 - src.height * tc) / 2, src.width * tc, src.height * tc);
    ctx.drawImage(tiny, 0, 0, W, H);
    ctx.fillStyle = "rgba(248,244,237,0.18)";
    ctx.fillRect(0, 0, W, H);
    const fit = Math.min(W / src.width, H / src.height);
    const dw = src.width * fit, dh = src.height * fit;
    ctx.save();
    ctx.shadowColor = "rgba(28,19,13,0.18)";
    ctx.shadowBlur = 30;
    ctx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
  }
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("לא הצלחתי לעבד את התמונה"))), "image/jpeg", quality));
}

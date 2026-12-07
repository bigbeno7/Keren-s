/**
 * Places a background-removed garment (transparent PNG) on the KEREN'S studio backdrop:
 * warm ivory sweep, soft floor shadow, garment centred in a 4:5 frame. Runs in the browser.
 */
export const STUDIO_W = 1280;
export const STUDIO_H = 1600;

async function load(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Bounding box of the visible (non-transparent) pixels. */
function alphaBox(img: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1, clear = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= 24) clear++;
      else {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  // Nothing was removed → background removal did not run; don't fake a studio shot.
  if (clear < width * height * 0.02) throw new Error("הרקע לא הוסר. נסי שוב, או נסי סטודיו AI.");
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export async function composeStudio(cutoutSrc: string): Promise<Blob> {
  const img = await load(cutoutSrc);
  const box = alphaBox(img);
  if (!box) throw new Error("לא זוהה פריט בתמונה");

  const W = STUDIO_W, H = STUDIO_H;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // Backdrop: seamless ivory sweep with a soft light from above.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#fcfaf6");
  bg.addColorStop(0.72, "#f8f4ed");
  bg.addColorStop(1, "#f2ebe0");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, H * 0.32, 0, W / 2, H * 0.32, W * 0.75);
  glow.addColorStop(0, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Fit the garment: up to 80% wide / 84% tall, standing on an imaginary floor at 93%.
  const scale = Math.min((W * 0.8) / box.w, (H * 0.84) / box.h);
  const dw = box.w * scale, dh = box.h * scale;
  const dx = (W - dw) / 2;
  const floor = H * 0.93;
  const dy = Math.max(H * 0.05, floor - dh);

  // Floor shadow.
  ctx.save();
  ctx.filter = "blur(22px)";
  ctx.fillStyle = "rgba(70,48,30,0.20)";
  ctx.beginPath();
  ctx.ellipse(W / 2, dy + dh + 6, dw * 0.36, Math.max(14, dh * 0.018), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Garment with a gentle contact shadow.
  ctx.save();
  ctx.shadowColor = "rgba(60,40,25,0.16)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.drawImage(img, box.x, box.y, box.w, box.h, dx, dy, dw, dh);
  ctx.restore();

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("לא הצלחתי ליצור את התמונה"))), "image/jpeg", 0.92));
}

export async function dataUrlToBlob(src: string) {
  return (await fetch(src)).blob();
}

/**
 * Instagram feed accepts 4:5 … 1.91:1. Phone shots are 3:4, so every post image is
 * re-framed to 1080×1350: a near-4:5 photo is lightly cropped, anything else sits on ivory.
 */
export async function instagramFrame(src: string): Promise<Blob> {
  const img = await load(src);
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f8f4ed";
  ctx.fillRect(0, 0, W, H);
  const r = img.naturalWidth / img.naturalHeight;
  if (r >= 0.7 && r <= 0.9) {
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    const s = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("לא הצלחתי להכין את התמונה"))), "image/jpeg", 0.92));
}

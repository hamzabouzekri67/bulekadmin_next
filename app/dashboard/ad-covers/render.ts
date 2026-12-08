/** رسم أغلفة الإعلانات على Canvas (بلا مكتبات). */
export type Template = "hero" | "cards" | "grid";
export type CoverSize = { key: string; w: number; h: number; label: string };
export const SIZES: CoverSize[] = [
  { key: "home", w: 1200, h: 600, label: "Home 2:1" },
  { key: "feed", w: 1080, h: 1080, label: "Facebook 1:1" },
  { key: "story", w: 1080, h: 1920, label: "Story / TikTok 9:16" },
];
export type CoverData = {
  hero: HTMLImageElement | null;
  photos: HTMLImageElement[];
  logo: HTMLImageElement | null;
  storeName: string;
  tagline: string;
  headline: string;
  sub: string;
  badge: string;
  cta: string;
  rtl: boolean;
  colors?: { bg: string; cta: string; accent: string };
};

const BG0 = "#120c0a";
const RED0 = "#ff0000";
const GOLD0 = "#ffc828";
export const FONT = "'Cairo', 'Segoe UI', Arial, sans-serif";

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, fy = 0.5) {
  const r = Math.max(w / img.width, h / img.height);
  const sw = w / r, sh = h / r;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) * fy, sw, sh, x, y, w, h);
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function clipped(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, f: () => void) {
  ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip(); f(); ctx.restore();
}
/** نص يصغر تلقائياً ليدخل في العرض */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, color: string, weight = 900, align: CanvasTextAlign = "left") {
  if (!s) return 0;
  let fs = size;
  do { ctx.font = `${weight} ${fs}px ${FONT}`; } while (ctx.measureText(s).width > maxW && --fs > 10);
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "top";
  ctx.fillText(s, x, y);
  return fs;
}
function pill(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, w: number, h: number, bg: string, fg: string) {
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = bg; rr(ctx, x, y, w, h, h / 2); ctx.fill(); ctx.restore();
  text(ctx, s, x + w / 2, y + h * 0.2, w - 40, h * 0.5, fg, 900, "center");
}
function card(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, w: number, h: number, deg: number, fy = 0.6) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate((deg * Math.PI) / 180);
  ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#fff"; rr(ctx, -w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 34); ctx.fill();
  ctx.shadowColor = "transparent";
  clipped(ctx, -w / 2, -h / 2, w, h, 28, () => cover(ctx, img, -w / 2, -h / 2, w, h, fy));
  ctx.restore();
}
function chip(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, u: number) {
  ctx.font = `900 ${22 * u}px ${FONT}`;
  const w = ctx.measureText(s).width + 36 * u;
  ctx.fillStyle = "#fff"; rr(ctx, x, y, w, 44 * u, 22 * u); ctx.fill();
  text(ctx, s, x + 18 * u, y + 7 * u, w, 22 * u, "#121214");
}
function badge(ctx: CanvasRenderingContext2D, s: string, cx: number, cy: number, r: number, GOLD: string) {
  if (!s) return;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.2);
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  text(ctx, s, 0, -r * 0.32, r * 1.6, r * 0.6, "#121214", 900, "center");
  ctx.restore();
}

export function drawCover(c: HTMLCanvasElement, size: CoverSize, t: Template, d: CoverData) {
  c.width = size.w; c.height = size.h;
  const ctx = c.getContext("2d")!;
  const BG = d.colors?.bg ?? BG0, RED = d.colors?.cta ?? RED0, GOLD = d.colors?.accent ?? GOLD0;
  const W = size.w, H = size.h, u = Math.min(W, H) / 600, wide = W > H * 1.3;
  const hero = d.hero ?? d.photos[0] ?? null;
  const others = d.photos.filter((p) => p !== hero);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

  // خلفية: صورة مضبّبة ومعتّمة
  if (hero && t !== "hero") {
    ctx.save(); ctx.filter = `blur(${28 * u}px) brightness(.35)`; cover(ctx, hero, -40, -40, W + 80, H + 80); ctx.restore();
    const g = ctx.createRadialGradient(W * 0.75, H * 0.5, 10, W * 0.75, H * 0.5, Math.max(W, H) * 0.5);
    g.addColorStop(0, GOLD + "55"); g.addColorStop(1, GOLD + "00");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // منطقة النص: نحسب ارتفاع كتلة النص أولاً حتى لا يتراكب الزر على العنوان
  const pad = 40 * u;
  const big = (wide ? 60 : 72) * u;
  const nLines = Math.min(2, d.headline.split(String.fromCharCode(10)).length);
  const blockH = 36 * u + nLines * big * 1.15 + (d.sub ? 24 * u * 1.6 + 4 * u : 0) + 8 * u + 64 * u;
  const textTop = H - pad - blockH;
  let tx: number, ty: number, tw: number;
  if (t === "hero") {
    if (hero) cover(ctx, hero, 0, 0, W, H, 0.5);
    const g = ctx.createLinearGradient(0, H * 0.35, 0, H);
    g.addColorStop(0, BG + "00"); g.addColorStop(1, BG + "f2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    tx = pad; tw = W - pad * 2; ty = textTop;
  } else if (t === "cards") {
    const pics = [hero, ...others].filter(Boolean) as HTMLImageElement[];
    if (wide) {
      if (pics[1]) card(ctx, pics[1], W * 0.66, H * 0.47, 290 * u, 330 * u, 8);
      if (pics[0]) card(ctx, pics[0], W * 0.8, H * 0.52, 370 * u, 420 * u, -5, 0.8);
      tx = pad; tw = W * 0.45; ty = Math.max(H * 0.3, textTop);
    } else {
      if (pics[1]) card(ctx, pics[1], W * 0.36, H * 0.33, W * 0.46, W * 0.52, -7);
      if (pics[0]) card(ctx, pics[0], W * 0.6, H * (H > W * 1.5 ? 0.4 : 0.36), W * 0.55, W * 0.6, 5, 0.8);
      tx = pad; tw = W - pad * 2; ty = textTop;
    }
  } else {
    // grid
    const pics = [hero, ...others].filter(Boolean).slice(0, 3) as HTMLImageElement[];
    const gx = wide ? W * 0.48 : pad, gw = wide ? W * 0.52 - pad : W - pad * 2;
    const gy = wide ? pad : pad + 110 * u, gh = wide ? H - pad * 2 : Math.max(120 * u, textTop - gy0(pad, u) - 30 * u);
    const gap = 14 * u;
    pics.forEach((p, i) => {
      let x = gx, y = gy, w = gw, h = gh;
      if (pics.length === 2) { w = (gw - gap) / 2; x = gx + i * (w + gap); }
      if (pics.length === 3) {
        if (i === 0) { h = gh * 0.58; } else { w = (gw - gap) / 2; h = gh * 0.42 - gap; y = gy + gh * 0.58 + gap; x = gx + (i - 1) * (w + gap); }
      }
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 24; ctx.fillStyle = BG; rr(ctx, x, y, w, h, 26 * u); ctx.fill(); ctx.restore();
      clipped(ctx, x, y, w, h, 26 * u, () => cover(ctx, p, x, y, w, h, 0.6));
    });
    tx = pad; tw = wide ? W * 0.42 : W - pad * 2; ty = wide ? Math.max(H * 0.3, textTop) : textTop;
  }

  // الشعار + اسم المحل
  if (d.logo) {
    const s = 86 * u;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 16;
    ctx.fillStyle = "#fff"; rr(ctx, pad, pad, s, s, 22 * u); ctx.fill(); ctx.restore();
    clipped(ctx, pad + 4 * u, pad + 4 * u, s - 8 * u, s - 8 * u, 18 * u, () => cover(ctx, d.logo!, pad + 4 * u, pad + 4 * u, s - 8 * u, s - 8 * u));
    text(ctx, d.storeName, pad + s + 18 * u, pad + 20 * u, (wide ? W * 0.4 : W - s - pad * 3), 34 * u, "#fff");
  } else {
    text(ctx, d.storeName, pad, pad, W * 0.6, 40 * u, "#fff");
  }
  chip(ctx, "BULEK EATS", W - pad - 190 * u, pad, u);

  // النصوص
  let y = ty;
  text(ctx, d.tagline.toUpperCase(), tx, y, tw, 22 * u, GOLD, 800); y += 36 * u;
  const lines = d.headline.split("\n").slice(0, 2);
  lines.forEach((l, i) => { const fs = text(ctx, l, tx, y, tw, big, i === lines.length - 1 && lines.length > 1 ? GOLD : "#fff"); y += fs * 1.15; });
  if (d.sub) { y += 4 * u; const fs = text(ctx, d.sub, tx, y, tw, 24 * u, "#e1e1e1", 700); y += fs * 1.6; }
  pill(ctx, d.cta, tx, Math.min(y + 8 * u, H - pad - 64 * u), Math.min(320 * u, tw), 64 * u, RED, "#fff");

  if (d.badge) badge(ctx, d.badge, wide ? W * 0.52 : W - pad - 80 * u, wide ? H * 0.2 : H * 0.12 + 60 * u, 72 * u, GOLD);
  if (d.rtl) { /* النصوص العربية تُرسم بـ direction=rtl تلقائياً من المتصفح */ }
}

const gy0 = (pad: number, u: number) => pad + 110 * u;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("image_load_failed"));
    i.src = src;
  });
}

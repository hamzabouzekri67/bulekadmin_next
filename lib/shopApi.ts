/**
 * بوابة المحل (/shop) ← bulek_backend مباشرة (/api/v1/veniEats/*) بتوكن المحل (store_web، 30 يوماً).
 * لا علاقة لها بتوكن لوحة الأدمين.
 */

export const SHOP_API = (process.env.NEXT_PUBLIC_BULEK_API_URL ?? "https://api.bulekeats.com/api/v1").replace(/\/$/, "");
export const SHOP_SOCKET = process.env.NEXT_PUBLIC_BULEK_SOCKET_URL ?? "https://api.bulekeats.com";
const TOKEN_KEY = "shopToken";

/** البوابة على نطاقها الخاص store.bulekeats.com (vercel.json يعيد توجيه المسارات إلى /shop) */
export const isStoreHost = (host?: string) => {
  const h = host ?? (typeof window !== "undefined" ? window.location.hostname : "");
  return /^store\./i.test(h);
};

/** «/shop/menu» → «/menu» على نطاق المحل، وكما هو في غيره */
export function shopHref(p: string, host?: string): string {
  if (!isStoreHost(host)) return p;
  const s = p.replace(/^\/shop(?=\/|$)/, "");
  return s === "" ? "/" : s;
}

/** العكس: مسار المتصفح على نطاق المحل → مسار الصفحة (/menu → /shop/menu) */
export function shopPath(browserPath: string, host?: string): string {
  if (!isStoreHost(host) || browserPath.startsWith("/shop")) return browserPath;
  return browserPath === "/" ? "/shop" : `/shop${browserPath}`;
}

export type ShopRes<T = unknown> = { status: boolean; code?: string; field?: string; message?: string; result?: T };

export const shopToken = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* وضع خاص: الجلسة لن تُحفظ */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* لا شيء */
    }
  },
};

/** انتهت الجلسة → صفحة الدخول */
function expire() {
  shopToken.clear();
  if (typeof window !== "undefined" && !shopPath(window.location.pathname).startsWith("/shop/login")) {
    window.location.href = shopHref("/shop/login");
  }
}

export async function shopPost<T = unknown>(path: string, body: unknown = {}, auth = true): Promise<ShopRes<T>> {
  const token = shopToken.get();
  if (auth && !token) {
    expire();
    return { status: false, code: "NO_SESSION" };
  }
  try {
    const r = await fetch(`${SHOP_API}/veniEats/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(auth && token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
    const data = (await r.json().catch(() => null)) as (ShopRes<T> & { message?: string }) | null;
    if (auth && (r.status === 401 || r.status === 300 || data?.code === "STORE_NOT_FOUND" || data?.message === "Invalid Token")) {
      expire();
      return { status: false, code: "NO_SESSION" };
    }
    if (!data) return { status: false, code: "SERVER_ERROR" };
    return data;
  } catch {
    return { status: false, code: "NETWORK" };
  }
}

/** رفع صورة منتج (نفس مسار التطبيق /upload، الحقل img) → رابط الصورة */
export async function shopUpload(file: File): Promise<string | null> {
  const fd = new FormData();
  fd.append("img", file, file.name);
  try {
    const r = await fetch(`${SHOP_API}/veniEats/upload`, { method: "POST", body: fd });
    const d = await r.json().catch(() => null);
    const v = d?.result;
    return typeof v === "string" && v ? v : null;
  } catch {
    return null;
  }
}

/** ضغط الصورة في المتصفح قبل الرفع (أقصى ضلع 1200، JPEG 0.82) */
export async function compressImage(file: File, max = 1200): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

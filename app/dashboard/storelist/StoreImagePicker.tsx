"use client";

import { useRef, useState } from "react";
import { Preferences } from "@capacitor/preferences";

/**
 * صورة المحل في نافذة تعديل المحل: اختيار → ضغط في المتصفح → رفع (web_backend /dash/updateStoreImage)
 * تُحفظ فوراً (مستقلة عن زر حفظ النافذة). الرابط القديم يُحفظ في سجل التدقيق.
 */
async function compress(file: File, max = 1200): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], "store.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

const ERR: Record<string, string> = {
  INVALID_FILE: "اختر صورة (حتى 8 ميغابايت)",
  UPLOAD_FAILED: "فشل رفع الصورة، أعد المحاولة",
  NOT_FOUND: "المحل غير موجود",
  FORBIDDEN: "ليست لديك صلاحية على هذا المحل",
};

export default function StoreImagePicker({
  storeId,
  image,
  onChanged,
}: {
  storeId: string;
  image?: string | null;
  onChanged: (url: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setMsg(ERR.INVALID_FILE);
    setBusy(true);
    setMsg(null);
    try {
      const base = process.env.NEXT_PUBLIC_API_URL ?? "";
      const { value: token } = await Preferences.get({ key: "token" });
      const fd = new FormData();
      fd.append("storeId", storeId);
      fd.append("file", await compress(f));
      const res = await fetch(`${base}/dash/updateStoreImage`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const r = (await res.json().catch(() => null)) as { status?: boolean; code?: string; result?: { image: string } } | null;
      if (r?.status && r.result?.image) {
        onChanged(r.result.image);
        setMsg("✅ تم تغيير الصورة");
      } else setMsg(ERR[r?.code ?? ""] ?? "فشل تغيير الصورة");
    } catch {
      setMsg("تعذر الاتصال بالخادم");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">صورة المحل</label>
      <div className="flex items-center gap-4">
        <div className="w-24 h-24 bg-gray-100 border border-gray-200 overflow-hidden shrink-0 grid place-items-center text-xs text-gray-400">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="w-full h-full object-cover" />
          ) : (
            "لا صورة"
          )}
        </div>
        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="px-4 py-2 text-xs font-bold bg-black text-white disabled:opacity-40"
          >
            {busy ? "جارٍ الرفع…" : image ? "تغيير الصورة" : "رفع صورة"}
          </button>
          <p className="text-[11px] text-gray-500">تُحفظ فوراً · JPG / PNG / WEBP</p>
          {msg && <p className="text-xs font-bold">{msg}</p>}
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}

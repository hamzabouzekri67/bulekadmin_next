import { Preferences } from "@capacitor/preferences";
import type { PromoApiResult, PromoCodeItem } from "@/app/types/promo";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const LIST_PROMO = process.env.NEXT_PUBLIC_LIST_PROMO_CODES;
const ADD_PROMO = process.env.NEXT_PUBLIC_ADD_PROMO_CODE;
const SET_PROMO_STATUS = process.env.NEXT_PUBLIC_SET_PROMO_STATUS;
const UPDATE_PROMO = process.env.NEXT_PUBLIC_UPDATE_PROMO_CODE || "/dash/updatePromoCode";
const DELETE_PROMO = process.env.NEXT_PUBLIC_DELETE_PROMO_CODE || "/dash/deletePromoCode";

async function tokenHeader(): Promise<Record<string, string>> {
  const { value: token } = await Preferences.get({ key: "token" });
  return { Authorization: `Bearer ${token}` };
}

async function readBody<T>(res: Response): Promise<PromoApiResult<T>> {
  const data = (await res.json()) as PromoApiResult<T>;
  return data;
}

/** المدن (المناطق) المعرّفة + عدد المحلات — نفس مصدر صفحة «مسافة ظهور المحلات» */
export async function listRegionCities(): Promise<{ ville: string; stores: number }[]> {
  try {
    const res = await fetch(`${API_URL}/dash/storeRadius`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await tokenHeader()) },
      body: "{}",
    });
    type RegionRow = { ville?: unknown; stores?: unknown };
    const data = (await res.json()) as { result?: { regions?: RegionRow[] } };
    const regions = Array.isArray(data?.result?.regions) ? data.result.regions : [];
    const seen = new Set<string>();
    const out: { ville: string; stores: number }[] = [];
    for (const r of regions) {
      const ville = typeof r?.ville === "string" ? r.ville.trim() : "";
      if (!ville || seen.has(ville)) continue;
      seen.add(ville);
      out.push({ ville, stores: Number(r.stores) || 0 });
    }
    return out;
  } catch {
    return [];
  }
}

export async function listPromoCodes(): Promise<PromoApiResult<PromoCodeItem[]>> {
  const res = await fetch(`${API_URL}${LIST_PROMO}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...(await tokenHeader()),
    },
  });
  return readBody<PromoCodeItem[]>(res);
}

/** نفس فورم الإضافة + id → تعديل الكود (التصويرة القديمة تبقى إذا ما اخترتش وحدة جديدة) */
export async function updatePromoCode(
  id: string,
  fields: Record<string, string>,
  image: File | null,
): Promise<PromoApiResult<PromoCodeItem>> {
  return sendPromo(UPDATE_PROMO, { ...fields, id }, image);
}

/** حذف: إذا الكود تستعمل في طلبيات يتعطّل برك (السيرفر يقرر) */
export async function deletePromoCode(id: string): Promise<PromoApiResult<{ deleted: boolean; disabled: boolean }>> {
  const res = await fetch(`${API_URL}${DELETE_PROMO}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await tokenHeader()) },
    body: JSON.stringify({ id }),
  });
  return readBody<{ deleted: boolean; disabled: boolean }>(res);
}

export async function addPromoCode(
  fields: Record<string, string>,
  image: File | null,
): Promise<PromoApiResult<PromoCodeItem>> {
  return sendPromo(ADD_PROMO, fields, image);
}

async function sendPromo(
  path: string | undefined,
  fields: Record<string, string>,
  image: File | null,
): Promise<PromoApiResult<PromoCodeItem>> {
  const headers = await tokenHeader();

  if (image) {
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    form.append("imagePromo", image);
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers,
      body: form,
    });
    return readBody<PromoCodeItem>(res);
  }

  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(fields),
  });
  return readBody<PromoCodeItem>(res);
}

export async function setPromoStatus(
  id: string,
  isActive: boolean,
): Promise<PromoApiResult<PromoCodeItem>> {
  const res = await fetch(`${API_URL}${SET_PROMO_STATUS}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await tokenHeader()),
    },
    body: JSON.stringify({ id, isActive }),
  });
  return readBody<PromoCodeItem>(res);
}

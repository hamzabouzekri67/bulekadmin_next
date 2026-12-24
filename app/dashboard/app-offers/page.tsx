"use client";

import { useEffect, useState } from "react";
import { Gift, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { selectableVilles, useUser } from "@/app/context/UserContext";
import { dashPost } from "@/lib/dashApi";
import { uploadHomeAdImage } from "../home-ads/api/home_ads";

/**
 * عروض التطبيق: تبان في صفحة Rewards وتتطبّق وحدها في الدفع كي السلة تفوت الحد الأدنى.
 * التطبيق يخلّص التخفيض كامل. ما تتجمعش مع كود البرومو ولا جائزة بطاقة الطوابع.
 * يقراها bulek_backend (service/app_offer). كي كاين بزاف عروض، الزبون ياخذ اللي يعطي أكبر تخفيض.
 */
type L = { ar: string; fr: string; en: string };
type Offer = {
  _id?: string;
  title: L;
  subtitle: L;
  type: "free_delivery" | "percent" | "fixed";
  value: number;
  minOrder: number;
  maxDiscount: number;
  freeDelivery?: boolean;
  image?: string;
  cities: string[];
  storeIds: string[];
  startAt: string | null;
  endAt: string | null;
  isActive: boolean;
  showInRewards: boolean;
  showInHome?: boolean;
  priority: number;
  usedCount?: number;
  totalDiscount?: number;
};

const EMPTY: Offer = {
  title: { ar: "", fr: "", en: "" },
  subtitle: { ar: "", fr: "", en: "" },
  type: "free_delivery",
  value: 0,
  minOrder: 2000,
  maxDiscount: 0,
  freeDelivery: false,
  image: "",
  cities: [],
  storeIds: [],
  startAt: null,
  endAt: null,
  isActive: true,
  showInRewards: true,
  showInHome: false,
  priority: 0,
};

const TYPE_LABEL: Record<Offer["type"], string> = {
  free_delivery: "توصيل مجاني",
  percent: "نسبة % من الأكل",
  fixed: "مبلغ ثابت (دج)",
};

const describe = (o: Offer) =>
  `${o.type === "free_delivery" ? "توصيل مجاني" : o.type === "percent" ? `-${o.value}% من الأكل` : `-${o.value} دج`}` +
  ` · طلبية فوق ${o.minOrder} دج` +
  (o.maxDiscount > 0 && o.type === "percent" ? ` · سقف ${o.maxDiscount} دج` : "") +
  (o.type !== "free_delivery" && o.freeDelivery ? " + توصيل مجاني" : "");

// الخانة datetime-local تحب الوقت المحلي (ماشي UTC): بلا هاد التحويل كانت تبيّن ساعة قبل في الجزائر
const toLocal = (d: string | null) => {
  if (!d) return "";
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function AppOffersPage() {
  const { user } = useUser();
  const [list, setList] = useState<Offer[] | null>(null);
  const [edit, setEdit] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    dashPost<Offer[]>("/dash/appOffers", {}).then((r) => setList(r?.status && r.result ? r.result : []));
  }, []);

  if (user && user.role !== "super_admin") return <p className="p-6 text-sm text-gray-500">غير مسموح.</p>;

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    setErr(null);
    const r = await dashPost<Offer[]>("/dash/saveAppOffer", { ...edit, id: edit._id });
    setBusy(false);
    if (r?.status && r.result) {
      setList(r.result);
      setEdit(null);
    } else {
      const x = r as { code?: string } | null;
      setErr(
        x?.code === "TITLE_REQUIRED"
          ? "العنوان لازم (لغة وحدة على الأقل)"
          : x?.code === "INVALID_VALUE"
            ? "القيمة غير صحيحة"
            : x?.code === "INVALID_DATE"
              ? "التاريخ غير صحيح"
              : "فشل الحفظ",
      );
    }
  };

  const pickImage = async (file: File | undefined) => {
    if (!file || !edit) return;
    setUploading(true);
    setErr(null);
    const r = await uploadHomeAdImage(file).catch(() => null);
    setUploading(false);
    const url = r?.status ? r.result?.url : undefined;
    if (url) setEdit((e) => (e ? { ...e, image: url } : e));
    else setErr("فشل رفع الصورة");
  };

  const remove = async (o: Offer) => {
    if (!o._id || !confirm("نحّي هاذ العرض؟")) return;
    const r = await dashPost<Offer[]>("/dash/deleteAppOffer", { id: o._id });
    if (r?.status && r.result) setList(r.result);
  };

  const toggle = async (o: Offer) => {
    const r = await dashPost<Offer[]>("/dash/saveAppOffer", { ...o, id: o._id, isActive: !o.isActive });
    if (r?.status && r.result) setList(r.result);
  };

  const input = "mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#e91818] focus:outline-none";

  return (
    <div dir="rtl" className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Gift className="text-[#e91818]" />
          <div>
            <h1 className="text-xl font-bold text-gray-800">عروض التطبيق · Offres de l&apos;app</h1>
            <p className="text-sm text-gray-500">
              تبان فوق صفحة Rewards، وتتطبّق وحدها في الدفع. التطبيق يخلّص التخفيض كامل. ما تتجمعش مع كود البرومو ولا بطاقة الطوابع.
            </p>
          </div>
        </div>
        <button
          onClick={() => setEdit({ ...EMPTY })}
          className="flex shrink-0 items-center gap-2 rounded-lg bg-[#e91818] px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus size={16} /> عرض جديد
        </button>
      </div>

      {!list ? (
        <Loader2 className="animate-spin text-gray-400" />
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">ما كاين حتى عرض.</p>
      ) : (
        <div className="space-y-3">
          {list.map((o) => (
            <div key={o._id} className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <button
                onClick={() => toggle(o)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${o.isActive ? "bg-[#e91818]" : "bg-gray-300"}`}
              >
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${o.isActive ? "left-[22px]" : "left-0.5"}`} />
              </button>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-gray-800">{o.title.ar || o.title.fr || o.title.en}</div>
                <div className="text-sm text-gray-600">{describe(o)}</div>
                <div className="mt-1 text-xs text-gray-400">
                  {o.cities.length ? `المدن: ${o.cities.join("، ")}` : "كل المدن"} · {o.storeIds.length ? `${o.storeIds.length} محل` : "كل المحلات"}
                  {" · يبان في: "}
                  {[o.showInRewards ? "Rewards" : null, o.showInHome && o.image ? "الرئيسية" : null].filter(Boolean).join(" + ") || "حتى بلاصة"}
                  {o.endAt ? ` · حتى ${new Date(o.endAt).toLocaleString("fr-DZ")}` : ""} · استعمل {o.usedCount ?? 0} مرة ·{" "}
                  {Math.round(o.totalDiscount ?? 0)} دج
                </div>
              </div>
              <button onClick={() => setEdit({ ...EMPTY, ...o })} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <Pencil size={16} />
              </button>
              <button onClick={() => remove(o)} className="rounded-lg p-2 text-red-500 hover:bg-red-50">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {edit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5" dir="rtl">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-800">{edit._id ? "تعديل العرض" : "عرض جديد"}</h2>
              <button onClick={() => setEdit(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {(["ar", "fr", "en"] as const).map((l) => (
                <label key={l} className="block text-sm">
                  <span className="font-semibold text-gray-800">العنوان ({l})</span>
                  <input
                    className={input}
                    dir={l === "ar" ? "rtl" : "ltr"}
                    placeholder={l === "ar" ? "توصيل مجاني" : l === "fr" ? "Livraison offerte" : "Free delivery"}
                    value={edit.title[l]}
                    onChange={(e) => setEdit({ ...edit, title: { ...edit.title, [l]: e.target.value } })}
                  />
                  <input
                    className={input}
                    dir={l === "ar" ? "rtl" : "ltr"}
                    placeholder={l === "ar" ? "على كل طلبية فوق 2000 دج" : l === "fr" ? "Dès 2000 DA de commande" : "On orders over 2000 DA"}
                    value={edit.subtitle[l]}
                    onChange={(e) => setEdit({ ...edit, subtitle: { ...edit.subtitle, [l]: e.target.value } })}
                  />
                </label>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block text-sm">
                <span className="font-semibold text-gray-800">النوع</span>
                <select className={input} value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as Offer["type"] })}>
                  {Object.entries(TYPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {edit.type !== "free_delivery" && (
                <label className="block text-sm">
                  <span className="font-semibold text-gray-800">{edit.type === "percent" ? "النسبة %" : "المبلغ (دج)"}</span>
                  <input type="number" className={input} value={edit.value} onChange={(e) => setEdit({ ...edit, value: Number(e.target.value) })} />
                </label>
              )}
              <label className="block text-sm">
                <span className="font-semibold text-gray-800">حد أدنى للأكل (دج)</span>
                <input type="number" className={input} value={edit.minOrder} onChange={(e) => setEdit({ ...edit, minOrder: Number(e.target.value) })} />
              </label>
              {edit.type === "percent" && (
                <label className="block text-sm">
                  <span className="font-semibold text-gray-800">سقف (دج، 0 = بلا)</span>
                  <input
                    type="number"
                    className={input}
                    value={edit.maxDiscount}
                    onChange={(e) => setEdit({ ...edit, maxDiscount: Number(e.target.value) })}
                  />
                </label>
              )}
            </div>
            {edit.type !== "free_delivery" && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!edit.freeDelivery} onChange={(e) => setEdit({ ...edit, freeDelivery: e.target.checked })} />
                <span className="font-semibold text-gray-800">+ التوصيل مجاني زادة (مع التخفيض)</span>
              </label>
            )}

            <div className="text-sm">
              <span className="font-semibold text-gray-800">صورة العرض (مقاس البانر 1200×500) — تبان في Rewards و/ولا الرئيسية</span>
              <div className="mt-1 flex items-center gap-3">
                {edit.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={edit.image} alt="" className="aspect-[12/5] w-48 rounded-xl border border-gray-200 object-cover" />
                ) : (
                  <div className="flex aspect-[12/5] w-48 items-center justify-center rounded-xl border border-dashed border-gray-300 text-xs text-gray-400">
                    بلا صورة
                  </div>
                )}
                <label className="cursor-pointer rounded-lg border border-gray-300 px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50">
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : edit.image ? "بدّل" : "حط صورة"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      pickImage(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {edit.image && (
                  <button type="button" className="text-red-600 hover:underline" onClick={() => setEdit({ ...edit, image: "" })}>
                    نحّي
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-semibold text-gray-800">من (فارغ = دوك)</span>
                <input
                  type="datetime-local"
                  className={input}
                  value={toLocal(edit.startAt)}
                  onChange={(e) => setEdit({ ...edit, startAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
                />
              </label>
              <label className="block text-sm">
                <span className="font-semibold text-gray-800">حتى (فارغ = بلا نهاية)</span>
                <input
                  type="datetime-local"
                  className={input}
                  value={toLocal(edit.endAt)}
                  onChange={(e) => setEdit({ ...edit, endAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
                />
              </label>
              <div className="block text-sm sm:col-span-2">
                <span className="font-semibold text-gray-800">المدن</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEdit({ ...edit, cities: [] })}
                    className={`rounded-full border px-3 py-1 font-semibold ${
                      edit.cities.length === 0 ? "border-red-600 bg-red-600 text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    كل المدن
                  </button>
                  {[...new Set([...selectableVilles(user), ...edit.cities])].map((c) => {
                    const on = edit.cities.some((x) => x.toLowerCase() === c.toLowerCase());
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          setEdit({
                            ...edit,
                            cities: on ? edit.cities.filter((x) => x.toLowerCase() !== c.toLowerCase()) : [...edit.cities, c],
                          })
                        }
                        className={`rounded-full border px-3 py-1 font-semibold ${
                          on ? "border-red-600 bg-red-600 text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block text-sm">
                <span className="font-semibold text-gray-800">IDs المحلات (بفاصلة، فارغ = الكل)</span>
                <input
                  className={input}
                  dir="ltr"
                  value={edit.storeIds.join(", ")}
                  onChange={(e) => setEdit({ ...edit, storeIds: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} /> مشعّل
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={edit.showInRewards} onChange={(e) => setEdit({ ...edit, showInRewards: e.target.checked })} /> يبان
                في Rewards
              </label>
              <label className={`flex items-center gap-2 ${edit.image ? "" : "opacity-50"}`} title={edit.image ? "" : "لازم صورة"}>
                <input
                  type="checkbox"
                  disabled={!edit.image}
                  checked={!!edit.showInHome && !!edit.image}
                  onChange={(e) => setEdit({ ...edit, showInHome: e.target.checked })}
                />{" "}
                يبان في الرئيسية (مع البانرات)
              </label>
              <label className="flex items-center gap-2">
                الأولوية
                <input
                  type="number"
                  className="w-20 rounded-lg border border-gray-200 px-2 py-1"
                  value={edit.priority}
                  onChange={(e) => setEdit({ ...edit, priority: Number(e.target.value) })}
                />
              </label>
            </div>

            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{describe(edit)} — التطبيق يخلّص التخفيض كامل.</p>

            <div className="flex items-center gap-3">
              <button
                onClick={save}
                disabled={busy || uploading}
                className="flex items-center gap-2 rounded-lg bg-[#e91818] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} حفظ
              </button>
              {err && <span className="text-sm text-red-600">{err}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

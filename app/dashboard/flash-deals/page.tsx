"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Preferences } from "@capacitor/preferences";
import { Zap, Truck, Percent, Trash2, X } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import type { StoreData } from "@/app/types/store";
import { searchandFindStore } from "../featured/api/api_featured";

/** Flash Deals: توصيل مجاني أو تخفيض % لمدة محدودة على محلات مختارة */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
type Store = { _id: string; nameEtabliss: string; image?: string };
type Deal = {
  _id: string;
  title: string;
  subtitle: string;
  type: "percent" | "free_delivery";
  value: number;
  restaurantShare: number;
  minOrder: number;
  startAt: string;
  endAt: string;
  isActive: boolean;
  stores: Store[];
  bgColor?: string;
  accentColor?: string;
  textColor?: string;
  showBanner?: boolean;
  showBadge?: boolean;
  showInFee?: boolean;
};

async function call<T>(path: string, body?: unknown): Promise<{ status: boolean; message?: string; result?: T }> {
  const { value: token } = await Preferences.get({ key: "token" });
  const res = await fetch(API_URL + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  try {
    return await res.json();
  } catch {
    return { status: false, message: `HTTP ${res.status}` };
  }
}

// قوالب ألوان متناسقة (الخلفية + المميز + النص) — الأول = هوية Bulek
const PRESETS = [
  { name: "Bulek", bg: "#000000", accent: "#E30613", text: "#FFFFFF" },
  { name: "Rouge", bg: "#B0000E", accent: "#FFD23F", text: "#FFFFFF" },
  { name: "Nuit", bg: "#0F172A", accent: "#38BDF8", text: "#FFFFFF" },
  { name: "Or", bg: "#1C1917", accent: "#F59E0B", text: "#FFFBEB" },
  { name: "Menthe", bg: "#064E3B", accent: "#34D399", text: "#ECFDF5" },
  { name: "Violet", bg: "#2E1065", accent: "#E879F9", text: "#FFFFFF" },
  { name: "Crème", bg: "#FFF7ED", accent: "#E30613", text: "#1F1F1F" },
  { name: "Ramadan", bg: "#0B3B2E", accent: "#D4AF37", text: "#FFF8E1" },
];

const DURATIONS = [
  { label: "30 دقيقة", min: 30 },
  { label: "ساعة", min: 60 },
  { label: "2 ساعات", min: 120 },
  { label: "4 ساعات", min: 240 },
  { label: "اليوم كامل", min: 12 * 60 },
];

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function remaining(end: string, now: number) {
  const ms = new Date(end).getTime() - now;
  if (ms <= 0) return "منتهي";
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4), s = Math.floor((ms % 6e4) / 1000);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

const empty = () => ({
  id: "",
  title: "",
  subtitle: "",
  type: "percent" as Deal["type"],
  value: 20,
  restaurantShare: 50,
  minOrder: 0,
  startAt: local(new Date()),
  endAt: local(new Date(Date.now() + 2 * 3.6e6)),
  isActive: true,
  stores: [] as Store[],
  bgColor: "#000000",
  accentColor: "#E30613",
  textColor: "#FFFFFF",
  showBanner: true,
  showBadge: true,
  showInFee: true,
});

export default function FlashDealsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useUser();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [form, setForm] = useState(empty());
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<StoreData[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());
  // محلات عندها عرض تاعها → ما تدخلش في Flash Deal
  const [withOffer, setWithOffer] = useState<Record<string, boolean>>({});

  // اختيار دفعة وحدة: كل المحلات (أو مدينة) بلا عروض
  const [bulkVille, setBulkVille] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [cities, setCities] = useState<{ ville: string; count: number }[]>([]);
  const selectAll = async () => {
    setBulkLoading(true);
    const r = await call<(Store & { ville: string; promo: boolean })[]>(
      `/dash/flashEligibleStores${bulkVille.trim() ? `?ville=${encodeURIComponent(bulkVille.trim())}` : ""}`,
    );
    setBulkLoading(false);
    if (!r.status || !Array.isArray(r.result)) return setMsg({ ok: false, text: r.message || "load failed" });
    const list = r.result;
    setWithOffer((prev) => ({ ...prev, ...Object.fromEntries(list.map((s) => [s._id, s.promo])) }));
    const ok = list.filter((s) => !s.promo);
    setForm((f) => {
      const have = new Set(f.stores.map((s) => s._id));
      return { ...f, stores: [...f.stores, ...ok.filter((s) => !have.has(s._id)).map((s) => ({ _id: s._id, nameEtabliss: s.nameEtabliss, image: s.image }))] };
    });
    setMsg({ ok: true, text: `تزادو ${ok.length} محل · ${list.length - ok.length} عندهم PROMO (ما تزادوش)` });
  };

  const checkOffers = async (ids: string[]) => {
    const missing = ids.filter((id) => !(id in withOffer));
    if (missing.length === 0) return;
    const r = await call<Record<string, boolean>>("/dash/flashStoresOffer", { ids: missing });
    if (!r.status || !r.result) return;
    setWithOffer((prev) => {
      const next = { ...prev };
      for (const id of missing) next[id] = r.result![id] === true;
      return next;
    });
  };

  const load = async () => {
    const r = await call<Deal[]>("/dash/listFlashDeals");
    if (r.status && Array.isArray(r.result)) {
      setDeals(r.result);
      void checkOffers([...new Set(r.result.flatMap((d) => d.stores.map((s) => s._id)))]);
    }
    else setMsg({ ok: false, text: r.message || "load failed" });
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== "super_admin") {
      router.replace("/dashboard");
      return;
    }
    void load();
    void call<{ ville: string; count: number }[]>("/dash/flashCities").then((r) => {
      if (r.status && Array.isArray(r.result)) setCities(r.result);
    });
  }, [user, authLoading, router]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!query.trim()) return setFound([]);
      try {
        const d = await searchandFindStore(query, router);
        const list: StoreData[] = Array.isArray(d) ? d : [];
        setFound(list);
        void checkOffers(list.slice(0, 20).map((s) => s._id));
      } catch {
        setFound([]);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [query, router]);

  const setDuration = (min: number) => {
    const start = new Date(form.startAt || Date.now());
    setForm({ ...form, endAt: local(new Date(start.getTime() + min * 6e4)) });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const r = await call("/dash/saveFlashDeal", {
      ...form,
      storeIds: form.stores.filter((s) => !withOffer[s._id]).map((s) => s._id),
      startAt: new Date(form.startAt).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
    });
    setSaving(false);
    if (!r.status) return setMsg({ ok: false, text: r.message || "save failed" });
    setMsg({ ok: true, text: "تم الحفظ ✓" });
    setForm(empty());
    void load();
  };

  const edit = (d: Deal) =>
    setForm({
      id: d._id,
      title: d.title,
      subtitle: d.subtitle,
      type: d.type,
      value: d.value,
      restaurantShare: d.restaurantShare,
      minOrder: d.minOrder,
      startAt: local(new Date(d.startAt)),
      endAt: local(new Date(d.endAt)),
      isActive: d.isActive,
      stores: d.stores,
      bgColor: d.bgColor || "#000000",
      accentColor: d.accentColor || "#E30613",
      textColor: d.textColor || "#FFFFFF",
      showBanner: d.showBanner !== false,
      showBadge: d.showBadge !== false,
      showInFee: d.showInFee !== false,
    });

  const input = "w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-black focus:outline-none";

  return (
    <div dir="rtl" className="mx-auto max-w-6xl p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-600 text-white">
          <Zap size={22} />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold">Flash Deals</h1>
          <p className="text-sm text-gray-500">توصيل مجاني أو تخفيض لمدة محدودة على محلات مختارة، مع عداد عند الزبون</p>
        </div>
      </div>

      {msg && (
        <div className={`mb-4 rounded-xl px-4 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={submit} className="mb-8 space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="flex gap-2">
          {(["percent", "free_delivery"] as const).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setForm({ ...form, type: t })}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold ${
                form.type === t ? "bg-black text-white" : "bg-gray-100 text-gray-700"
              }`}
            >
              {t === "percent" ? <Percent size={16} /> : <Truck size={16} />}
              {t === "percent" ? "تخفيض على الأكل" : "توصيل مجاني"}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            العنوان (يظهر للزبون)
            <input className={input} value={form.title} placeholder="⚡ Flash Deal" onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="text-sm">
            وصف قصير
            <input className={input} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
          </label>
          {form.type === "percent" && (
            <label className="text-sm">
              نسبة التخفيض %
              <input type="number" min={1} max={90} className={input} value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} />
            </label>
          )}
          <label className="text-sm">
            حصة المحل % (الباقي على التطبيق)
            <input type="number" min={0} max={100} className={input} value={form.restaurantShare} onChange={(e) => setForm({ ...form, restaurantShare: Number(e.target.value) })} />
          </label>
          {form.type === "free_delivery" && (
            <label className="text-sm">
              أقل مبلغ للطلب (0 = بلا حد)
              <input type="number" min={0} className={input} value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: Number(e.target.value) })} />
            </label>
          )}
          <label className="text-sm">
            البداية
            <input type="datetime-local" className={input} value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} />
          </label>
          <label className="text-sm">
            النهاية
            <input type="datetime-local" className={input} value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} />
          </label>
        </div>

        <div>
          <p className="mb-2 text-sm font-bold">وين يبان عند الزبون</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["showBanner", "بطاقة في الرئيسية (بالعداد)", true],
                ["showBadge", "شارة على بطاقة المحل", true],
                ["showInFee", "بلاصة ثمن التوصيل في بطاقة المحل", form.type === "free_delivery"],
              ] as const
            )
              .filter(([, , show]) => show)
              .map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => setForm({ ...form, [k]: !form[k] })}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    form[k] ? "bg-black text-white" : "bg-gray-100 text-gray-500 line-through"
                  }`}
                >
                  {form[k] ? "✓ " : ""}
                  {label}
                </button>
              ))}
          </div>
          {!form.showBanner && !form.showBadge && !(form.type === "free_delivery" && form.showInFee) && (
            <p className="mt-1 text-xs text-amber-700">العرض يتطبق في السعر، بصح ما يبان في حتى بلاصة.</p>
          )}
        </div>

        <div>
          <p className="mb-2 text-sm font-bold">ألوان البطاقة</p>
          <div className="flex flex-wrap items-center gap-4">
            {(
              [
                ["bgColor", "الخلفية"],
                ["accentColor", "اللون المميز (التوهج، البرق، العداد)"],
                ["textColor", "النص"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-xs">
                <input
                  type="color"
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value.toUpperCase() })}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-gray-200"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">قوالب جاهزة:</span>
            {PRESETS.map((p) => {
              const on = form.bgColor === p.bg && form.accentColor === p.accent && form.textColor === p.text;
              return (
                <button
                  key={p.name}
                  type="button"
                  title={p.name}
                  onClick={() => setForm({ ...form, bgColor: p.bg, accentColor: p.accent, textColor: p.text })}
                  className={`flex items-center gap-1.5 rounded-full py-1 pl-3 pr-1 text-xs font-bold transition-transform hover:scale-105 ${on ? "ring-2 ring-black" : "ring-1 ring-black/10"}`}
                  style={{ background: `radial-gradient(circle at 100% 0%, ${p.accent}, ${p.bg} 70%)`, color: p.text }}
                >
                  <span className="h-4 w-4 rounded-full ring-1 ring-white/40" style={{ background: p.accent }} />
                  {p.name}
                </button>
              );
            })}
          </div>
          {/* معاينة */}
          <div
            className="mt-3 flex h-24 max-w-sm items-end justify-between overflow-hidden rounded-2xl p-4"
            style={{ background: `radial-gradient(circle at 90% 0%, ${form.accentColor}, ${form.bgColor} 65%)`, color: form.textColor }}
          >
            <span className="text-3xl font-black">{form.type === "percent" ? `−${form.value}%` : "توصيل مجاني"}</span>
            <span className="rounded-md px-2 py-1 font-mono text-sm font-bold" style={{ background: form.accentColor }}>
              01:24:10
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <button type="button" key={d.min} onClick={() => setDuration(d.min)} className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
              {d.label}
            </button>
          ))}
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold">المحلات ({form.stores.length})</p>
            <select
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs focus:border-black focus:outline-none"
              value={bulkVille}
              onChange={(e) => setBulkVille(e.target.value)}
            >
              <option value="">كل المدن</option>
              {cities.map((c) => (
                <option key={c.ville} value={c.ville}>
                  {c.ville} ({c.count})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkLoading}
              onClick={selectAll}
              className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {bulkLoading ? "…" : "⚡ اختيار كل المحلات (بلا PROMO)"}
            </button>
            {form.stores.length > 0 && (
              <button type="button" onClick={() => setForm({ ...form, stores: [] })} className="rounded-xl bg-gray-100 px-3 py-1.5 text-xs">
                مسح الكل
              </button>
            )}
          </div>
          <div className="mb-2 flex flex-wrap gap-2">
            {form.stores.map((s) => (
              <span
                key={s._id}
                title={withOffer[s._id] ? "عندو عرض تاعو — ما يدخلش في Flash Deal" : undefined}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs ${
                  withOffer[s._id] ? "bg-amber-100 text-amber-800 line-through" : "bg-black text-white"
                }`}
              >
                {s.nameEtabliss}
                {withOffer[s._id] && <span className="no-underline">· PROMO</span>}
                <button type="button" onClick={() => setForm({ ...form, stores: form.stores.filter((x) => x._id !== s._id) })}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          <input className={input} placeholder="ابحث عن محل…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {found.length > 0 && (
            <div className="mt-1 max-h-56 overflow-auto rounded-xl border border-gray-100">
              {found.slice(0, 20).map((s) => {
                const picked = form.stores.some((x) => x._id === s._id);
                const promo = withOffer[s._id] === true;
                return (
                  <button
                    type="button"
                    key={s._id}
                    disabled={picked || promo}
                    title={promo ? "عندو عرض تاعو — ما يمكنش يدخل في Flash Deal" : undefined}
                    onClick={() => setForm({ ...form, stores: [...form.stores, { _id: s._id, nameEtabliss: s.nameEtabliss, image: s.image }] })}
                    className="flex w-full items-center justify-between px-3 py-2 text-right text-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>{s.nameEtabliss}</span>
                    {promo && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        PROMO · ما يمكنش الإضافة
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button disabled={saving} className="rounded-xl bg-red-600 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {form.id ? "تحديث" : "إطلاق العرض ⚡"}
          </button>
          {form.id && (
            <button type="button" onClick={() => setForm(empty())} className="rounded-xl bg-gray-100 px-4 py-2.5 text-sm">
              إلغاء
            </button>
          )}
        </div>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {deals.map((d) => {
          const live = d.isActive && new Date(d.startAt).getTime() <= now && new Date(d.endAt).getTime() > now;
          return (
            <div key={d._id} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold">
                  {d.type === "percent" ? `−${d.value}%` : "🛵 توصيل مجاني"} · {d.title || "Flash Deal"}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${live ? "bg-red-600 text-white" : "bg-gray-100 text-gray-500"}`}>
                  {live ? `⏱ ${remaining(d.endAt, now)}` : !d.isActive ? "موقوف" : new Date(d.startAt).getTime() > now ? "مبرمج" : "منتهي"}
                </span>
              </div>
              <p className="mb-2 text-xs text-gray-500">
                {d.stores.map((s) => (withOffer[s._id] ? `${s.nameEtabliss} (PROMO ✕)` : s.nameEtabliss)).join("، ")} · حصة المحل{" "}
                {d.restaurantShare}%
              </p>
              <div className="flex gap-2 text-xs">
                <button onClick={() => edit(d)} className="rounded-lg bg-gray-100 px-3 py-1">تعديل</button>
                <button
                  onClick={async () => {
                    await call("/dash/setFlashDealStatus", { id: d._id, isActive: !d.isActive });
                    void load();
                  }}
                  className="rounded-lg bg-gray-100 px-3 py-1"
                >
                  {d.isActive ? "إيقاف" : "تفعيل"}
                </button>
                <button
                  onClick={async () => {
                    if (!confirm("حذف العرض؟")) return;
                    await call("/dash/deleteFlashDeal", { id: d._id });
                    void load();
                  }}
                  className="mr-auto rounded-lg bg-red-50 px-3 py-1 text-red-700"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

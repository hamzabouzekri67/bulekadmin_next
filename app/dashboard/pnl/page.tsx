"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Database, FileSpreadsheet, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { dashPost } from "@/lib/dashApi";

type Branch = { name: string; ordersPct: number; platformPct: number };
type Inputs = {
  dailyOrders: number;
  aov: number;
  commissionPct: number;
  smallOrderFees: number;
  workDays: number;
  cashback: number;
  coupons: number;
  discount: number;
  freeDeliveryPct: number;
  deliveryFee: number;
  deliveryPlatformPct: number;
  servers: number;
  ads: number;
  taxes: number;
  other: number;
  driverBonus: number;
  branches: Branch[];
  partnerBase: "topLine" | "profit";
};

const STORAGE_KEY = "bulek_pnl_v1";
const DEFAULTS: Inputs = {
  dailyOrders: 30,
  aov: 1500,
  commissionPct: 10,
  smallOrderFees: 0,
  workDays: 30,
  cashback: 0,
  coupons: 0,
  discount: 0,
  freeDeliveryPct: 0,
  deliveryFee: 200,
  deliveryPlatformPct: 50,
  servers: 0,
  ads: 0,
  taxes: 0,
  other: 0,
  driverBonus: 0,
  branches: [
    { name: "خنشلة (الرئيسي)", ordersPct: 100, platformPct: 100 },
    { name: "قسنطينة (شريك)", ordersPct: 0, platformPct: 30 },
  ],
  partnerBase: "topLine",
};

type RegionStats = {
  ville: string; orders: number; gmv: number; commission: number; serviceFees: number; deliveryFees: number;
  promoFoodApp: number; promoDeliveryApp: number; promoDeliveryStore: number; discountPlatform: number;
  campaignPlatform: number; cashbackApp: number; referralDelivery: number; driverBonus: number;
};
type PnlStats = { month: string; days: number; regions: RegionStats[]; driverRequest: { orders: number; discount: number } };
// المدخلات اليدوية اللي تتحفظ في قاعدة البيانات لكل شهر (web_backend service/pnl_sheet.ts)
type Manual = Pick<Inputs, "servers" | "ads" | "taxes" | "other" | "partnerBase" | "branches">;
const manualOf = (p: Inputs): Manual => ({ servers: p.servers, ads: p.ads, taxes: p.taxes, other: p.other, partnerBase: p.partnerBase, branches: p.branches });
const sumKey = (rs: RegionStats[], k: keyof Omit<RegionStats, "ville">) => rs.reduce((s, r) => s + (Number(r[k]) || 0), 0);
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

const fmt = (n: number) => `${Math.round(n).toLocaleString("ar-DZ")} دج`;
const pct = (n: number) => `${(Number.isFinite(n) ? n : 0).toFixed(1)}%`;
const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export default function PnlPage() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setInp({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {}
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(inp));
  }, [inp, loaded]);

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [real, setReal] = useState<PnlStats | null>(null);
  const [realErr, setRealErr] = useState("");
  const [realLoading, setRealLoading] = useState(false);

  // ===== حفظ المدخلات اليدوية في قاعدة البيانات (لكل شهر) =====
  const [dbMonth, setDbMonth] = useState<string | null>(null); // الشهر اللي تحمّلت مدخلاتو
  const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "error">("");
  const lastSaved = useRef("");

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    setDbMonth(null);
    (async () => {
      const res = await dashPost<Partial<Manual> | null>("/dash/pnlInputs", { month });
      if (cancelled) return;
      if (!res?.status) return setSaveState("error"); // ما نحفظوش باش ما نكتبوش فوق بيانات ما تحمّلتش
      const saved = res.result;
      const isCurrent = month === new Date().toISOString().slice(0, 7);
      setInp((p) => {
        let next = p;
        if (saved) {
          next = {
            ...p,
            servers: saved.servers ?? 0,
            ads: saved.ads ?? 0,
            taxes: saved.taxes ?? 0,
            other: saved.other ?? 0,
            partnerBase: saved.partnerBase ?? p.partnerBase,
            branches: saved.branches?.length ? saved.branches : p.branches,
          };
        } else if (!isCurrent) {
          next = { ...p, servers: 0, ads: 0, taxes: 0, other: 0 };
        }
        // الشهر الحالي بلا بيانات: القيم القديمة من المتصفح تتحفظ وحدها (نقل من localStorage)
        lastSaved.current = saved || !isCurrent ? JSON.stringify(manualOf(next)) : "";
        return next;
      });
      setDbMonth(month);
    })();
    return () => {
      cancelled = true;
    };
  }, [month, loaded]);

  const manualJson = JSON.stringify(manualOf(inp));
  useEffect(() => {
    if (dbMonth !== month || manualJson === lastSaved.current) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      const res = await dashPost("/dash/savePnlInputs", { month, ...JSON.parse(manualJson) });
      if (res?.status) {
        lastSaved.current = manualJson;
        setSaveState("saved");
      } else setSaveState("error");
    }, 800);
    return () => clearTimeout(t);
  }, [manualJson, dbMonth, month]);

  // ===== الإرسال لـ Google Sheet =====
  const [sync, setSync] = useState<{ loading: boolean; ok?: boolean; msg: string; url?: string }>({ loading: false, msg: "" });
  const syncSheet = async () => {
    setSync({ loading: true, msg: "" });
    const res = await dashPost<{ tab: string; url: string; bottomLine: number }>("/dash/pnlSheetSync", { month });
    if (res?.status && res.result) {
      setSync({ loading: false, ok: true, msg: `تبعثت ورقة «${res.result.tab}» · الربح الصافي ${fmt(res.result.bottomLine)}`, url: res.result.url });
    } else {
      setSync({ loading: false, ok: false, msg: res?.message || "فشل الإرسال للـ Sheet" });
    }
  };

  // جلب الأرقام الحقيقية للشهر وملء الحاسبة بها
  const loadReal = async () => {
    setRealLoading(true);
    setRealErr("");
    const res = await dashPost<PnlStats>("/dash/pnlStats", { month });
    setRealLoading(false);
    if (!res?.status || !res.result) return setRealErr("فشل جلب الأرقام (تأكد أن السيرفر محدَّث)");
    const st = res.result;
    setReal(st);
    const rs = st.regions;
    const orders = sumKey(rs, "orders");
    if (!orders) return setRealErr("لا توجد طلبات مسلَّمة في هذا الشهر");
    const gmv = sumKey(rs, "gmv");
    const dApp = sumKey(rs, "promoDeliveryApp");
    const dStore = sumKey(rs, "promoDeliveryStore");
    setInp((p) => ({
      ...p,
      workDays: st.days,
      dailyOrders: round(orders / st.days, 1),
      aov: Math.round(gmv / orders),
      commissionPct: gmv ? round((sumKey(rs, "commission") / gmv) * 100) : p.commissionPct,
      smallOrderFees: Math.round(sumKey(rs, "serviceFees")),
      cashback: Math.round(sumKey(rs, "cashbackApp")),
      coupons: Math.round(sumKey(rs, "promoFoodApp") + sumKey(rs, "referralDelivery") + st.driverRequest.discount),
      discount: Math.round(sumKey(rs, "discountPlatform") + sumKey(rs, "campaignPlatform")),
      freeDeliveryPct: dApp + dStore > 0 ? 100 : 0,
      deliveryFee: Math.round((dApp + dStore) / orders),
      deliveryPlatformPct: dApp + dStore > 0 ? round((dApp / (dApp + dStore)) * 100, 1) : p.deliveryPlatformPct,
      driverBonus: Math.round(sumKey(rs, "driverBonus")),
      branches: rs.map((r) => ({
        name: r.ville,
        ordersPct: round((r.orders / orders) * 100, 1),
        platformPct: p.branches.find((b) => b.name === r.ville)?.platformPct ?? 100,
      })),
    }));
  };

  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => setInp((p) => ({ ...p, [k]: v }));
  const setBranch = (i: number, patch: Partial<Branch>) =>
    setInp((p) => ({ ...p, branches: p.branches.map((b, j) => (j === i ? { ...b, ...patch } : b)) }));

  const r = useMemo(() => {
    const monthlyOrders = inp.dailyOrders * inp.workDays;
    const gmv = monthlyOrders * inp.aov;
    const commission = (gmv * inp.commissionPct) / 100;
    const topLine = commission + inp.smallOrderFees;
    const storesShare = gmv - commission;
    // التوصيل المجاني: (عدد الطلبات بتوصيل مجاني) × سعر التوصيل × حصة المنصة (الباقي يدفعه المحل)
    const freeDeliveryOrders = (monthlyOrders * inp.freeDeliveryPct) / 100;
    const freeDeliveryTotal = freeDeliveryOrders * inp.deliveryFee;
    const freeDeliveryPlatform = (freeDeliveryTotal * inp.deliveryPlatformPct) / 100;
    const freeDeliveryStore = freeDeliveryTotal - freeDeliveryPlatform;
    const discounts = inp.cashback + inp.coupons + inp.discount + freeDeliveryPlatform;
    const opex = inp.servers + inp.ads + inp.taxes + inp.other + inp.driverBonus;
    // أساس حصة الشريك: إيرادات المنصة، أو الربح بعد الخصومات والمصاريف (لا يُقسم إن كان خسارة)
    const base = inp.partnerBase === "profit" ? Math.max(0, topLine - discounts - opex) : topLine;
    const partnersShare = inp.branches.reduce(
      (s, b) => s + base * (b.ordersPct / 100) * (1 - b.platformPct / 100),
      0,
    );
    const netRevenue = topLine - partnersShare;
    const bottomLine = netRevenue - discounts - opex;
    const margin = topLine > 0 ? (bottomLine / topLine) * 100 : 0;
    const branchesPct = inp.branches.reduce((s, b) => s + b.ordersPct, 0);
    return { freeDeliveryOrders, freeDeliveryTotal, freeDeliveryPlatform, freeDeliveryStore, monthlyOrders, gmv, commission, topLine, storesShare, partnersShare, netRevenue, discounts, opex, bottomLine, margin, branchesPct };
  }, [inp]);

  const rows: [string, number, "in" | "out" | "total"][] = [
    ["إجمالي المبيعات (GMV)", r.gmv, "total"],
    [`العمولة (${inp.commissionPct}%)`, r.commission, "in"],
    ["رسوم الطلبات الصغيرة", inp.smallOrderFees, "in"],
    ["Top Line — إيرادات المنصة", r.topLine, "total"],
    ["حصة الشركاء (الفروع)", -r.partnersShare, "out"],
    ["صافي الإيراد بعد الشركاء", r.netRevenue, "total"],
    ["الكاش باك", -inp.cashback, "out"],
    ["الكوبونات الممولة", -inp.coupons, "out"],
    ["التخفيضات (Discount) الممولة من المنصة", -inp.discount, "out"],
    [`التوصيل المجاني — حصة المنصة (${inp.deliveryPlatformPct}%)`, -r.freeDeliveryPlatform, "out"],
    ["السيرفرات", -inp.servers, "out"],
    ["الإعلانات", -inp.ads, "out"],
    ["الضرائب", -inp.taxes, "out"],
    ["مصاريف أخرى", -inp.other, "out"],
    ["بونص السائقين", -inp.driverBonus, "out"],
    ["Bottom Line — صافي الربح", r.bottomLine, "total"],
  ];

  return (
    <div dir="rtl" className="p-4 md:p-6 space-y-6 bg-gray-50 min-h-screen">
      <style>{`
        @media print {
          @page { size: A4; margin: 10mm; }
          body * { visibility: hidden !important; }
          #pnl-print, #pnl-print * { visibility: visible !important; }
          #pnl-print { position: absolute; inset: 0; width: 100%; font-size: 10px; }
          #pnl-print .card, #pnl-print table, #pnl-print svg { break-inside: avoid; }
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
        .print-only { display: none; }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-black text-gray-900">تقرير الأرباح والخسائر P&amp;L</h1>
        <div className="flex gap-2">
          <button onClick={() => setInp(DEFAULTS)} className="flex items-center gap-2 px-4 py-2 rounded-xl border bg-white text-sm font-bold text-gray-600 hover:bg-gray-100">
            <RotateCcw size={16} /> إعادة الضبط
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e91818] text-white text-sm font-bold hover:bg-red-700">
            <Printer size={16} /> تحميل التقرير PDF
          </button>
        </div>
      </div>

      {/* ===== الأرقام الحقيقية ===== */}
      <div className="bg-white rounded-2xl border p-4 no-print">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-xs font-bold text-gray-600">الشهر</span>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="mt-1 block border rounded-lg px-3 py-2 text-sm" />
          </label>
          <button onClick={loadReal} disabled={realLoading} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-50">
            <Database size={16} /> {realLoading ? "جارٍ الجلب..." : "جلب الأرقام الحقيقية"}
          </button>
          <button
            onClick={syncSheet}
            disabled={sync.loading || saveState === "saving" || dbMonth !== month}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e91818] text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50"
          >
            <FileSpreadsheet size={16} /> {sync.loading ? "جارٍ الإرسال..." : "ابعث للـ Sheet"}
          </button>
          <p className="text-[11px] text-gray-500 flex-1 min-w-[220px]">
            يملأ الحاسبة من طلبات الطعام المسلَّمة في الشهر. السيرفرات والإعلانات والضرائب ونسب الشركاء يدوية وتتحفظ لكل شهر
            {saveState === "saving" && " · جارٍ الحفظ..."}
            {saveState === "saved" && " · ✓ محفوظ"}
            {saveState === "error" && " · ⚠️ فشل الحفظ"}
            . الـ Sheet يتبعث وحدو في اليوم 1 من كل شهر.
          </p>
        </div>
        {sync.msg && (
          <p className={`mt-2 text-xs font-bold ${sync.ok ? "text-green-700" : "text-red-600"}`}>
            {sync.msg}
            {sync.url && (
              <a href={sync.url} target="_blank" rel="noreferrer" className="mr-2 underline">
                حل الجدول
              </a>
            )}
          </p>
        )}
        {realErr && <p className="mt-2 text-xs font-bold text-red-600">{realErr}</p>}
        {real && !realErr && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 border-b">
                  {["المدينة", "طلبات", "المبيعات", "العمولة", "رسوم الخدمة", "كاش باك", "برومو", "تخفيض", "توصيل مجاني (المنصة)", "بونص سائقين"].map((h) => (
                    <th key={h} className="p-2 text-right whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {real.regions.map((r) => (
                  <tr key={r.ville} className="border-t">
                    <td className="p-2 font-bold">{r.ville}</td>
                    <td className="p-2">{r.orders}</td>
                    <td className="p-2">{fmt(r.gmv)}</td>
                    <td className="p-2">{fmt(r.commission)}</td>
                    <td className="p-2">{fmt(r.serviceFees)}</td>
                    <td className="p-2">{fmt(r.cashbackApp)}</td>
                    <td className="p-2">{fmt(r.promoFoodApp + r.referralDelivery)}</td>
                    <td className="p-2">{fmt(r.discountPlatform + r.campaignPlatform)}</td>
                    <td className="p-2">{fmt(r.promoDeliveryApp)}</td>
                    <td className="p-2">{fmt(r.driverBonus)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {real.driverRequest.orders > 0 && (
              <p className="mt-2 text-[11px] text-gray-600">
                «اطلب سائق»: {real.driverRequest.orders} طلب مكتمل، تخفيضات المنصة {fmt(real.driverRequest.discount)} (مضافة إلى الكوبونات).
              </p>
            )}
          </div>
        )}
      </div>

      {/* ===== المدخلات ===== */}
      <div className="grid gap-4 lg:grid-cols-2 no-print">
        <Section title="الإيرادات (Top Line)">
          <Field label="الطلبات اليومية" value={inp.dailyOrders} onChange={(v) => set("dailyOrders", v)} />
          <Field label="متوسط قيمة الطلب AOV (دج)" value={inp.aov} onChange={(v) => set("aov", v)} />
          <Field label="أيام العمل في الشهر" value={inp.workDays} onChange={(v) => set("workDays", Math.min(31, v))} />
          <div className="col-span-2">
            <label className="text-xs font-bold text-gray-600">نسبة العمولة: {inp.commissionPct}%</label>
            <div className="flex items-center gap-3">
              <input type="range" min={8} max={11} step={0.5} value={inp.commissionPct} onChange={(e) => set("commissionPct", num(e.target.value))} className="flex-1 accent-[#e91818]" />
              <input type="number" step={0.5} value={inp.commissionPct} onChange={(e) => set("commissionPct", Math.min(100, num(e.target.value)))} className="w-20 border rounded-lg px-2 py-1 text-sm" />
            </div>
          </div>
          <Field label="رسوم الطلبات الصغيرة / شهر (دج)" value={inp.smallOrderFees} onChange={(v) => set("smallOrderFees", v)} />
        </Section>

        <Section title="الخصومات والمصاريف الشهرية (دج)">
          <Field label="الكاش باك" value={inp.cashback} onChange={(v) => set("cashback", v)} />
          <Field label="الكوبونات الممولة من التطبيق" value={inp.coupons} onChange={(v) => set("coupons", v)} />
          <Field label="التخفيضات (Discount) من المنصة" value={inp.discount} onChange={(v) => set("discount", v)} />
          <div className="col-span-2 rounded-xl border border-dashed border-gray-300 p-3 grid grid-cols-3 gap-3">
            <div className="col-span-3 text-xs font-black text-gray-700">التوصيل المجاني (مقسّم مع المحل)</div>
            <Field label="% من الطلبات بتوصيل مجاني" value={inp.freeDeliveryPct} onChange={(v) => set("freeDeliveryPct", Math.min(100, v))} />
            <Field label="متوسط سعر التوصيل (دج)" value={inp.deliveryFee} onChange={(v) => set("deliveryFee", v)} />
            <Field label="% تدفعه المنصة" value={inp.deliveryPlatformPct} onChange={(v) => set("deliveryPlatformPct", Math.min(100, v))} />
            <div className="col-span-3 text-[11px] text-gray-600">
              {Math.round(r.freeDeliveryOrders)} طلب × {fmt(inp.deliveryFee)} = {fmt(r.freeDeliveryTotal)} — المنصة:{" "}
              <b className="text-red-600">{fmt(r.freeDeliveryPlatform)}</b> · المحل: {fmt(r.freeDeliveryStore)}
            </div>
          </div>
          <Field label="السيرفرات" value={inp.servers} onChange={(v) => set("servers", v)} />
          <Field label="الإعلانات" value={inp.ads} onChange={(v) => set("ads", v)} />
          <Field label="الضرائب" value={inp.taxes} onChange={(v) => set("taxes", v)} />
          <Field label="مصاريف أخرى" value={inp.other} onChange={(v) => set("other", v)} />
          <Field label="بونص السائقين" value={inp.driverBonus} onChange={(v) => set("driverBonus", v)} />
        </Section>

        <div className="lg:col-span-2 bg-white rounded-2xl border p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-black text-gray-800">تقاسم الأرباح مع الفروع</h2>
            <label className="flex items-center gap-2 text-xs font-bold text-gray-600">
              حصة الشريك تُحسب من:
              <select value={inp.partnerBase} onChange={(e) => set("partnerBase", e.target.value as Inputs["partnerBase"])} className="border rounded-lg px-2 py-1 bg-white">
                <option value="topLine">إيرادات المنصة (Top Line)</option>
                <option value="profit">الربح بعد الخصومات والمصاريف</option>
              </select>
            </label>
            <button onClick={() => set("branches", [...inp.branches, { name: "فرع جديد", ordersPct: 0, platformPct: 30 }])} className="flex items-center gap-1 text-xs font-bold text-[#e91818]">
              <Plus size={14} /> إضافة فرع
            </button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs">
                <th className="text-right p-2">الفرع</th>
                <th className="p-2">% من الطلبات</th>
                <th className="p-2">% للمنصة</th>
                <th className="p-2">% للشريك</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {inp.branches.map((b, i) => (
                <tr key={i} className="border-t">
                  <td className="p-2"><input value={b.name} onChange={(e) => setBranch(i, { name: e.target.value })} className="w-full border rounded-lg px-2 py-1" /></td>
                  <td className="p-2"><input type="number" value={b.ordersPct} onChange={(e) => setBranch(i, { ordersPct: Math.min(100, num(e.target.value)) })} className="w-20 border rounded-lg px-2 py-1" /></td>
                  <td className="p-2"><input type="number" value={b.platformPct} onChange={(e) => setBranch(i, { platformPct: Math.min(100, num(e.target.value)) })} className="w-20 border rounded-lg px-2 py-1" /></td>
                  <td className="p-2 text-center text-gray-600">{100 - b.platformPct}%</td>
                  <td className="p-2 text-center">
                    <button onClick={() => set("branches", inp.branches.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-600"><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {Math.abs(r.branchesPct - 100) > 0.01 && (
            <p className="mt-2 text-xs font-bold text-amber-600">⚠️ مجموع نسب الطلبات {r.branchesPct}% — يجب أن يساوي 100%.</p>
          )}
        </div>
      </div>

      {/* ===== التقرير (يُطبع) ===== */}
      <div id="pnl-print" dir="rtl" className="space-y-5">
        <div className="print-only border-b-2 border-[#e91818] pb-2 mb-2">
          <div className="flex justify-between items-end">
            <div className="text-xl font-black text-[#e91818]">Bulek Eats — تقرير الأرباح والخسائر</div>
            <div className="text-xs text-gray-600">{new Date().toLocaleDateString("ar-DZ")}</div>
          </div>
          <div className="text-[10px] text-gray-600 mt-1">
            {real ? `أرقام حقيقية: ${real.month} · ` : ""}حصة الشريك من {inp.partnerBase === "profit" ? "الربح" : "Top Line"} · {inp.dailyOrders} طلب/يوم × {inp.workDays} يوم · AOV {fmt(inp.aov)} · عمولة {inp.commissionPct}% ·{" "}
            {inp.branches.map((b) => `${b.name}: ${b.ordersPct}% من الطلبات، ${b.platformPct}% للمنصة`).join(" · ")}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card title="إجمالي المبيعات GMV" value={fmt(r.gmv)} sub={`سنوي: ${fmt(r.gmv * 12)}`} color="text-gray-900" />
          <Card title="Top Line" value={fmt(r.topLine)} sub={`سنوي: ${fmt(r.topLine * 12)}`} color="text-blue-700" />
          <Card title="المصاريف والخصومات" value={fmt(r.partnersShare + r.discounts + r.opex)} sub="تشمل حصة الشركاء" color="text-amber-700" />
          <Card
            title="Bottom Line — صافي الربح"
            value={fmt(r.bottomLine)}
            sub={`هامش صافي: ${pct(r.margin)} · سنوي: ${fmt(r.bottomLine * 12)}`}
            color={r.bottomLine >= 0 ? "text-green-700" : "text-red-700"}
          />
        </div>

        <div className="card bg-white rounded-2xl border p-4">
          <h2 className="font-black text-gray-800 mb-2">مسار المال شهرياً</h2>
          <Waterfall
            steps={[
              { label: "المبيعات GMV", value: r.gmv, kind: "total" },
              { label: "حصة المحلات", value: -r.storesShare, kind: "out" },
              { label: "رسوم صغيرة", value: inp.smallOrderFees, kind: "in" },
              { label: "Top Line", value: r.topLine, kind: "total" },
              { label: "الشركاء", value: -r.partnersShare, kind: "out" },
              { label: "كاش باك وكوبونات", value: -r.discounts, kind: "out" },
              { label: "المصاريف", value: -r.opex, kind: "out" },
              { label: "صافي الربح", value: r.bottomLine, kind: "total" },
            ]}
          />
        </div>

        <div className="card bg-white rounded-2xl border p-4">
          <h2 className="font-black text-gray-800 mb-2">قائمة الدخل</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs border-b">
                <th className="text-right p-2">البند</th>
                <th className="text-left p-2">شهري</th>
                <th className="text-left p-2">سنوي</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, v, kind]) => (
                <tr key={label} className={kind === "total" ? "bg-gray-50 font-black border-t" : "border-t"}>
                  <td className="p-2">{label}</td>
                  <td className={`p-2 text-left ${v < 0 ? "text-red-600" : ""}`} dir="ltr">{fmt(v)}</td>
                  <td className={`p-2 text-left ${v < 0 ? "text-red-600" : ""}`} dir="ltr">{fmt(v * 12)}</td>
                </tr>
              ))}
              <tr className="border-t font-black">
                <td className="p-2">هامش الربح الصافي (من Top Line)</td>
                <td className={`p-2 text-left ${r.margin < 0 ? "text-red-600" : "text-green-700"}`} colSpan={2}>{pct(r.margin)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border p-4">
      <h2 className="font-black text-gray-800 mb-3">{title}</h2>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-gray-600">{label}</span>
      <input type="number" min={0} value={value} onChange={(e) => onChange(num(e.target.value))} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-[#e91818]" />
    </label>
  );
}

function Card({ title, value, sub, color }: { title: string; value: string; sub: string; color: string }) {
  return (
    <div className="card bg-white rounded-2xl border p-4">
      <div className="text-xs font-bold text-gray-500">{title}</div>
      <div className={`text-xl font-black mt-1 ${color}`}>{value}</div>
      <div className="text-[11px] text-gray-500 mt-1">{sub}</div>
    </div>
  );
}

type Step = { label: string; value: number; kind: "total" | "in" | "out" };

function Waterfall({ steps }: { steps: Step[] }) {
  const W = 760, H = 260, padT = 24, padB = 44;
  // حساب المستويات: الأعمدة الإجمالية تبدأ من الصفر، والباقي يتحرك من المستوى الحالي
  let level = 0;
  const bars = steps.map((s) => {
    let from: number, to: number;
    if (s.kind === "total") { from = 0; to = s.value; level = s.value; }
    else { from = level; to = level + s.value; level = to; }
    return { ...s, from, to };
  });
  const max = Math.max(1, ...bars.map((b) => Math.max(b.from, b.to)));
  const min = Math.min(0, ...bars.map((b) => Math.min(b.from, b.to)));
  const y = (v: number) => padT + ((max - v) / (max - min)) * (H - padT - padB);
  const slot = W / bars.length;
  const bw = slot * 0.6;
  const colorOf = (b: Step) => (b.kind === "total" ? (b.value >= 0 ? "#1f2937" : "#dc2626") : b.kind === "in" ? "#16a34a" : "#e91818");
  const short = (n: number) => {
    const a = Math.abs(n);
    const s = a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(0)}K` : `${Math.round(a)}`;
    return (n < 0 ? "−" : "") + s;
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" style={{ direction: "ltr" }}>
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#d1d5db" />
      {bars.map((b, i) => {
        // RTL: الخطوة الأولى على اليمين
        const x = W - (i + 1) * slot + (slot - bw) / 2;
        const top = y(Math.max(b.from, b.to));
        const h = Math.max(1, Math.abs(y(b.from) - y(b.to)));
        return (
          <g key={i}>
            <rect x={x} y={top} width={bw} height={h} rx={4} fill={colorOf(b)} />
            <text x={x + bw / 2} y={top - 6} textAnchor="middle" fontSize={11} fontWeight={700} fill="#374151">{short(b.value)}</text>
            <text x={x + bw / 2} y={H - 22} textAnchor="middle" fontSize={11} fill="#4b5563" style={{ direction: "rtl" }}>{b.label}</text>
            {i < bars.length - 1 && (
              <line x1={x} x2={x - (slot - bw)} y1={y(b.to)} y2={y(b.to)} stroke="#9ca3af" strokeDasharray="3 3" />
            )}
          </g>
        );
      })}
    </svg>
  );
}

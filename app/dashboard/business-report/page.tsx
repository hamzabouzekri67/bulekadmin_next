"use client";

import { useCallback, useEffect, useState } from "react";
import { CopyPlus, FileSpreadsheet, Plus, Printer, RefreshCw, Save, Trash2 } from "lucide-react";
import { dashPost } from "@/lib/dashApi";

/** تقرير «بيانات المشروع» — Business information (EN/AR). كل الأرقام من web_backend /dash/businessReport */

type MonthInputs = { salaries: number; servers: number; marketing: number; other: number };
/** شريك ولاية: pct% من ربح ولايتو (إيرادات − تمويل الطلبات − دعم السائقين) · مستثمر: pct% من صافي ربح التطبيق كامل */
type Partner = { name: string; scope?: "city" | "app"; ville: string; pct: number; from?: string };
type Inputs = {
  launchDate?: string | null;
  capitalAmount?: number;
  capitalCurrency?: string;
  commissionNote?: string;
  population?: Record<string, number>;
  months?: Record<string, MonthInputs>;
  partners?: Partner[];
};
type MonthRow = {
  month: string; partial: boolean; inPeriod: boolean; orders: number; buyers: number; foodSales: number; platformRevenue: number;
  marketingOrders: number; marketingRewards: number; marketingManual: number; marketing: number;
  promoSpend?: number;
  driverIncentives: number; compensation: number; operatingOpex: number;
  opex: number; opexEntered: boolean; netProfit: number;
  /** لكل نوع: من القائمة المفصّلة ولا المكتوب باليد (ما يتجمعوش) */
  opexSource?: Record<keyof MonthInputs, { source: "list" | "manual"; list: number; manual: number; ignoredManual: number }>;
  clipped?: boolean;
  partnersShare: number; netProfitBeforePartners: number;
  cities?: CityRow[];
  partnersBy: (Partner & { share: number; base: number; cityRevenue?: number; cityCosts?: number; cityProfit?: number })[];
  driverSupportByVille: Record<string, { boost: number; bonus: number; rewards: number; total: number; orders: number }>;
};
/** ربح ولاية في شهر: إيرادات المنصة − تمويل الطلبات − دعم السائقين */
type CityRow = {
  ville: string; orders: number; foodSales: number; revenue: number; incentives: number; driverSupport: number; profit: number;
  partners: { name: string; pct: number; share: number }[];
};
type PeriodKey = "30d" | "1m" | "3m" | "6m" | "12m" | "60m" | "all" | "custom";
const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: "30d", label: "آخر 30 يوماً" },
  { key: "1m", label: "آخر شهر" },
  { key: "3m", label: "3 أشهر" },
  { key: "6m", label: "6 أشهر" },
  { key: "12m", label: "سنة" },
  { key: "60m", label: "5 سنوات" },
  { key: "all", label: "منذ الإطلاق" },
  { key: "custom", label: "من … حتى …" },
];

/** مصروف مفصّل (web_backend business_expenses) */
type Expense = {
  id: string; day: string; label: string; category: keyof MonthInputs; amount: number;
  currency: string; fxRate: number; amountDzd: number; note: string; voided: boolean;
};
const EXPENSE_CATS: { key: keyof MonthInputs; label: string }[] = [
  { key: "salaries", label: "الأجور" },
  { key: "servers", label: "السيرفرات" },
  { key: "marketing", label: "تسويق مدفوع" },
  { key: "other", label: "أخرى" },
];
const EXPENSE_ERR: Record<string, string> = {
  BAD_DAY: "التاريخ ماشي صحيح", BAD_LABEL: "اكتب على واش", BAD_CATEGORY: "اختار النوع",
  BAD_AMOUNT: "المبلغ لازم أكبر من 0", BAD_FX: "اكتب سعر الصرف", NOT_FOUND: "ما لقيناهش ولا ملغى من قبل",
};
const algiersToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Algiers" });
type Profit = {
  months: string[]; platformRevenue: number;
  marketing: { orders: number; rewards: number; drivers: number; compensation: number; manual: number; total: number };
  driverIncentives: number; compensation: number;
  opex: MonthInputs; opexTotal: number; operatingTotal: number; operatingMonthlyAvg: number;
  opexMonthlyAvg: number; marketingMonthlyAvg: number; netProfit: number; netProfitMonthlyAvg: number; missingOpexMonths: string[];
  partnersShare: number; netProfitBeforePartners: number;
};
type PromoKind = "auto" | "manual" | "affiliate";
const PROMO_KIND: Record<PromoKind, string> = { auto: "تلقائي", manual: "يكتبو الزبون", affiliate: "مؤثر" };
type PromoSpend = {
  total: number; appFood: number; appDelivery: number; storeTotal: number; orders: number;
  avgPerOrder: number; pctOfRevenue: number;
  byKind?: { kind: PromoKind; total: number; orders: number; avgPerOrder: number }[];
  codes: { code: string; kind?: PromoKind; orders: number; buyers: number; appFood: number; appDelivery: number; appTotal: number; storeTotal: number }[];
};
type Report = {
  generatedAt: string;
  period: { key: PeriodKey; from: string; to: string; days: number; months: string[]; monthsExact: boolean };
  currentMonth: string;
  inputs: Inputs;
  operations: {
    launch: { month: string | null; computed: string | null; firstOrderAt: string | null; manual: boolean };
    avgOrdersPerDay: number;
    orders: number;
    bestDay: { date: string; count: number } | null;
    uniqueBuyers: { period: number; monthlyAvg: number | null };
    repeatRate: { buyers: number; repeatBuyers: number; pct: number };
    retention30: { cohort: number; returned: number; pct: number };
    newSignups?: { signups: number; anyOrder: number; ordered: number; pctOrdered: number; byDay: { day: string; signups: number; anyOrder: number; ordered: number }[] };
    activeStores: number;
    activeDrivers: number;
    regions: {
      ville: string; orders: number; stores: number; buyers: number; drivers: number;
      foodSales: number; platformRevenue: number; population: number | null;
      driverSupport: { boost: number; bonus: number; rewards: number; total: number; perOrder: number };
    }[];
  };
  financial: {
    avgFoodBasket: number;
    foodSales: number;
    commission: {
      effectivePct: number; avgPerOrder: number; serviceFeeAvg: number; platformDeliveryFeeAvg: number;
      rates: { ratePct: number | null; orders: number; stores: number; effectivePct: number }[];
      note: string;
    };
    promoCodes?: PromoSpend;
    avgCustomerDelivery: number;
    freeDeliveryPct: number;
    driverPay: { avgNet: number; avgGross: number };
    profit: Profit;
    capital: { amount: number | null; currency: string };
  };
  monthly: MonthRow[];
};

const da = (n: number) => `${Math.round(n).toLocaleString("fr-DZ")} DA`;
const int = (n: number) => Math.round(n).toLocaleString("fr-DZ");
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-DZ", { timeZone: "Africa/Algiers" });
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_AR = ["جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monthLabel = (k: string | null) => {
  if (!k) return "—";
  const [y, m] = k.split("-").map(Number);
  return `${MONTHS_FR[m - 1]} ${y} / ${MONTHS_AR[m - 1]} ${y}`;
};
const EMPTY_MONTH: MonthInputs = { salaries: 0, servers: 0, marketing: 0, other: 0 };

export default function BusinessReportPage() {
  const [rep, setRep] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [inp, setInp] = useState<Inputs>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [period, setPeriod] = useState<PeriodKey>("30d");
  // «من … حتى …» (يوم «حتى» داخل)، بتوقيت الجزائر
  const [range, setRange] = useState({ from: "2026-12-23", to: algiersToday() });
  const [expList, setExpList] = useState<Expense[]>([]);
  const [expForm, setExpForm] = useState({ day: algiersToday(), label: "", category: "servers" as keyof MonthInputs, amount: "", currency: "DZD", fxRate: "", note: "" });
  const [expMsg, setExpMsg] = useState("");
  // نسخة التقرير في Google Sheet (web_backend service/pnl_sheet.ts)
  const [sheetMonth, setSheetMonth] = useState("");
  const [sync, setSync] = useState<{ loading: boolean; ok?: boolean; msg: string; url?: string }>({ loading: false, msg: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    const res = await dashPost<Report>(
      "/dash/businessReport",
      period === "custom" ? { period, from: range.from, to: range.to } : { period },
    );
    setLoading(false);
    if (!res?.status || !res.result) return setErr("فشل جلب التقرير (تأكد أن web_backend محدَّث وأنك سوبر أدمين)");
    setRep(res.result);
    setInp(res.result.inputs ?? {});
  }, [period, range.from, range.to]);

  const loadExpenses = useCallback(async () => {
    const res = await dashPost<Expense[]>("/dash/businessExpenses", { includeVoided: true });
    if (res?.status && Array.isArray(res.result)) setExpList(res.result);
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const addExpense = async () => {
    setExpMsg("");
    const res = await dashPost<Expense>("/dash/addBusinessExpense", {
      ...expForm,
      amount: Number(expForm.amount),
      fxRate: expForm.currency === "DZD" ? 1 : Number(expForm.fxRate),
    });
    if (!res?.status) return setExpMsg(EXPENSE_ERR[(res as { code?: string } | null)?.code ?? ""] ?? "ما تزادش");
    setExpForm((f) => ({ ...f, label: "", amount: "", note: "" }));
    setExpMsg("تزاد ✅ — جارٍ إعادة الحساب");
    await Promise.all([loadExpenses(), load()]);
    setExpMsg("تزاد ✅");
  };

  const voidExpense = async (x: Expense) => {
    if (!window.confirm(`تلغي «${x.label}» (${int(x.amountDzd)} دج)؟ يبقى في القائمة ملغى وما يتحسبش.`)) return;
    const res = await dashPost("/dash/voidBusinessExpense", { id: x.id });
    if (!res?.status) return setExpMsg(EXPENSE_ERR[(res as { code?: string } | null)?.code ?? ""] ?? "ما تلغاش");
    await Promise.all([loadExpenses(), load()]);
  };

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    setSaved("");
    const res = await dashPost<Inputs>("/dash/businessReportInputs", inp);
    setSaving(false);
    if (!res?.status) return setSaved("فشل الحفظ");
    setSaved("تم الحفظ — جارٍ إعادة الحساب");
    await load();
    setSaved("تم الحفظ · الـ Sheet يتحدّث وحدو");
  };

  const syncSheet = async () => {
    const month = sheetMonth || rep?.monthly[rep.monthly.length - 1]?.month;
    if (!month) return;
    setSync({ loading: true, msg: "" });
    const res = await dashPost<{ tabs: string[]; netProfit: number | null; url: string }>("/dash/pnlSheetSync", { month });
    if (res?.status && res.result) {
      const np = res.result.netProfit;
      setSync({ loading: false, ok: true, msg: `تبعث: ${res.result.tabs.join(" + ")}${np != null ? ` · صافي الربح ${int(np)} دج` : ""}`, url: res.result.url });
    } else {
      setSync({ loading: false, ok: false, msg: res?.message || "فشل الإرسال للـ Sheet" });
    }
  };

  const setMonth = (k: string, patch: Partial<MonthInputs>) =>
    setInp((p) => ({ ...p, months: { ...(p.months ?? {}), [k]: { ...EMPTY_MONTH, ...(p.months?.[k] ?? {}), ...patch } } }));

  if (!rep) {
    return (
      <div dir="rtl" className="p-6">
        {err ? <p className="text-red-600 font-bold">{err}</p> : <p className="text-gray-500">جارٍ الحساب...</p>}
      </div>
    );
  }

  const o = rep.operations;
  const f = rep.financial;
  const pf = f.profit;
  const P = rep.period;
  const w = `${day(P.from)} → ${day(new Date(new Date(P.to).getTime() - 1).toISOString())}`;
  const pLabel = P.key === "custom" ? "من … حتى …" : PERIOD_OPTIONS.find((x) => x.key === P.key)?.label ?? P.key;
  const multiMonth = pf.months.length > 1;
  const monthsTxt = multiMonth ? `${pf.months[0]} → ${pf.months[pf.months.length - 1]} (${pf.months.length} شهراً)` : pf.months[0] ?? "—";
  const missingOpex = pf.missingOpexMonths.length > 0;
  const missingTxt = missingOpex
    ? `مصاريف غير مُدخلة لـ ${pf.missingOpexMonths.length} من ${pf.months.length} شهر`
    : "";

  const opsRows: Row[] = [
    {
      n: 1, en: "Launch date (month and year)", ar: "تاريخ الإطلاق (الشهر والسنة)",
      value: monthLabel(o.launch.month),
      hint: o.launch.manual
        ? `أُدخل يدوياً · أول طلب مكتمل: ${o.launch.firstOrderAt ? day(o.launch.firstOrderAt) : "—"}`
        : `أول طلب طعام مكتمل: ${o.launch.firstOrderAt ? day(o.launch.firstOrderAt) : "—"}`,
    },
    {
      n: 2, en: "Average completed orders per day", ar: "متوسط عدد الطلبات المكتملة يومياً",
      value: `${o.avgOrdersPerDay.toLocaleString("fr-DZ")}`,
      hint: `${int(o.orders)} طلب ÷ ${int(P.days)} يوماً (${w})`,
    },
    {
      n: 3, en: "Highest completed orders in one day (date and count)", ar: "أعلى عدد طلبات مكتملة في يوم واحد (التاريخ والعدد)",
      value: o.bestDay ? `${o.bestDay.count} — ${o.bestDay.date}` : "—",
      hint: "داخل الفترة، حسب يوم التسليم بتوقيت الجزائر",
    },
    {
      n: 4, en: "Unique purchasing customers", ar: "عدد العملاء الفريدين الذين أتمّوا طلباً",
      value: o.uniqueBuyers.monthlyAvg != null && multiMonth ? `${int(o.uniqueBuyers.monthlyAvg)} / شهر` : int(o.uniqueBuyers.period),
      hint:
        o.uniqueBuyers.monthlyAvg != null && multiMonth
          ? `متوسط العملاء الفريدين في كل شهر · مجموع العملاء المختلفين في كامل الفترة: ${int(o.uniqueBuyers.period)}`
          : `عملاء مختلفون أتمّوا طلباً في الفترة (${w})`,
    },
    {
      n: 5, en: "Repeat order rate / 30-day retention", ar: "نسبة تكرار الطلب / عودة العملاء خلال 30 يوماً",
      value: `${o.repeatRate.pct}% / ${o.retention30.pct}%`,
      hint: `تكرار: ${int(o.repeatRate.repeatBuyers)} من ${int(o.repeatRate.buyers)} عميل طلبوا مرتين أو أكثر في الفترة · عودة: ${int(o.retention30.returned)} من ${int(o.retention30.cohort)} عميل طلبوا مجدداً في آخر 30 يوماً من الفترة`,
    },
    {
      n: 6, en: "Active restaurant partners (≥1 completed order)", ar: "عدد المطاعم الشريكة النشطة",
      value: int(o.activeStores), hint: "محلات بطلب طعام مكتمل واحد على الأقل في الفترة",
    },
    {
      n: 7, en: "Active delivery drivers (≥1 delivery)", ar: "عدد عمال التوصيل النشطين",
      value: int(o.activeDrivers), hint: "توصيل مكتمل واحد على الأقل في الفترة (طعام، طرود، «اطلب سائق»)",
    },
    {
      n: 8, en: "Current coverage areas and estimated population served", ar: "مناطق التغطية الحالية والتعداد السكاني التقديري",
      value: `${o.regions.length} ${o.regions.length === 1 ? "مدينة" : "مدن"}`,
      hint: o.regions
        .map((r) => `${r.ville}${r.population ? ` (${int(r.population)} نسمة)` : " (التعداد غير مُدخل)"}`)
        .join(" · "),
    },
  ];

  const finRows: Row[] = [
    {
      n: 9, en: "Average food basket value (DA, excluding delivery fee)", ar: "متوسط قيمة الطعام في الطلب (دج، دون رسوم التوصيل)",
      value: da(f.avgFoodBasket), hint: `سعر الطعام قبل تخفيضات البرومو · مبيعات الطعام في الفترة: ${da(f.foodSales)}`,
    },
    {
      n: 10, en: "Restaurant commission (%) or pricing structure", ar: "نسبة عمولة المطاعم (%) أو طريقة احتسابها",
      value: `${f.commission.effectivePct}%`,
      hint:
        `النسبة الفعلية = مجموع العمولات ÷ مبيعات الطعام · ` +
        f.commission.rates.map((r) => `${r.ratePct == null ? "؟" : r.ratePct + "%"}: ${int(r.stores)} محل، ${int(r.orders)} طلب`).join(" · ") +
        ` · + رسوم خدمة على الزبون ${da(f.commission.serviceFeeAvg)}/طلب + ${da(f.commission.platformDeliveryFeeAvg)}/طلب من أجرة التوصيل` +
        (f.commission.note ? ` · ${f.commission.note}` : ""),
    },
    {
      n: 11, en: "Average delivery fee paid by customer (DA)", ar: "متوسط رسوم التوصيل التي يدفعها العميل (دج)",
      value: da(f.avgCustomerDelivery), hint: `بعد التوصيل المجاني والبرومو · ${f.freeDeliveryPct}% من الطلبات بتوصيل مجاني`,
    },
    {
      n: 12, en: "Average driver payment per completed order (DA)", ar: "متوسط المبلغ المدفوع لعامل التوصيل لكل طلب مكتمل (دج)",
      value: da(f.driverPay.avgNet), hint: `سعر التوصيل ${da(f.driverPay.avgGross)} − حصة المنصة + البونص المدفوع`,
    },
    {
      n: 13, en: "Total monthly operating expenses (DA, incl. salaries and marketing)", ar: "إجمالي المصاريف التشغيلية الشهرية",
      value: multiMonth ? `${da(pf.operatingMonthlyAvg)} / شهر` : da(pf.operatingTotal),
      hint:
        `${monthsTxt}${multiMonth ? ` · المجموع ${da(pf.operatingTotal)}` : ""}: أجور ${da(pf.opex.salaries)} · سيرفرات ${da(pf.opex.servers)} · أخرى ${da(pf.opex.other)}` +
        ` · تسويق ودعم المنصة ${da(pf.marketing.total)}` +
        (missingOpex ? ` · ⚠️ ${missingTxt}` : ""),
      warn: missingOpex,
    },
    {
      n: 14, en: "Total capital invested to date (amount and currency)", ar: "إجمالي رأس المال المستثمر حتى الآن",
      value: f.capital.amount ? `${int(f.capital.amount)} ${f.capital.currency}` : "غير مُدخل",
      hint: "يُدخل يدوياً أسفل الصفحة", warn: !f.capital.amount,
    },
    {
      n: 15, en: "Monthly net profit or loss (DA)", ar: "صافي الربح أو الخسارة الشهرية",
      value: multiMonth ? `${da(pf.netProfitMonthlyAvg)} / شهر` : da(pf.netProfit),
      hint:
        `${monthsTxt}: إيرادات ${da(pf.platformRevenue)} − تسويق ودعم المنصة ${da(pf.marketing.total)} − أجور وسيرفرات وأخرى ${da(pf.opexTotal - pf.opex.marketing)}${pf.partnersShare ? ` − حصة الشركاء ${da(pf.partnersShare)}` : ""} = ${da(pf.netProfit)}` +
        (missingOpex ? ` · ⚠️ ${missingTxt}، الربح أعلى من الحقيقي` : ""),
      tone: pf.netProfit >= 0 ? "pos" : "neg", warn: missingOpex,
    },
    {
      n: 16, en: "Monthly marketing spend (DA)", ar: "الإنفاق الشهري على التسويق (دج)",
      value: multiMonth ? `${da(pf.marketingMonthlyAvg)} / شهر` : da(pf.marketing.total),
      hint:
        `${monthsTxt}${multiMonth ? ` · المجموع ${da(pf.marketing.total)}` : ""}: تمويل الطلبات من المنصة (برومو، توصيل مجاني، عروض، كاش باك — دون تخفيض المحل) ${da(pf.marketing.orders)}` +
        ` · حوافز السائقين (بونص، Boost، تحديات) ${da(pf.marketing.drivers)} · مكافآت الدعوة والولاء وعمولات المؤثرين ${da(pf.marketing.rewards)}` +
        ` · تعويضات الزبائن ${da(pf.marketing.compensation)} · تسويق مُدخل (إعلانات...) ${da(pf.marketing.manual)}`,
    },
    ...(f.promoCodes ? [{
      n: 17, en: "Promo code spend (DA, platform share)", ar: "المصروف على أكواد البرومو (دج، حصة المنصة)",
      value: da(f.promoCodes.total),
      hint:
        `${w}: ${int(f.promoCodes.orders)} طلب بكود · أكل ${da(f.promoCodes.appFood)} + توصيل ${da(f.promoCodes.appDelivery)}` +
        ` · ${da(f.promoCodes.avgPerOrder)}/طلب · ${f.promoCodes.pctOfRevenue}% من إيرادات المنصة` +
        (f.promoCodes.storeTotal ? ` · حصة المحلات (ماشي علينا) ${da(f.promoCodes.storeTotal)}` : "") +
        (f.promoCodes.byKind ?? []).filter((k) => k.orders > 0).map((k) => ` · ${PROMO_KIND[k.kind]}: ${da(k.total)} (${int(k.orders)} طلب)`).join("") +
        ` · داخل في «تمويل الطلبات» تاع التسويق`,
    } as Row] : []),
  ];

  const cities = Array.from(new Set([...o.regions.map((r) => r.ville), ...Object.keys(inp.population ?? {})]));

  return (
    <div className="p-4 md:p-6 space-y-6 bg-gray-50 min-h-screen">
      <style>{`
        @media print {
          @page { size: A4; margin: 10mm; }
          body * { visibility: hidden !important; }
          #biz-print, #biz-print * { visibility: visible !important; }
          #biz-print { position: absolute; inset: 0; width: 100%; font-size: 10px; }
          #biz-print table { break-inside: auto; } #biz-print tr { break-inside: avoid; }
          .no-print { display: none !important; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div dir="rtl" className="flex flex-wrap items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-black text-gray-900">بيانات المشروع — Business information</h1>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="flex items-center gap-2 px-4 py-2 rounded-xl border bg-white text-sm font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> إعادة الحساب
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e91818] text-white text-sm font-bold hover:bg-red-700">
            <Printer size={16} /> PDF
          </button>
        </div>
      </div>
      <div dir="rtl" className="flex flex-wrap items-center gap-2 no-print">
        <span className="text-xs font-bold text-gray-600">الفترة:</span>
        {PERIOD_OPTIONS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            disabled={loading}
            className={`px-3 py-1.5 rounded-full text-sm font-bold border disabled:opacity-50 ${
              period === p.key ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {p.label}
          </button>
        ))}
        {period === "custom" && (
          <span className="flex items-center gap-1 text-sm">
            <label className="text-xs font-bold text-gray-600">من</label>
            <input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))} className="border rounded-lg px-2 py-1" />
            <label className="text-xs font-bold text-gray-600">حتى</label>
            <input type="date" value={range.to} min={range.from} max={algiersToday()} onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))} className="border rounded-lg px-2 py-1" />
          </span>
        )}
      </div>
      {err && <p dir="rtl" className="text-sm font-bold text-red-600 no-print">{err}</p>}

      <div id="biz-print" className="space-y-5">
        <div className="rounded-xl bg-white border px-4 py-2 text-sm" dir="rtl">
          <b>الفترة: {pLabel}</b> — {w} ({int(P.days)} يوماً)
          {P.key !== "30d" && P.key !== "all" && P.key !== "custom" && " · أشهر كاملة"}
          {P.key === "custom" && " · الدخل والمصاريف المفصّلة بالتاريخ بالضبط · المصاريف المكتوبة باليد تتحسب على الشهر كامل"}
          {P.key === "30d" && ` · المصاريف والربح: آخر شهر كامل (${pf.months[0]})`}
          {P.key === "all" && " · يشمل الشهر الجاري"}
          <div className="text-[11px] text-gray-500">
            حُسب في {new Date(rep.generatedAt).toLocaleString("fr-DZ", { timeZone: "Africa/Algiers" })} بتوقيت الجزائر · طلبات الطعام المكتملة فقط، دون المرتجعة · كل طلبية في يوم وشهر الطلب (وقت الطلب، ماشي وقت الإكمال)
          </div>
        </div>

        <ProfitStatement pf={pf} monthsTxt={monthsTxt} multiMonth={multiMonth} missingTxt={missingOpex ? missingTxt : ""} />

        <QTable title="Operations" titleAr="العمليات" rows={opsRows} />

        {o.regions.length > 0 && (
          <div className="bg-white rounded-2xl border p-4" dir="rtl">
            <h3 className="font-black text-gray-800 mb-2 text-sm">8 · تفصيل مناطق التغطية ({pLabel})</h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 border-b">
                  {["الولاية", "طلبات", "% من الطلبات", "محلات نشطة", "عملاء", "مبيعات الطعام", "إيرادات المنصة", "التعداد التقديري"].map((h) => (
                    <th key={h} className="p-2 text-right whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {o.regions.map((r) => (
                  <tr key={r.ville} className="border-t">
                    <td className="p-2 font-bold">{r.ville}</td>
                    <td className="p-2">{int(r.orders)}</td>
                    <td className="p-2">{o.orders ? ((r.orders * 100) / o.orders).toFixed(1) : 0}%</td>
                    <td className="p-2">{int(r.stores)}</td>
                    <td className="p-2">{int(r.buyers)}</td>
                    <td className="p-2">{da(r.foodSales)}</td>
                    <td className="p-2">{da(r.platformRevenue)}</td>
                    <td className="p-2">{r.population ? int(r.population) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <QTable title="Financial information" titleAr="البيانات المالية" rows={finRows} />

        {o.newSignups && (
          <div className="bg-white rounded-2xl border p-4 overflow-x-auto">
            <h2 className="font-black text-gray-800 mb-1 flex justify-between">
              <span>New sign-ups &amp; how many ordered ({pLabel})</span><span dir="rtl">زبائن جداد وشحال منهم طلبو</span>
            </h2>
            <p className="text-xs text-gray-500 mb-3" dir="rtl">
              تسجّلو في الفترة: <b>{int(o.newSignups.signups)}</b> · دارو طلبية (أي حالة): <b>{int(o.newSignups.anyOrder)}</b> ·
              طلبية توصّلت: <b className="text-red-600">{int(o.newSignups.ordered)}</b> ({o.newSignups.pctOrdered}%) — الطلبيات محسوبة في أي وقت من بعد التسجيل، بلا حدّ أيام كيما Meta
            </p>
            {o.newSignups.byDay.length > 0 && (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-600 border-b">
                    {["النهار", "تسجّلو", "دارو طلبية", "توصّلت", "%"].map((h) => (
                      <th key={h} className="p-2 text-right whitespace-nowrap" dir="rtl">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...o.newSignups.byDay].reverse().map((d) => (
                    <tr key={d.day} className="border-t">
                      <td className="p-2 font-bold">{d.day}</td>
                      <td className="p-2">{int(d.signups)}</td>
                      <td className="p-2">{int(d.anyOrder)}</td>
                      <td className="p-2 font-bold text-red-600">{int(d.ordered)}</td>
                      <td className="p-2">{d.signups ? Math.round((d.ordered * 1000) / d.signups) / 10 : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {f.promoCodes && f.promoCodes.codes.length > 0 && (
          <div className="bg-white rounded-2xl border p-4 overflow-x-auto">
            <h2 className="font-black text-gray-800 mb-3 flex justify-between">
              <span>Promo code spend by code ({pLabel})</span><span dir="rtl">المصروف على كل كود برومو</span>
            </h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-600 border-b">
                  {["الكود", "النوع", "الطلبات", "الزبائن", "أكل (المنصة)", "توصيل (المنصة)", "المجموع على المنصة", "حصة المحل", "لكل طلب"].map((h) => (
                    <th key={h} className="p-2 text-right whitespace-nowrap" dir="rtl">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {f.promoCodes.codes.map((c) => (
                  <tr key={c.code} className="border-t">
                    <td className="p-2 font-bold">{c.code}</td>
                    <td className="p-2">{c.kind ? PROMO_KIND[c.kind] : "—"}</td>
                    <td className="p-2">{int(c.orders)}</td>
                    <td className="p-2">{int(c.buyers)}</td>
                    <td className="p-2">{int(c.appFood)}</td>
                    <td className="p-2">{int(c.appDelivery)}</td>
                    <td className="p-2 font-bold text-red-600">{int(c.appTotal)}</td>
                    <td className="p-2 text-gray-500">{int(c.storeTotal)}</td>
                    <td className="p-2">{c.orders ? int(c.appTotal / c.orders) : "—"}</td>
                  </tr>
                ))}
                <tr className="border-t-2 font-black bg-gray-50">
                  <td className="p-2">المجموع</td>
                  <td className="p-2 text-gray-400">—</td>
                  <td className="p-2">{int(f.promoCodes.orders)}</td>
                  <td className="p-2 text-gray-400">—</td>
                  <td className="p-2">{int(f.promoCodes.appFood)}</td>
                  <td className="p-2">{int(f.promoCodes.appDelivery)}</td>
                  <td className="p-2 text-red-600">{int(f.promoCodes.total)}</td>
                  <td className="p-2 text-gray-500">{int(f.promoCodes.storeTotal)}</td>
                  <td className="p-2">{int(f.promoCodes.avgPerOrder)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {o.regions.length > 0 && <DriverSupportByRegion regions={o.regions} pLabel={pLabel} />}

        <DriverSupportMonthly monthly={rep.monthly} periodKey={P.key} />
        <CityProfitMonthly monthly={rep.monthly} />

        <div className="bg-white rounded-2xl border p-4 overflow-x-auto">
          <h2 className="font-black text-gray-800 mb-3 flex justify-between">
            <span>Monthly figures since launch</span><span dir="rtl">البيانات الشهرية منذ الإطلاق</span>
          </h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-600 border-b align-bottom">
                {[
                  ["Month", "الشهر"], ["Completed orders", "الطلبات المكتملة"], ["Unique buyers", "العملاء الفريدون"],
                  ["Food sales (DA)", "مبيعات الطعام (دج)"], ["Platform revenue (DA)", "إيرادات المنصة (دج)"],
                  ["Marketing (DA)", "التسويق (دج)"], ["Promo codes (DA)", "منها البرومو (دج)"], ["Partners (DA)", "حصة الشركاء (دج)"], ["Net profit (DA)", "صافي الربح (دج)"],
                ].map(([en, ar]) => (
                  <th key={en} className="p-2 text-left whitespace-nowrap">{en}<div className="font-normal text-gray-400" dir="rtl">{ar}</div></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rep.monthly.map((m) => (
                <tr key={m.month} className={`border-t ${m.inPeriod && P.key !== "all" ? "bg-amber-50" : ""}`}>
                  <td className="p-2 font-bold whitespace-nowrap">{m.month}{m.partial && <span className="text-amber-600 font-normal"> (جارٍ)</span>}</td>
                  <td className="p-2">{int(m.orders)}</td>
                  <td className="p-2">{int(m.buyers)}</td>
                  <td className="p-2">{int(m.foodSales)}</td>
                  <td className="p-2">{int(m.platformRevenue)}</td>
                  <td className="p-2" title={`تمويل الطلبات ${int(m.marketingOrders)} + حوافز السائقين ${int(m.driverIncentives)} + مكافآت وعمولات ${int(m.marketingRewards)} + تعويضات ${int(m.compensation)} + مُدخل ${int(m.marketingManual)}`}>
                    {int(m.marketing)}
                  </td>
                  <td className="p-2">{int(m.promoSpend ?? 0)}</td>
                  <td className="p-2" title={(m.partnersBy ?? []).map((x) => x.scope === "app"
                    ? `${x.name} (مستثمر): ${x.pct}% × ربح التطبيق ${int(x.base)} = ${int(x.share)}`
                    : `${x.name}: ${x.pct}% × ربح ${x.ville} ${int(x.cityProfit ?? 0)} (إيرادات ${int(x.cityRevenue ?? 0)} − تمويل ودعم السائقين ${int(x.cityCosts ?? 0)}) = ${int(x.share)}`).join(" · ")}>
                    {int(m.partnersShare ?? 0)}
                  </td>
                  <td className={`p-2 font-bold ${m.netProfit < 0 ? "text-red-600" : "text-green-700"}`} title={`إيرادات ${int(m.platformRevenue)} − تسويق ودعم ${int(m.marketing)} − مصاريف أخرى ${int(m.operatingOpex)} − حصة الشركاء ${int(m.partnersShare ?? 0)}`}>
                    {int(m.netProfit)}{!m.opexEntered && <span className="text-amber-600 font-normal">*</span>}
                  </td>
                </tr>
              ))}
              {(P.key === "all" ? [["Total / المجموع (منذ الإطلاق)", rep.monthly]] : [
                [`Period / مجموع الفترة (${pf.months.length} ${pf.months.length === 1 ? "شهر" : "أشهر"})`, rep.monthly.filter((m) => m.inPeriod)],
                ["Total / المجموع (منذ الإطلاق)", rep.monthly],
              ] as [string, MonthRow[]][]).map(([label, rows]) => (
                <tr key={label as string} className="border-t-2 font-black bg-gray-50">
                  <td className="p-2 whitespace-nowrap">{label as string}</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + m.orders, 0))}</td>
                  <td className="p-2 text-gray-400">—</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + m.foodSales, 0))}</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + m.platformRevenue, 0))}</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + m.marketing, 0))}</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + (m.promoSpend ?? 0), 0))}</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + (m.partnersShare ?? 0), 0))}</td>
                  <td className="p-2">{int((rows as MonthRow[]).reduce((s, m) => s + m.netProfit, 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-gray-500" dir="rtl">
            إيرادات المنصة = العمولة + رسوم الخدمة + حصة المنصة من التوصيل (ما يُخصم من رصيد السائق).
            التسويق = كل دعم تدفعه المنصة من جيبها: تمويل الطلبات (برومو، توصيل مجاني، عروض، طوابع، كاش باك؛ تخفيض المحل غير محسوب) + حوافز السائقين (بونص، Boost، تحديات) + مكافآت الدعوة والولاء + عمولات المؤثرين + تعويضات الزبائن + التسويق المُدخل.
            صافي الربح = الإيرادات − التسويق − الأجور والسيرفرات والمصاريف الأخرى − حصة الشركاء.
            العملاء الفريدون لا يُجمعون بين الأشهر. * = مصاريف الشهر غير مُدخلة.
          </p>
        </div>
      </div>

      {/* ===== المدخلات اليدوية ===== */}
      <div dir="rtl" className="bg-white rounded-2xl border p-4 space-y-4 no-print">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-gray-800">الأرقام غير الموجودة في قاعدة البيانات (تُدخل يدوياً)</h2>
          <div className="flex items-center gap-3">
            {saved && <span className="text-xs font-bold text-green-700">{saved}</span>}
            <select value={sheetMonth} onChange={(e) => setSheetMonth(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white" title="الشهر اللي تتبعث ورقتو للـ Sheet">
              <option value="">آخر شهر</option>
              {[...rep.monthly].reverse().map(({ month: k }) => <option key={k} value={k}>{k}</option>)}
            </select>
            <button onClick={syncSheet} disabled={sync.loading || saving} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e91818] text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50">
              <FileSpreadsheet size={16} /> {sync.loading ? "جارٍ الإرسال..." : "ابعث للـ Sheet"}
            </button>
            <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-50">
              <Save size={16} /> {saving ? "جارٍ الحفظ..." : "حفظ وإعادة الحساب"}
            </button>
          </div>
        </div>

        {sync.msg && (
          <p className={`text-xs font-bold ${sync.ok ? "text-green-700" : "text-red-600"}`}>
            {sync.msg}
            {sync.url && <a href={sync.url} target="_blank" rel="noreferrer" className="mr-2 underline">حل الجدول</a>}
          </p>
        )}

        <div className="grid gap-3 md:grid-cols-4">
          <label className="block">
            <span className="text-xs font-bold text-gray-600">تاريخ الإطلاق (اتركه فارغاً = أول طلب: {o.launch.computed ?? "—"})</span>
            <input type="month" value={inp.launchDate ?? ""} onChange={(e) => setInp({ ...inp, launchDate: e.target.value || null })} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
          </label>
          <NumField label="رأس المال المستثمر حتى الآن" value={inp.capitalAmount ?? 0} onChange={(v) => setInp({ ...inp, capitalAmount: v })} />
          <label className="block">
            <span className="text-xs font-bold text-gray-600">العملة</span>
            <input value={inp.capitalCurrency ?? "DZD"} onChange={(e) => setInp({ ...inp, capitalCurrency: e.target.value })} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-gray-600">ملاحظة على طريقة العمولة (اختياري)</span>
            <input value={inp.commissionNote ?? ""} onChange={(e) => setInp({ ...inp, commissionNote: e.target.value })} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
          </label>
        </div>

        <div>
          <h3 className="text-sm font-black text-gray-700 mb-2">التعداد السكاني التقديري لكل مدينة</h3>
          <div className="grid gap-3 md:grid-cols-4">
            {cities.map((c) => (
              <NumField key={c} label={c} value={inp.population?.[c] ?? 0}
                onChange={(v) => setInp({ ...inp, population: { ...(inp.population ?? {}), [c]: v } })} />
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-black text-gray-700">الشركاء والمستثمرين</h3>
            <button
              onClick={() => setInp({ ...inp, partners: [...(inp.partners ?? []), { name: "", scope: "city", ville: cities[0] ?? "", pct: 0 }] })}
              className="flex items-center gap-1 text-xs font-bold text-[#e91818]"
            >
              <Plus size={14} /> إضافة شريك
            </button>
          </div>
          <p className="text-[11px] text-gray-500 mb-2">
            شريك ولاية: % من ربح ولايتو برك = إيرادات المنصة فيها − تمويل الطلبات (برومو، توصيل مجاني، كاش باك) − دعم السائقين (Boost، بونص، تحديات).
            مستثمر في التطبيق كامل: % من صافي ربح التطبيق بعد كل المصاريف وحصص شركاء الولايات. الخسارة = ما ياخذ والو.
            <br />
            تبدّلت النسبة؟ ما تبدّلش السطر القديم: ورك على «نسبة جديدة» وحط الشهر اللي تبدا فيه. الأشهر اللي قبل يبقاو بالنسبة القديمة. نسبة 0 = الشراكة وفات.
          </p>
          {(inp.partners ?? []).length === 0 ? (
            <p className="text-xs text-gray-500">ما كاش شركاء: الربح كامل لـ Bulek.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 text-xs">
                  {["الاسم", "النوع", "المدينة", "النسبة %", "ابتداءً من", ""].map((h) => <th key={h} className="p-2 text-right">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {(inp.partners ?? []).map((pt, i) => {
                  const setPartner = (patch: Partial<Partner>) =>
                    setInp({ ...inp, partners: (inp.partners ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <tr key={i} className="border-t">
                      <td className="p-1"><input value={pt.name} placeholder="اسم الشريك" onChange={(e) => setPartner({ name: e.target.value })} className="w-full border rounded-lg px-2 py-1" /></td>
                      <td className="p-1">
                        <select value={pt.scope ?? "city"} onChange={(e) => setPartner(e.target.value === "app" ? { scope: "app", ville: "" } : { scope: "city", ville: pt.ville || cities[0] || "" })} className="w-full border rounded-lg px-2 py-1 bg-white">
                          <option value="city">شريك ولاية</option>
                          <option value="app">مستثمر (التطبيق كامل)</option>
                        </select>
                      </td>
                      <td className="p-1">
                        {pt.scope === "app" ? (
                          <span className="text-xs text-gray-500">كل الولايات</span>
                        ) : (
                          <select value={pt.ville} onChange={(e) => setPartner({ ville: e.target.value })} className="w-full border rounded-lg px-2 py-1 bg-white">
                            {Array.from(new Set([...cities, pt.ville].filter(Boolean))).map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        )}
                      </td>
                      <td className="p-1">
                        <input type="number" min={0} max={100} value={pt.pct || ""} placeholder="0"
                          onChange={(e) => setPartner({ pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                          className="w-24 border rounded-lg px-2 py-1" />
                      </td>
                      <td className="p-1">
                        <input type="month" value={pt.from ?? ""} title="فارغ = من الإطلاق" onChange={(e) => setPartner({ from: e.target.value })} className="border rounded-lg px-2 py-1" />
                      </td>
                      <td className="p-1 text-center whitespace-nowrap">
                        <button
                          title="نسبة جديدة من هاد الشهر"
                          onClick={() => {
                            const list = [...(inp.partners ?? [])];
                            list.splice(i + 1, 0, { ...pt, pct: 0, from: rep.currentMonth });
                            setInp({ ...inp, partners: list });
                          }}
                          className="text-gray-400 hover:text-[#e91818] ml-2"
                        >
                          <CopyPlus size={16} />
                        </button>
                        <button onClick={() => setInp({ ...inp, partners: (inp.partners ?? []).filter((_, j) => j !== i) })} className="text-gray-400 hover:text-red-600">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="overflow-x-auto">
          <h3 className="text-sm font-black text-gray-700 mb-2">المصاريف الشهرية (دج)</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs">
                {["الشهر", "الأجور", "السيرفرات", "تسويق مدفوع (إعلانات، مؤثرون...)", "أخرى", "المجموع"].map((h) => <th key={h} className="p-2 text-right">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rep.monthly.map(({ month: k }) => {
                const m = { ...EMPTY_MONTH, ...(inp.months?.[k] ?? {}) };
                const src = rep.monthly.find((r) => r.month === k)?.opexSource;
                // نوع فيه مصاريف مفصّلة ← القائمة برك (المكتوب باليد ما يتحسبش)
                const used = (f: keyof MonthInputs) => (src?.[f]?.source === "list" ? src[f].list : m[f]);
                return (
                  <tr key={k} className="border-t">
                    <td className="p-2 font-bold whitespace-nowrap">{k}</td>
                    {(["salaries", "servers", "marketing", "other"] as const).map((f) => (
                      <td key={f} className="p-1">
                        {src?.[f]?.source === "list" ? (
                          <div className="px-2 py-1 rounded-lg bg-gray-50 border">
                            <span className="font-bold">{int(src[f].list)}</span>{" "}
                            <span className="text-[10px] text-gray-500">من القائمة</span>
                            {src[f].ignoredManual > 0 && (
                              <div className="text-[10px] text-amber-700">باليد {int(src[f].ignoredManual)} ما يتحسبش</div>
                            )}
                          </div>
                        ) : (
                          <input type="number" min={0} value={m[f] || ""} placeholder="0"
                            onChange={(e) => setMonth(k, { [f]: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full border rounded-lg px-2 py-1" />
                        )}
                      </td>
                    ))}
                    <td className="p-2 text-gray-600">{int(used("salaries") + used("servers") + used("marketing") + used("other"))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-[11px] text-gray-500 mt-1">
            نوع فيه مصاريف في القائمة تحت ← يتحسب من القائمة برك في ذاك الشهر، والمكتوب باليد لنفس النوع ما يتحسبش (باش ما يتحسبش زوج مرات).
          </p>
        </div>

        <div className="overflow-x-auto">
          <h3 className="text-sm font-black text-gray-700 mb-2">قائمة المصاريف (بالتاريخ)</h3>
          {(() => {
            // نفس الشهر ونفس النوع فيه مصروف في القائمة ← المكتوب باليد ما يتحسبش (opexSource.ignoredManual)
            const ignored = rep.monthly.flatMap((m) =>
              EXPENSE_CATS.filter((c) => (m.opexSource?.[c.key]?.ignoredManual ?? 0) > 0).map((c) => ({
                month: m.month, cat: c.label, amount: m.opexSource![c.key].ignoredManual, list: m.opexSource![c.key].list,
              })),
            );
            return (
              <div className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <b>⚠️ تنبيه:</b> إذا كاين مصروف في القائمة من نفس النوع ونفس الشهر، المبلغ المكتوب باليد في «المصاريف الشهرية» ما يتحسبش.
                {ignored.length > 0 ? (
                  <ul className="mt-1 list-disc pr-5 space-y-0.5">
                    {ignored.map((x) => (
                      <li key={x.month + x.cat}>
                        {x.month} · {x.cat}: باليد <b>{int(x.amount)} دج ما يتحسبش</b> — يتحسب من القائمة {int(x.list)} دج
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span> ضرك ما كاين حتى مبلغ باليد متجاهل.</span>
                )}
              </div>
            );
          })()}
          <div className="flex flex-wrap items-end gap-2 mb-2 text-sm">
            <label className="flex flex-col text-xs font-bold text-gray-600">التاريخ
              <input type="date" value={expForm.day} max={algiersToday()} onChange={(e) => setExpForm({ ...expForm, day: e.target.value })} className="border rounded-lg px-2 py-1 font-normal text-sm" />
            </label>
            <label className="flex flex-col text-xs font-bold text-gray-600 flex-1 min-w-40">على واش
              <input value={expForm.label} maxLength={120} onChange={(e) => setExpForm({ ...expForm, label: e.target.value })} placeholder="مثلاً: سيرفر، إعلان فيسبوك…" className="border rounded-lg px-2 py-1 font-normal text-sm" />
            </label>
            <label className="flex flex-col text-xs font-bold text-gray-600">النوع
              <select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value as keyof MonthInputs })} className="border rounded-lg px-2 py-1 font-normal text-sm bg-white">
                {EXPENSE_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col text-xs font-bold text-gray-600">المبلغ
              <input type="number" min={0} value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="w-28 border rounded-lg px-2 py-1 font-normal text-sm" />
            </label>
            <label className="flex flex-col text-xs font-bold text-gray-600">العملة
              <select value={expForm.currency} onChange={(e) => setExpForm({ ...expForm, currency: e.target.value })} className="border rounded-lg px-2 py-1 font-normal text-sm bg-white">
                {["DZD", "USD", "EUR"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            {expForm.currency !== "DZD" && (
              <label className="flex flex-col text-xs font-bold text-gray-600">سعر الصرف (دج)
                <input type="number" min={0} value={expForm.fxRate} onChange={(e) => setExpForm({ ...expForm, fxRate: e.target.value })} className="w-24 border rounded-lg px-2 py-1 font-normal text-sm" />
              </label>
            )}
            <button onClick={addExpense} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#e91818] text-white text-sm font-bold hover:bg-red-700">
              <Plus size={14} /> زيد
            </button>
            {expMsg && <span className="text-xs font-bold text-gray-700">{expMsg}</span>}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs">
                {["التاريخ", "على واش", "النوع", "المبلغ", "بالدينار", ""].map((h, i) => <th key={i} className="p-2 text-right">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {expList.length === 0 && (
                <tr><td colSpan={6} className="p-2 text-gray-400">ما كاين حتى مصروف</td></tr>
              )}
              {expList.map((x) => (
                <tr key={x.id} className={`border-t ${x.voided ? "text-gray-400 line-through" : ""}`}>
                  <td className="p-2 whitespace-nowrap">{x.day}</td>
                  <td className="p-2">{x.label}</td>
                  <td className="p-2">{EXPENSE_CATS.find((c) => c.key === x.category)?.label ?? x.category}</td>
                  <td className="p-2 whitespace-nowrap">{x.currency === "DZD" ? int(x.amount) : `${x.amount} ${x.currency} × ${x.fxRate}`}</td>
                  <td className="p-2 font-bold">{int(x.amountDzd)}</td>
                  <td className="p-2 no-print">
                    {x.voided ? (
                      <span className="text-[11px] no-underline">ملغى</span>
                    ) : (
                      <button onClick={() => voidExpense(x)} title="إلغاء (ما يتمسحش)" className="text-gray-500 hover:text-red-600">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** ربح كل ولاية في الشهر المختار + حصة الشريك وواش يبقى لـ Bulek */
function CityProfitMonthly({ monthly }: { monthly: MonthRow[] }) {
  const withCities = monthly.filter((m) => (m.cities ?? []).length > 0);
  const [month, setMonth] = useState("");
  if (!withCities.length) return null;
  const m = withCities.find((x) => x.month === month) ?? withCities[withCities.length - 1];
  const cities = m.cities ?? [];
  const tot = (f: (c: CityRow) => number) => cities.reduce((s, c) => s + f(c), 0);
  const shareOf = (c: CityRow) => c.partners.reduce((s, p) => s + p.share, 0);
  return (
    <div className="bg-white rounded-2xl border p-4 overflow-x-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 className="font-black text-gray-800">ربح كل ولاية</h2>
        <select value={m.month} onChange={(e) => setMonth(e.target.value)} className="border rounded-lg px-2 py-1 text-sm bg-white">
          {[...withCities].reverse().map((x) => <option key={x.month} value={x.month}>{x.month}{x.partial ? " (جارٍ)" : ""}</option>)}
        </select>
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-gray-600 border-b">
            {["الولاية", "الطلبات", "المبيعات", "إيرادات المنصة", "تمويل الطلبات", "دعم السائقين", "ربح الولاية", "الشريك", "حصة الشريك", "يبقى لـ Bulek"].map((h) => (
              <th key={h} className="p-2 text-right whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cities.map((c) => (
            <tr key={c.ville} className="border-t">
              <td className="p-2 font-bold">{c.ville}</td>
              <td className="p-2">{int(c.orders)}</td>
              <td className="p-2">{int(c.foodSales)}</td>
              <td className="p-2">{int(c.revenue)}</td>
              <td className="p-2 text-red-600">{c.incentives ? `−${int(c.incentives)}` : "0"}</td>
              <td className="p-2 text-red-600">{c.driverSupport ? `−${int(c.driverSupport)}` : "0"}</td>
              <td className={`p-2 font-bold ${c.profit < 0 ? "text-red-600" : "text-green-700"}`}>{int(c.profit)}</td>
              <td className="p-2">{c.partners.map((p) => `${p.name} ${p.pct}%`).join(" · ") || "—"}</td>
              <td className="p-2 text-red-600">{shareOf(c) ? `−${int(shareOf(c))}` : "0"}</td>
              <td className={`p-2 font-bold ${c.profit - shareOf(c) < 0 ? "text-red-600" : "text-green-700"}`}>{int(c.profit - shareOf(c))}</td>
            </tr>
          ))}
          <tr className="border-t-2 font-black bg-gray-50">
            <td className="p-2">المجموع</td>
            <td className="p-2">{int(tot((c) => c.orders))}</td>
            <td className="p-2">{int(tot((c) => c.foodSales))}</td>
            <td className="p-2">{int(tot((c) => c.revenue))}</td>
            <td className="p-2">−{int(tot((c) => c.incentives))}</td>
            <td className="p-2">−{int(tot((c) => c.driverSupport))}</td>
            <td className="p-2">{int(tot((c) => c.profit))}</td>
            <td className="p-2" />
            <td className="p-2">−{int(tot(shareOf))}</td>
            <td className="p-2">{int(tot((c) => c.profit - shareOf(c)))}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-gray-500">
        ربح الولاية = إيرادات المنصة فيها − تمويل الطلبات (برومو، توصيل مجاني، كاش باك) − دعم السائقين (Boost، بونص، تحديات).
        الأجور والسيرفرات والإعلانات ومكافآت الدعوة والتعويضات مركزية، ما تتقسمش على الولايات، وتتنحى من بعد في صافي الربح.
      </p>
    </div>
  );
}

type Row = { n: number; en: string; ar: string; value: string; hint?: string; tone?: "pos" | "neg"; warn?: boolean };

/** دعم السائقين لكل شهر × ولاية (منذ الإطلاق، أشهر الفترة مظللة) */
function DriverSupportMonthly({ monthly, periodKey }: { monthly: MonthRow[]; periodKey: PeriodKey }) {
  const totals = new Map<string, number>();
  for (const m of monthly) for (const [v, c] of Object.entries(m.driverSupportByVille ?? {})) totals.set(v, (totals.get(v) ?? 0) + c.total);
  const villes = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  if (!villes.length) return null;
  const rowTotal = (m: MonthRow) => villes.reduce((s, v) => s + (m.driverSupportByVille?.[v]?.total ?? 0), 0);
  const sumRows = (rows: MonthRow[]) => {
    const per: Record<string, { boost: number; bonus: number; rewards: number; total: number; orders: number }> = {};
    for (const m of rows)
      for (const v of villes) {
        const c = m.driverSupportByVille?.[v];
        if (!c) continue;
        const t = (per[v] ??= { boost: 0, bonus: 0, rewards: 0, total: 0, orders: 0 });
        t.boost += c.boost; t.bonus += c.bonus; t.rewards += c.rewards; t.total += c.total; t.orders += c.orders;
      }
    return per;
  };
  const tip = (v: string, c?: { boost: number; bonus: number; rewards: number; total: number; orders: number }) =>
    c
      ? `${v}: ${int(c.orders)} طلب · Boost ${int(c.boost)} + بونص ${int(c.bonus)} + تحديات ${int(c.rewards)} = ${int(c.total)} دج` +
        (c.orders ? ` · ${int(c.total / c.orders)} دج/طلب` : "")
      : `${v}: لا طلبات ولا دعم`;
  const Cell = ({ c }: { c?: { boost: number; bonus: number; rewards: number; total: number; orders: number } }) => (
    <>
      <div className="font-bold">{int(c?.total ?? 0)}</div>
      <div className="font-normal text-gray-500">{int(c?.orders ?? 0)} طلب</div>
    </>
  );
  const rowOrders = (m: MonthRow) => villes.reduce((s, v) => s + (m.driverSupportByVille?.[v]?.orders ?? 0), 0);
  const footer: [string, MonthRow[]][] =
    periodKey === "all"
      ? [["المجموع (منذ الإطلاق)", monthly]]
      : [["مجموع الفترة", monthly.filter((m) => m.inPeriod)], ["المجموع (منذ الإطلاق)", monthly]];
  return (
    <div className="bg-white rounded-2xl border p-4 overflow-x-auto" dir="rtl">
      <h3 className="font-black text-gray-800 mb-2 text-sm">دعم السائقين وعدد الطلبات لكل شهر حسب الولاية</h3>
      <p className="text-[11px] text-gray-500 mb-2">في كل خانة: الدعم بالدينار، وتحته عدد طلبات الطعام المكتملة.</p>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-gray-500 border-b">
            <th className="p-2 text-right whitespace-nowrap">الشهر</th>
            {villes.map((v) => <th key={v} className="p-2 text-right whitespace-nowrap">{v}</th>)}
            <th className="p-2 text-right whitespace-nowrap">المجموع</th>
          </tr>
        </thead>
        <tbody>
          {monthly.map((m) => {
            const t = rowTotal(m);
            const ords = rowOrders(m);
            return (
              <tr key={m.month} className={`border-t ${m.inPeriod && periodKey !== "all" ? "bg-amber-50" : ""}`}>
                <td className="p-2 font-bold whitespace-nowrap">{m.month}{m.partial && <span className="text-amber-600 font-normal"> (جارٍ)</span>}</td>
                {villes.map((v) => {
                  const c = m.driverSupportByVille?.[v];
                  return (
                    <td key={v} className={`p-2 tabular-nums ${c ? "" : "text-gray-300"}`} title={tip(v, c)}>
                      <Cell c={c} />
                    </td>
                  );
                })}
                <td className="p-2 tabular-nums" title={ords ? `${int(t / ords)} دج دعم لكل طلب` : ""}>
                  <div className="font-bold">{int(t)}</div>
                  <div className="text-gray-500">{int(ords)} طلب</div>
                </td>
              </tr>
            );
          })}
          {footer.map(([label, rows]) => {
            const per = sumRows(rows);
            const all = villes.reduce((s, v) => s + (per[v]?.total ?? 0), 0);
            return (
              <tr key={label} className="border-t-2 font-black bg-gray-50">
                <td className="p-2 whitespace-nowrap">{label}</td>
                {villes.map((v) => (
                  <td key={v} className="p-2 tabular-nums" title={tip(v, per[v])}>
                    <Cell c={per[v]} />
                    {all > 0 && <div className="font-normal text-gray-500">{(((per[v]?.total ?? 0) * 100) / all).toFixed(1)}% من الدعم</div>}
                  </td>
                ))}
                <td className="p-2 tabular-nums">
                  <div>{int(all)}</div>
                  <div className="font-normal text-gray-500">{int(villes.reduce((s, v) => s + (per[v]?.orders ?? 0), 0))} طلب</div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-gray-500">
        مرّر الفأرة على أي خانة لرؤية التفصيل (عدد الطلبات، Boost + بونص + تحديات، الدعم لكل طلب). مجموع كل شهر = «حوافز السائقين» في التسويق لنفس الشهر.
        Boost والبونص حسب ولاية المحل وشهر الطلب (وقت الطلب)، والتحديات حسب ولاية السائق وشهر الصرف.
      </p>
    </div>
  );
}

/** دعم السائقين لكل ولاية: Boost التوصيل + البونص المدفوع (ولاية المحل) + مكافآت التحديات (ولاية السائق) */
function DriverSupportByRegion({ regions, pLabel }: { regions: Report["operations"]["regions"]; pLabel: string }) {
  const rows = [...regions].sort((a, b) => b.driverSupport.total - a.driverSupport.total);
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const total = sum((r) => r.driverSupport.total);
  const orders = sum((r) => r.orders);
  return (
    <div className="bg-white rounded-2xl border p-4 overflow-x-auto" dir="rtl">
      <h3 className="font-black text-gray-800 mb-2 text-sm">دعم السائقين حسب الولاية ({pLabel})</h3>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-gray-500 border-b">
            {["الولاية", "سائقون", "طلبات", "Boost التوصيل", "بونص الفترة", "مكافآت التحديات", "مجموع الدعم", "% من الدعم", "الدعم لكل طلب"].map((h) => (
              <th key={h} className="p-2 text-right whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const pct = total > 0 ? (r.driverSupport.total * 100) / total : 0;
            return (
              <tr key={r.ville} className="border-t">
                <td className="p-2 font-bold">{r.ville}</td>
                <td className="p-2">{int(r.drivers)}</td>
                <td className="p-2">{int(r.orders)}</td>
                <td className="p-2 tabular-nums">{int(r.driverSupport.boost)}</td>
                <td className="p-2 tabular-nums">{int(r.driverSupport.bonus)}</td>
                <td className="p-2 tabular-nums">{int(r.driverSupport.rewards)}</td>
                <td className="p-2 font-bold tabular-nums">{da(r.driverSupport.total)}</td>
                <td className="p-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-20 rounded bg-gray-100 overflow-hidden">
                      <div className="h-full rounded bg-[#257de0]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="tabular-nums">{pct.toFixed(1)}%</span>
                  </div>
                </td>
                <td className="p-2 tabular-nums">{r.orders ? da(r.driverSupport.perOrder) : "—"}</td>
              </tr>
            );
          })}
          <tr className="border-t-2 font-black bg-gray-50">
            <td className="p-2">المجموع</td>
            <td className="p-2 text-gray-400">—</td>
            <td className="p-2">{int(orders)}</td>
            <td className="p-2 tabular-nums">{int(sum((r) => r.driverSupport.boost))}</td>
            <td className="p-2 tabular-nums">{int(sum((r) => r.driverSupport.bonus))}</td>
            <td className="p-2 tabular-nums">{int(sum((r) => r.driverSupport.rewards))}</td>
            <td className="p-2 tabular-nums">{da(total)}</td>
            <td className="p-2">100%</td>
            <td className="p-2 tabular-nums">{orders ? da(total / orders) : "—"}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-gray-500">
        Boost التوصيل والبونص المدفوع يُنسبان لولاية المحل (طلبات الطعام المكتملة)، ومكافآت التحديات لولاية السائق.
        السائقون = من أكمل طلب طعام واحداً على الأقل في الولاية.
      </p>
    </div>
  );
}

/** بيان صافي الربح: الإيرادات − التسويق ودعم المنصة − المصاريف الأخرى */
function ProfitStatement({ pf, monthsTxt, multiMonth, missingTxt }: { pf: Profit; monthsTxt: string; multiMonth: boolean; missingTxt: string }) {
  const n = Math.max(1, pf.months.length);
  const otherOpex = pf.opex.salaries + pf.opex.servers + pf.opex.other;
  const net = pf.netProfit;
  const margin = pf.platformRevenue > 0 ? Math.round((net / pf.platformRevenue) * 1000) / 10 : null;
  const lines: { label: string; value: number; sub?: boolean; bold?: boolean }[] = [
    { label: "إيرادات المنصة (عمولة + رسوم خدمة + حصة التوصيل)", value: pf.platformRevenue, bold: true },
    { label: "التسويق ودعم المنصة", value: -pf.marketing.total, bold: true },
    { label: "تمويل الطلبات (برومو، توصيل مجاني، عروض، كاش باك)", value: -pf.marketing.orders, sub: true },
    { label: "حوافز السائقين (بونص، Boost، تحديات)", value: -pf.marketing.drivers, sub: true },
    { label: "مكافآت الدعوة والولاء وعمولات المؤثرين", value: -pf.marketing.rewards, sub: true },
    { label: "تعويضات الزبائن", value: -pf.marketing.compensation, sub: true },
    { label: "تسويق مُدخل (إعلانات، مؤثرون...)", value: -pf.marketing.manual, sub: true },
    { label: "المصاريف الأخرى", value: -otherOpex, bold: true },
    { label: "الأجور", value: -pf.opex.salaries, sub: true },
    { label: "السيرفرات", value: -pf.opex.servers, sub: true },
    { label: "أخرى", value: -pf.opex.other, sub: true },
    ...(pf.partnersShare ? [{ label: "حصة الشركاء والمستثمرين", value: -pf.partnersShare, bold: true }] : []),
  ];
  const cell = (v: number) => (v === 0 ? "0" : `${v < 0 ? "−" : ""}${int(Math.abs(v))}`);
  return (
    <div className="bg-white rounded-2xl border p-4" dir="rtl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div>
          <h2 className="font-black text-gray-800">بيان صافي الربح — Net profit</h2>
          <p className="text-[11px] text-gray-500">{monthsTxt}</p>
        </div>
        <div className="flex gap-3">
          <div className={`rounded-xl px-4 py-2 border ${net >= 0 ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
            <div className="text-[11px] text-gray-600">{net >= 0 ? "✔ صافي الربح" : "✖ صافي الخسارة"}{multiMonth ? " (المجموع)" : ""}</div>
            <div className={`text-xl font-black ${net >= 0 ? "text-green-700" : "text-red-600"}`}>{da(net)}</div>
          </div>
          {multiMonth && (
            <div className="rounded-xl px-4 py-2 border bg-gray-50">
              <div className="text-[11px] text-gray-600">متوسط شهري</div>
              <div className={`text-xl font-black ${net >= 0 ? "text-green-700" : "text-red-600"}`}>{da(net / n)}</div>
            </div>
          )}
          <div className="rounded-xl px-4 py-2 border bg-gray-50">
            <div className="text-[11px] text-gray-600">هامش الربح من الإيرادات</div>
            <div className="text-xl font-black text-gray-800">{margin == null ? "—" : `${margin}%`}</div>
          </div>
        </div>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-gray-500 text-xs border-b">
            <th className="p-2 text-right">البند</th>
            <th className="p-2 text-left">المبلغ (دج)</th>
            {multiMonth && <th className="p-2 text-left">متوسط شهري</th>}
            <th className="p-2 text-left">% من الإيرادات</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.label} className={`border-t ${l.sub ? "text-gray-500 text-xs" : ""} ${l.bold ? "font-bold" : ""}`}>
              <td className={`p-2 ${l.sub ? "pr-6" : ""}`}>{l.sub ? "↳ " : ""}{l.label}</td>
              <td className="p-2 text-left tabular-nums">{cell(l.value)}</td>
              {multiMonth && <td className="p-2 text-left tabular-nums">{cell(l.value / n)}</td>}
              <td className="p-2 text-left tabular-nums">{pf.platformRevenue > 0 ? `${Math.round((Math.abs(l.value) / pf.platformRevenue) * 1000) / 10}%` : "—"}</td>
            </tr>
          ))}
          <tr className={`border-t-2 font-black ${net >= 0 ? "text-green-700 bg-green-50" : "text-red-600 bg-red-50"}`}>
            <td className="p-2">= صافي {net >= 0 ? "الربح" : "الخسارة"}</td>
            <td className="p-2 text-left tabular-nums">{cell(net)}</td>
            {multiMonth && <td className="p-2 text-left tabular-nums">{cell(net / n)}</td>}
            <td className="p-2 text-left tabular-nums">{margin == null ? "—" : `${margin}%`}</td>
          </tr>
        </tbody>
      </table>
      {missingTxt && <p className="mt-2 text-xs font-bold text-amber-700">⚠️ {missingTxt} — صافي الربح الحقيقي أقل من المعروض.</p>}
    </div>
  );
}

function QTable({ title, titleAr, rows }: { title: string; titleAr: string; rows: Row[] }) {
  return (
    <div className="bg-white rounded-2xl border overflow-hidden">
      <div className="flex justify-between px-4 py-3 bg-gray-900 text-white font-black">
        <span>{title}</span><span dir="rtl">{titleAr}</span>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-gray-500 border-b bg-gray-50">
            <th className="p-2 text-left w-[34%]">English</th>
            <th className="p-2 text-right w-[30%]" dir="rtl">العربية</th>
            <th className="p-2 text-left">Response / الإجابة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} className="border-t align-top">
              <td className="p-2 text-gray-800">{r.n}. {r.en}</td>
              <td className="p-2 text-gray-800" dir="rtl">{r.ar}</td>
              <td className="p-2">
                <div className={`font-black text-base ${r.tone === "neg" ? "text-red-600" : r.tone === "pos" ? "text-green-700" : r.warn ? "text-amber-600" : "text-gray-900"}`}>
                  {r.value}
                </div>
                {r.hint && <div className="text-[11px] text-gray-500 mt-0.5" dir="rtl">{r.hint}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-gray-600">{label}</span>
      <input type="number" min={0} value={value || ""} placeholder="0"
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className="mt-1 w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-[#e91818]" />
    </label>
  );
}

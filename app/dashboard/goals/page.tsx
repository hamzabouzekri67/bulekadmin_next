"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Pencil, Plus, Rocket, Target, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import { dashPost } from "@/lib/dashApi";

/** أهداف المشروع — web_backend /dash/businessGoals */

type Metric =
  | "ordersPerDay" | "monthlyOrders" | "monthlyBuyers" | "foodSales" | "platformRevenue"
  | "netProfit" | "activeStores" | "activeDrivers" | "activeCities" | "avgBasket";

const METRICS: Record<Metric, { label: string; unit: "count" | "da" | "decimal" }> = {
  ordersPerDay: { label: "طلبات مكتملة في اليوم", unit: "decimal" },
  monthlyOrders: { label: "طلبات مكتملة في الشهر", unit: "count" },
  monthlyBuyers: { label: "عملاء فريدون في الشهر", unit: "count" },
  foodSales: { label: "مبيعات الطعام في الشهر", unit: "da" },
  platformRevenue: { label: "إيرادات المنصة في الشهر", unit: "da" },
  netProfit: { label: "صافي الربح في الشهر", unit: "da" },
  activeStores: { label: "محلات نشطة في الشهر", unit: "count" },
  activeDrivers: { label: "سائقون نشطون في الشهر", unit: "count" },
  activeCities: { label: "ولايات مغطاة", unit: "count" },
  avgBasket: { label: "متوسط قيمة الطعام في الطلب", unit: "da" },
};

type Status = "not_started" | "ahead" | "on_track" | "slightly_behind" | "behind" | "achieved" | "missed";
type Req = {
  basedOn: string; targetMonthlyOrders: number; targetPerDay: number; scale: number;
  stores: { now: number; needed: number | null; ordersEach: number | null };
  drivers: { now: number; needed: number | null; ordersEach: number | null };
  buyers: { now: number; needed: number | null; ordersEach: number | null };
  foodSales: { now: number; atTarget: number };
  platformRevenue: { now: number; atTarget: number; perOrder: number };
  marketing: { now: number; atTarget: number; perOrder: number };
};
type Goal = {
  id: string; title: string; metric: Metric; target: number; startMonth: string; deadlineMonth: string; notes: string;
  baseMonth: string; baseline: number; lastFullMonth: string | null; current: number; progressPct: number;
  plannedMonthlyGrowthPct: number | null; requiredFromNowPct: number | null; requiredPerMonthLinear: number | null;
  monthsRemaining: number; status: Status; vsPlanPct: number | null;
  trend: { kind: "compound" | "linear"; monthlyGrowthPct: number | null; months: number } | null;
  projectedAtDeadline: number | null; etaMonth: string | null;
  path: { month: string; planned: number; actual: number | null }[];
  projection: { month: string; value: number }[];
  requirements: Req | null;
};
type Data = { currentMonth: string; lastFullMonth: string | null; current: Record<Metric, number> | null; goals: Goal[] };

const fmt = (unit: "count" | "da" | "decimal", n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = unit === "decimal" ? n.toLocaleString("fr-DZ", { maximumFractionDigits: 1 }) : Math.round(n).toLocaleString("fr-DZ");
  return unit === "da" ? `${s} DA` : s;
};
const short = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e4 ? `${Math.round(a / 1e3)}K` : a >= 1e3 ? `${(a / 1e3).toFixed(1)}K` : `${Math.round(a * 10) / 10}`;
  return (n < 0 ? "−" : "") + s;
};
const pct = (n: number | null | undefined) => (n == null ? "—" : `${n > 0 ? "+" : ""}${n.toLocaleString("fr-DZ", { maximumFractionDigits: 1 })}%`);
const addMonths = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

// حالات (ألوان الحالة المحجوزة + أيقونة + نص)
const STATUS: Record<Status, { label: string; color: string; bg: string; Icon: typeof CheckCircle2 }> = {
  achieved: { label: "تحقق الهدف", color: "#0a7d1c", bg: "#e7f6ea", Icon: CheckCircle2 },
  ahead: { label: "متقدم على الخطة", color: "#0a7d1c", bg: "#e7f6ea", Icon: Rocket },
  on_track: { label: "على المسار", color: "#0a7d1c", bg: "#e7f6ea", Icon: CheckCircle2 },
  slightly_behind: { label: "متأخر قليلاً", color: "#8a5a00", bg: "#fff4d6", Icon: Clock },
  behind: { label: "متأخر", color: "#b42e2f", bg: "#fdeaea", Icon: AlertTriangle },
  missed: { label: "انتهى الموعد", color: "#b42e2f", bg: "#fdeaea", Icon: AlertTriangle },
  not_started: { label: "بدأ للتو", color: "#555", bg: "#f1f1f1", Icon: Clock },
};

type Form = { id?: string; title: string; metric: Metric; target: string; startMonth: string; deadlineMonth: string; notes: string };

export default function GoalsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setErr("");
    const res = await dashPost<Data>("/dash/businessGoals");
    if (!res?.status || !res.result) return setErr("فشل جلب الأهداف (تأكد أن web_backend محدَّث وأنك سوبر أدمين)");
    setData(res.result);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const cm = data?.currentMonth ?? new Date().toISOString().slice(0, 7);
  const cur = data?.current;

  const templates = useMemo(() => {
    const c = (m: Metric) => cur?.[m] ?? 0;
    return [
      { title: "1000 طلب في اليوم خلال سنتين", metric: "ordersPerDay" as Metric, target: 1000, months: 24 },
      { title: "مضاعفة الطلبات خلال سنة", metric: "monthlyOrders" as Metric, target: Math.max(1, Math.round(c("monthlyOrders") * 2)), months: 12 },
      { title: "مضاعفة إيرادات المنصة خلال سنة", metric: "platformRevenue" as Metric, target: Math.max(1, Math.round(c("platformRevenue") * 2)), months: 12 },
      { title: "200 محل نشط خلال سنة", metric: "activeStores" as Metric, target: 200, months: 12 },
      { title: "التغطية في 10 ولايات خلال 3 سنوات", metric: "activeCities" as Metric, target: 10, months: 36 },
      { title: "صافي ربح 1,000,000 دج/شهر خلال سنتين", metric: "netProfit" as Metric, target: 1_000_000, months: 24 },
    ];
  }, [cur]);

  const openNew = (t?: { title: string; metric: Metric; target: number; months: number }) =>
    setForm({
      title: t?.title ?? "",
      metric: t?.metric ?? "ordersPerDay",
      target: t ? String(t.target) : "",
      startMonth: cm,
      deadlineMonth: addMonths(cm, t?.months ?? 12),
      notes: "",
    });

  const save = async () => {
    if (!form) return;
    setSaving(true);
    const res = await dashPost("/dash/saveBusinessGoal", { ...form, target: Number(form.target) });
    setSaving(false);
    if (!res?.status) return setErr(res?.code === "INVALID_DATES" ? "موعد الهدف يجب أن يكون بعد شهر البداية" : "فشل حفظ الهدف");
    setForm(null);
    load();
  };
  const remove = async (g: Goal) => {
    if (!confirm(`حذف الهدف «${g.title}»؟`)) return;
    await dashPost("/dash/deleteBusinessGoal", { id: g.id });
    load();
  };

  return (
    <div dir="rtl" className="p-4 md:p-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2"><Target size={24} /> أهداف المشروع</h1>
          <p className="text-xs text-gray-500 mt-1">
            كل الأرقام من الطلبات الحقيقية، أشهر كاملة بتوقيت الجزائر{data?.lastFullMonth ? ` · آخر شهر كامل: ${data.lastFullMonth}` : ""}
          </p>
        </div>
        <button onClick={() => openNew()} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e91818] text-white text-sm font-bold hover:bg-red-700">
          <Plus size={16} /> هدف جديد
        </button>
      </div>
      {err && <p className="text-sm font-bold text-red-600">{err}</p>}

      {/* نماذج جاهزة */}
      <div className="bg-white rounded-2xl border p-4">
        <div className="text-xs font-black text-gray-600 mb-2">نماذج جاهزة (يمكن تعديلها قبل الحفظ)</div>
        <div className="flex flex-wrap gap-2">
          {templates.map((t) => (
            <button key={t.title} onClick={() => openNew(t)} className="px-3 py-1.5 rounded-full border text-sm font-bold text-gray-700 hover:bg-gray-100">
              {t.title}
            </button>
          ))}
        </div>
      </div>

      {form && (
        <GoalForm form={form} setForm={setForm} current={cur} saving={saving} onSave={save} onCancel={() => setForm(null)} />
      )}

      {!data ? (
        !err && <p className="text-gray-500">جارٍ الحساب...</p>
      ) : data.goals.length === 0 ? (
        <div className="bg-white rounded-2xl border p-8 text-center text-gray-500">لا توجد أهداف بعد. اختر نموذجاً أو أضف هدفاً جديداً.</div>
      ) : (
        data.goals.map((g) => (
          <GoalCard
            key={g.id}
            g={g}
            onEdit={() => setForm({ id: g.id, title: g.title, metric: g.metric, target: String(g.target), startMonth: g.startMonth, deadlineMonth: g.deadlineMonth, notes: g.notes })}
            onDelete={() => remove(g)}
          />
        ))
      )}
    </div>
  );
}

function GoalForm({
  form, setForm, current, saving, onSave, onCancel,
}: {
  form: Form; setForm: (f: Form) => void; current: Record<Metric, number> | null | undefined;
  saving: boolean; onSave: () => void; onCancel: () => void;
}) {
  const unit = METRICS[form.metric].unit;
  const now = current?.[form.metric];
  const set = (p: Partial<Form>) => setForm({ ...form, ...p });
  return (
    <div className="bg-white rounded-2xl border-2 border-gray-900 p-4 space-y-3">
      <div className="flex justify-between items-center">
        <h2 className="font-black text-gray-800">{form.id ? "تعديل الهدف" : "هدف جديد"}</h2>
        <button onClick={onCancel} className="text-gray-400 hover:text-gray-700" aria-label="إغلاق"><X size={18} /></button>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block md:col-span-3">
          <span className="text-xs font-bold text-gray-600">اسم الهدف</span>
          <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="مثلاً: 1000 طلب في اليوم" className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">المؤشر</span>
          <select value={form.metric} onChange={(e) => set({ metric: e.target.value as Metric })} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white">
            {(Object.keys(METRICS) as Metric[]).map((m) => <option key={m} value={m}>{METRICS[m].label}</option>)}
          </select>
          <span className="text-[11px] text-gray-500">القيمة الحالية (آخر شهر كامل): <b>{fmt(unit, now)}</b></span>
        </label>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">القيمة المستهدفة</span>
          <input type="number" value={form.target} onChange={(e) => set({ target: e.target.value })} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
          {now != null && now > 0 && Number(form.target) > 0 && (
            <span className="text-[11px] text-gray-500">× {(Number(form.target) / now).toLocaleString("fr-DZ", { maximumFractionDigits: 1 })} من الحالي</span>
          )}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-xs font-bold text-gray-600">البداية</span>
            <input type="month" value={form.startMonth} onChange={(e) => set({ startMonth: e.target.value })} className="mt-1 w-full border rounded-lg px-2 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-gray-600">الموعد</span>
            <input type="month" value={form.deadlineMonth} onChange={(e) => set({ deadlineMonth: e.target.value })} className="mt-1 w-full border rounded-lg px-2 py-2 text-sm" />
          </label>
          <div className="col-span-2 flex flex-wrap gap-1">
            {[[6, "6 أشهر"], [12, "سنة"], [24, "سنتان"], [36, "3 سنوات"], [60, "5 سنوات"]].map(([n, l]) => (
              <button key={l} onClick={() => set({ deadlineMonth: addMonths(form.startMonth, n as number) })} className="px-2 py-0.5 rounded-full border text-[11px] font-bold text-gray-600 hover:bg-gray-100">
                {l}
              </button>
            ))}
          </div>
        </div>
        <label className="block md:col-span-3">
          <span className="text-xs font-bold text-gray-600">ملاحظات / الخطة (اختياري)</span>
          <textarea value={form.notes} onChange={(e) => set({ notes: e.target.value })} rows={2} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
        </label>
      </div>
      <button onClick={onSave} disabled={saving || form.target === ""} className="px-5 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-50">
        {saving ? "جارٍ الحفظ..." : "حفظ الهدف"}
      </button>
    </div>
  );
}

function GoalCard({ g, onEdit, onDelete }: { g: Goal; onEdit: () => void; onDelete: () => void }) {
  const unit = METRICS[g.metric].unit;
  const st = STATUS[g.status];
  const trendUp = (g.trend?.monthlyGrowthPct ?? 0) >= 0;
  const willHit = g.etaMonth != null && g.etaMonth <= g.deadlineMonth;
  // نقاط تفتيش ربع سنوية
  const checkpoints = g.path.filter((_, i) => i > 0 && (i % 3 === 0 || i === g.path.length - 1));

  return (
    <div className="bg-white rounded-2xl border p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-gray-900">{g.title}</h2>
          <div className="text-xs text-gray-500 mt-0.5">
            {METRICS[g.metric].label} · الهدف <b className="text-gray-800">{fmt(unit, g.target)}</b> بحلول <b className="text-gray-800">{g.deadlineMonth}</b>
            {" "}· باقي {Math.max(0, g.monthsRemaining)} شهراً
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black" style={{ color: st.color, background: st.bg }}>
            <st.Icon size={14} /> {st.label}{g.vsPlanPct != null && g.status !== "achieved" ? ` (${pct(g.vsPlanPct)} عن الخطة)` : ""}
          </span>
          <button onClick={onEdit} className="p-1.5 text-gray-400 hover:text-gray-800" aria-label="تعديل"><Pencil size={16} /></button>
          <button onClick={onDelete} className="p-1.5 text-gray-400 hover:text-red-600" aria-label="حذف"><Trash2 size={16} /></button>
        </div>
      </div>

      {/* التقدم */}
      <div>
        <div className="flex justify-between text-xs font-bold text-gray-600 mb-1">
          <span>خط الأساس ({g.baseMonth}): {fmt(unit, g.baseline)}</span>
          <span>الآن ({g.lastFullMonth ?? "—"}): {fmt(unit, g.current)}</span>
          <span>الهدف: {fmt(unit, g.target)}</span>
        </div>
        <div className="h-3 rounded-full bg-gray-100 overflow-hidden" role="progressbar" aria-valuenow={g.progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-[#257de0]" style={{ width: `${g.progressPct}%` }} />
        </div>
        <div className="text-[11px] text-gray-500 mt-1">{g.progressPct}% من المسافة بين خط الأساس والهدف</div>
      </div>

      {/* المؤشرات */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="النمو الشهري المخطط" value={g.plannedMonthlyGrowthPct != null ? pct(g.plannedMonthlyGrowthPct) : `${fmt(unit, (g.target - g.baseline) / Math.max(1, g.path.length - 1))} / شهر`} sub="من خط الأساس حتى الموعد" />
        <Kpi
          label="النمو اللازم من الآن"
          value={g.requiredFromNowPct != null ? pct(g.requiredFromNowPct) : g.requiredPerMonthLinear != null ? `${fmt(unit, g.requiredPerMonthLinear)} / شهر` : "—"}
          sub={`كل شهر لمدة ${Math.max(0, g.monthsRemaining)} شهراً`}
        />
        <Kpi
          label="الاتجاه الحالي"
          value={g.trend ? (g.trend.monthlyGrowthPct != null ? pct(g.trend.monthlyGrowthPct) : "خطي") : "—"}
          sub={g.trend ? `انحدار على آخر ${g.trend.months} أشهر` : "يحتاج شهرين كاملين على الأقل"}
          icon={g.trend ? (trendUp ? <TrendingUp size={14} /> : <TrendingDown size={14} />) : null}
        />
        <Kpi label="المتوقع عند الموعد" value={fmt(unit, g.projectedAtDeadline)} sub="لو استمر الاتجاه الحالي" />
        <Kpi
          label="بلوغ الهدف بالاتجاه الحالي"
          value={g.etaMonth ?? "بعد أكثر من 10 سنوات"}
          sub={g.etaMonth ? (willHit ? "قبل الموعد ✓" : "بعد الموعد — يلزم تسريع") : "الاتجاه لا يكفي"}
        />
      </div>

      <GoalChart g={g} unit={unit} />

      {g.requirements && <Requirements r={g.requirements} />}

      <details>
        <summary className="cursor-pointer text-sm font-black text-gray-700">المحطات (كل 3 أشهر) — المخطط مقابل الفعلي</summary>
        <table className="w-full text-xs mt-2">
          <thead>
            <tr className="text-gray-500 border-b">
              <th className="p-2 text-right">الشهر</th>
              <th className="p-2 text-right">المخطط</th>
              <th className="p-2 text-right">الفعلي</th>
              <th className="p-2 text-right">الفرق</th>
            </tr>
          </thead>
          <tbody>
            {checkpoints.map((p) => {
              const diff = p.actual != null && p.planned !== 0 ? ((p.actual - p.planned) / Math.abs(p.planned)) * 100 : null;
              return (
                <tr key={p.month} className="border-t">
                  <td className="p-2 font-bold">{p.month}</td>
                  <td className="p-2">{fmt(unit, p.planned)}</td>
                  <td className="p-2">{p.actual != null ? fmt(unit, p.actual) : "—"}</td>
                  <td className={`p-2 font-bold ${diff == null ? "" : diff >= 0 ? "text-green-700" : "text-red-600"}`}>{diff == null ? "—" : pct(Math.round(diff * 10) / 10)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>

      {g.notes && <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-3 whitespace-pre-wrap">{g.notes}</p>}
    </div>
  );
}

function Kpi({ label, value, sub, icon }: { label: string; value: string; sub: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border p-3">
      <div className="text-[11px] font-bold text-gray-500">{label}</div>
      <div className="text-lg font-black text-gray-900 mt-0.5 flex items-center gap-1">{icon}{value}</div>
      <div className="text-[11px] text-gray-500">{sub}</div>
    </div>
  );
}

function Requirements({ r }: { r: Req }) {
  const row = (label: string, now: string, need: string, note: string) => (
    <tr className="border-t">
      <td className="p-2 font-bold">{label}</td>
      <td className="p-2">{now}</td>
      <td className="p-2 font-black">{need}</td>
      <td className="p-2 text-gray-500">{note}</td>
    </tr>
  );
  const n = (x: number | null) => (x == null ? "—" : Math.round(x).toLocaleString("fr-DZ"));
  const da = (x: number) => `${Math.round(x).toLocaleString("fr-DZ")} DA`;
  return (
    <div className="rounded-xl border bg-gray-50 p-3">
      <div className="text-sm font-black text-gray-800">
        ماذا يتطلب الهدف؟ ({n(r.targetMonthlyOrders)} طلب/شهر ≈ {r.targetPerDay.toLocaleString("fr-DZ")}/يوم، × {r.scale.toLocaleString("fr-DZ")} من الحالي)
      </div>
      <div className="text-[11px] text-gray-500 mb-2">بنفس كفاءة شهر {r.basedOn}. إن تحسنت الكفاءة (طلبات أكثر لكل محل أو سائق) يقل المطلوب.</div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-gray-500">
            <th className="p-2 text-right">البند</th>
            <th className="p-2 text-right">الآن</th>
            <th className="p-2 text-right">المطلوب</th>
            <th className="p-2 text-right">على أساس</th>
          </tr>
        </thead>
        <tbody>
          {row("محلات نشطة", n(r.stores.now), n(r.stores.needed), r.stores.ordersEach ? `${r.stores.ordersEach} طلب/محل/شهر` : "—")}
          {row("سائقون نشطون", n(r.drivers.now), n(r.drivers.needed), r.drivers.ordersEach ? `${r.drivers.ordersEach} طلب طعام/سائق/شهر` : "—")}
          {row("عملاء فريدون/شهر", n(r.buyers.now), n(r.buyers.needed), r.buyers.ordersEach ? `${r.buyers.ordersEach} طلب/عميل/شهر` : "—")}
          {row("مبيعات الطعام/شهر", da(r.foodSales.now), da(r.foodSales.atTarget), "بنفس متوسط السلة")}
          {row("إيرادات المنصة/شهر", da(r.platformRevenue.now), da(r.platformRevenue.atTarget), `${da(r.platformRevenue.perOrder)}/طلب`)}
          {row("ميزانية التسويق/شهر", da(r.marketing.now), da(r.marketing.atTarget), `${da(r.marketing.perOrder)}/طلب`)}
        </tbody>
      </table>
    </div>
  );
}

// ───── الرسم: فعلي (أزرق متصل) · مخطط (برتقالي متقطع) · متوقع (أخضر مائي منقّط) · خط الهدف ─────
const C = { actual: "#257de0", plan: "#f47230", proj: "#00b894", grid: "#e5e7eb", text: "#666666", ink: "#191919" };

function GoalChart({ g, unit }: { g: Goal; unit: "count" | "da" | "decimal" }) {
  const [hover, setHover] = useState<number | null>(null);
  const months = g.path.map((p) => p.month);
  const projMap = new Map(g.projection.map((p) => [p.month, p.value]));
  const W = 760, H = 240, padL = 52, padR = 16, padT = 16, padB = 28;
  const vals = [
    ...g.path.map((p) => p.planned),
    ...g.path.flatMap((p) => (p.actual != null ? [p.actual] : [])),
    ...g.projection.map((p) => p.value),
    g.target,
    0,
  ];
  const maxV = Math.max(...vals) * 1.05 || 1;
  const minV = Math.min(...vals);
  const lo = minV < 0 ? minV * 1.05 : 0;
  const x = (i: number) => padL + (i / Math.max(1, months.length - 1)) * (W - padL - padR);
  // RTL: الزمن من اليمين إلى اليسار
  const xr = (i: number) => W - x(i) + padL - padR;
  const y = (v: number) => padT + ((maxV - v) / (maxV - lo)) * (H - padT - padB);
  const line = (pts: [number, number][]) => pts.map(([i, v], k) => `${k ? "L" : "M"}${xr(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

  const planPts = g.path.map((p, i) => [i, p.planned] as [number, number]);
  const actPts = g.path.flatMap((p, i) => (p.actual != null ? [[i, p.actual] as [number, number]] : []));
  const projPts = months.flatMap((m, i) => (projMap.has(m) ? [[i, projMap.get(m) as number] as [number, number]] : []));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (maxV - lo) * t);
  const step = Math.max(1, Math.ceil(months.length / 8));
  const h = hover != null ? g.path[hover] : null;

  return (
    <div className="rounded-xl border p-3">
      <div className="flex flex-wrap gap-4 text-xs text-gray-700 mb-2">
        <Legend color={C.actual} dash="" label="الفعلي" />
        <Legend color={C.plan} dash="6 4" label="المسار المخطط" />
        <Legend color={C.proj} dash="2 3" label="المتوقع بالاتجاه الحالي" />
        <Legend color="#9ca3af" dash="4 4" label="الهدف" />
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" style={{ direction: "ltr" }} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={C.grid} />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill={C.text}>{short(t)}</text>
            </g>
          ))}
          {months.map((m, i) => (i % step === 0 || i === months.length - 1) && (
            <text key={m} x={xr(i)} y={H - 8} textAnchor="middle" fontSize={10} fill={C.text}>{m}</text>
          ))}
          <line x1={padL} x2={W - padR} y1={y(g.target)} y2={y(g.target)} stroke="#9ca3af" strokeDasharray="4 4" />
          <path d={line(planPts)} fill="none" stroke={C.plan} strokeWidth={2} strokeDasharray="6 4" />
          {projPts.length > 1 && <path d={line(projPts)} fill="none" stroke={C.proj} strokeWidth={2} strokeDasharray="2 3" />}
          {actPts.length > 0 && <path d={line(actPts)} fill="none" stroke={C.actual} strokeWidth={2} />}
          {actPts.map(([i, v]) => <circle key={i} cx={xr(i)} cy={y(v)} r={4} fill={C.actual} stroke="#fff" strokeWidth={2} />)}
          {hover != null && <line x1={xr(hover)} x2={xr(hover)} y1={padT} y2={H - padB} stroke="#9ca3af" />}
          {months.map((m, i) => (
            <rect key={m} x={xr(i) - (W - padL - padR) / Math.max(1, months.length - 1) / 2} y={padT} width={(W - padL - padR) / Math.max(1, months.length - 1)} height={H - padT - padB} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {h && hover != null && (
          <div className="absolute top-2 left-2 bg-white border rounded-lg shadow px-3 py-2 text-xs pointer-events-none" dir="rtl">
            <div className="font-black text-gray-900 mb-1">{h.month}</div>
            <div className="flex items-center gap-1"><Swatch c={C.actual} /> الفعلي: <b>{h.actual != null ? fmt(unit, h.actual) : "—"}</b></div>
            <div className="flex items-center gap-1"><Swatch c={C.plan} /> المخطط: <b>{fmt(unit, h.planned)}</b></div>
            {projMap.has(h.month) && <div className="flex items-center gap-1"><Swatch c={C.proj} /> المتوقع: <b>{fmt(unit, projMap.get(h.month) as number)}</b></div>}
          </div>
        )}
      </div>
    </div>
  );
}

function Legend({ color, dash, label }: { color: string; dash: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width={24} height={8}><line x1={0} x2={24} y1={4} y2={4} stroke={color} strokeWidth={2} strokeDasharray={dash} /></svg>
      {label}
    </span>
  );
}
const Swatch = ({ c }: { c: string }) => <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: c }} />;

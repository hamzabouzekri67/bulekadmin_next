"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, Stamp } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { dashPost } from "@/lib/dashApi";

/**
 * بطاقة الطوابع — الإعداد العام + الإحصائيات.
 * كل محل يتشعّل وحدو من «قائمة المحلات ← تعديل». يقراها bulek_backend (service/stamp_card).
 */
type Cfg = {
  enabled: boolean;
  stampsTarget: number;
  percent: number;
  platformShare: number;
  minOrder: number;
  maxReward: number;
  /** per_order = المحل يساهم مع كل طلبية · on_redeem = دفعة وحدة عند الجائزة */
  fundMode: "per_order" | "on_redeem";
  redeemDays: number;
  inactiveDays: number;
  warnDays: number;
};
type Stats = { stores: number; cards: number; active: number; ready: number; cycles: number; redeemed: number; pending: number; credit?: number; creditStores?: number };

const FIELDS: { k: Exclude<keyof Cfg, "enabled" | "fundMode">; label: string; hint: string; min: number; max: number }[] = [
  { k: "stampsTarget", label: "عدد الطوابع", hint: "كم طلبية باش تتفتح الجائزة (عادة 5)", min: 2, max: 10 },
  { k: "percent", label: "النسبة %", hint: "من سعر الأكل لكل طلبية (بلا توصيل)", min: 1, max: 50 },
  { k: "platformShare", label: "حصة التطبيق %", hint: "0 = المحل يخلّص الكل · 100 = التطبيق يخلّص الكل", min: 0, max: 100 },
  { k: "minOrder", label: "حد أدنى للطلبية (دج)", hint: "طلبية أقل ← ما تعطيش طابع", min: 0, max: 100000 },
  { k: "maxReward", label: "سقف الجائزة (دج)", hint: "الجائزة ما تفوتش هاذ المبلغ", min: 0, max: 100000 },
  { k: "redeemDays", label: "مدة الجوائز بعد النهاية (يوم)", hint: "البرنامج انتهى ← الجوائز الجاهزة يتستعملو هاذ المدة", min: 0, max: 365 },
  { k: "inactiveDays", label: "بطاقة ما تحركتش (يوم)", hint: "حق المحل يرجعلو على البطاقات الناقصة · 0 = مطفي", min: 0, max: 365 },
  { k: "warnDays", label: "تنبيه قبل النهاية (يوم)", hint: "الزبون يشوف «البرنامج ينتهي في …»", min: 0, max: 60 },
];

export default function StampCardsPage() {
  const { user } = useUser();
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [saved, setSaved] = useState<Cfg | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    dashPost<Cfg>("/dash/stampConfig", {}).then((r) => {
      if (r?.status && r.result) {
        setCfg(r.result);
        setSaved(r.result);
      }
    });
    dashPost<Stats>("/dash/stampStats", {}).then((r) => {
      if (r?.status && r.result) setStats(r.result);
    });
  }, []);

  if (user && user.role !== "super_admin") return <p className="p-6 text-sm text-gray-500">غير مسموح.</p>;

  const save = async (next: Cfg) => {
    setBusy(true);
    setMsg(null);
    const r = await dashPost<Cfg>("/dash/saveStampConfig", next);
    setBusy(false);
    if (r?.status && r.result) {
      setCfg(r.result);
      setSaved(r.result);
      setMsg({ ok: true, text: "تم الحفظ (يتطبّق في أقل من دقيقة)" });
    } else {
      const x = r as { code?: string; field?: string } | null;
      setMsg({ ok: false, text: x?.code === "INVALID_VALUE" ? `قيمة غير صحيحة (${x.field})` : "فشل الحفظ" });
    }
  };
  const dirty = !!cfg && !!saved && (FIELDS.some((f) => cfg[f.k] !== saved[f.k]) || cfg.fundMode !== saved.fundMode);
  // مثال: 5 طلبيات × 1200 دج
  const ex = cfg ? Math.min(Math.round((cfg.stampsTarget * 1200 * cfg.percent) / 100), cfg.maxReward || Infinity) : 0;

  return (
    <div dir="rtl" className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <Stamp className="text-[#e91818]" />
        <h1 className="text-xl font-bold text-gray-800">بطاقة الطوابع · Cartes de fidélité</h1>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["محلات مشاركة", stats.stores],
            ["بطاقات نشطة", stats.active],
            ["جوائز جاهزة", stats.ready],
            ["جوائز مستعملة", stats.cycles],
            ["مجموع التخفيضات (دج)", stats.redeemed],
            ["مبالغ مجمّعة (دج)", stats.pending],
            ["كل البطاقات", stats.cards],
            [`حق المحلات (دج) · ${stats.creditStores ?? 0} محل`, stats.credit ?? 0],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-gray-500">{l}</div>
              <div className="mt-1 text-2xl font-bold text-gray-800">{Number(v).toLocaleString("fr-DZ")}</div>
            </div>
          ))}
        </div>
      )}

      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-gray-800">الإعداد العام</h2>
            <p className="mt-1 text-sm text-gray-500">
              كي يكون مطفي، حتى محل ما يعطي طوابع. كل محل يتشعّل وحدو من «قائمة المحلات ← تعديل»، ويقدر يبدّل النسبة وحصة التطبيق.
            </p>
          </div>
          {!cfg ? (
            <Loader2 size={18} className="animate-spin text-gray-400" />
          ) : (
            <button
              onClick={() => save({ ...(saved ?? cfg), enabled: !cfg.enabled })}
              disabled={busy}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${cfg.enabled ? "bg-[#e91818]" : "bg-gray-300"} disabled:opacity-60`}
            >
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${cfg.enabled ? "left-[22px]" : "left-0.5"}`} />
            </button>
          )}
        </div>

        {cfg && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FIELDS.map((f) => (
                <label key={f.k} className="block text-sm">
                  <span className="font-semibold text-gray-800">{f.label}</span>
                  <input
                    type="number"
                    min={f.min}
                    max={f.max}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#e91818] focus:outline-none"
                    value={cfg[f.k]}
                    onChange={(e) => setCfg({ ...cfg, [f.k]: Number(e.target.value) })}
                  />
                  <span className="mt-0.5 block text-xs text-gray-500">{f.hint}</span>
                </label>
              ))}
            </div>
            <label className="block text-sm">
              <span className="font-semibold text-gray-800">كيفاش يخلّص المحل الجائزة</span>
              <select
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#e91818] focus:outline-none sm:w-auto"
                value={cfg.fundMode}
                onChange={(e) => setCfg({ ...cfg, fundMode: e.target.value as Cfg["fundMode"] })}
              >
                <option value="on_redeem">دفعة وحدة كي يستعمل الزبون الجائزة</option>
                <option value="per_order">شوية مع كل طلبية (السائق يعطيه أقل)</option>
              </select>
              <span className="mt-0.5 block text-xs text-gray-500">
                {cfg.fundMode === "per_order"
                  ? "كل طلبية تجيب طابع ← المحل ياخد أقل بحصتو من الطابع، والتطبيق يسترجعها من رصيد السائق. طلبية الجائزة ← المحل ياخد ثمنو كامل والتطبيق يخلّص الجائزة."
                  : "الطلبيات العادية ← المحل ياخد ثمنو كامل. طلبية الجائزة ← يتنقصلو حصتو من الجائزة كاملة."}
                {" "}كل محل يقدر يختار وحدو من «قائمة المحلات».
              </span>
            </label>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              مثال: {cfg.stampsTarget} طلبيات × 1200 دج ← جائزة <b>{ex} دج</b> في الطلبية {cfg.stampsTarget + 1}. التطبيق يخلّص{" "}
              <b>{Math.round((ex * cfg.platformShare) / 100)} دج</b> والمحل <b>{ex - Math.round((ex * cfg.platformShare) / 100)} دج</b>
              {cfg.fundMode === "per_order"
                ? ` (مقسّمين على ${cfg.stampsTarget} طلبيات، تقريباً ${Math.round((ex - Math.round((ex * cfg.platformShare) / 100)) / cfg.stampsTarget)} دج في كل طلبية)`
                : " (مرة وحدة في طلبية الجائزة)"}
              . الجائزة
              تمنع كود البرومو في نفس الطلبية. طابع وحدة في النهار لكل محل.
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => save(cfg)}
                disabled={!dirty || busy}
                className="flex items-center gap-2 rounded-lg bg-[#e91818] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} حفظ
              </button>
              {dirty && (
                <button onClick={() => setCfg(saved)} className="text-sm text-gray-500 hover:underline">
                  إلغاء
                </button>
              )}
              {msg && <span className={`text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</span>}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

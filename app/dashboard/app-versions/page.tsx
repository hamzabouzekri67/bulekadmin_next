"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Save, ShieldCheck, Smartphone } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { dashPost } from "@/lib/dashApi";

/*
 * نسخ التطبيقات + إحصاءات مصادقة الـ socket — السوبر أدمين فقط.
 * web_backend: /dash/appVersions، /dash/saveAppVersions (service/app_versions.ts)، /dash/socketAuthStats.
 */

type Versions = Record<
  | "versionClient"
  | "versionClientAndroid"
  | "versionDriverAndroid"
  | "versionDriverIos"
  | "versionResturants"
  | "minClient"
  | "minClientAndroid",
  string
>;

interface AppStat {
  app: string;
  user?: number;
  admin?: number;
  legacy?: number;
  invalid?: number;
  phone_only?: number;
  connections: number;
  legacyPercent: number;
}

const ERR: Record<string, string> = {
  INVALID_VERSION: "صيغة النسخة: 2.6.6+115",
  INVALID_BUILD: "رقم البناء أرقام فقط (مثال 112) أو فارغ",
  MIN_ABOVE_LATEST: "الحد الأدنى أكبر من آخر نسخة منشورة",
  NOTHING_TO_SAVE: "لا يوجد تغيير",
  FORBIDDEN: "للمسؤول الأعلى فقط",
};

const APP_LABEL: Record<string, string> = {
  eats: "تطبيق الزبون",
  driver: "تطبيق السائق",
  "driver-native": "خدمة موقع السائق",
  store: "تطبيق المحل",
  dashboard: "لوحة التحكم",
  unknown: "نسخ قديمة (بلا توكن)",
};

const buildOf = (v: string) => /\+(\d+)$/.exec(v)?.[1] ?? "";

function Field({
  label,
  hint,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="font-semibold text-gray-800">{label}</span>
      <input
        className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#e91818] focus:outline-none"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mt-0.5 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

export default function AppVersionsPage() {
  const { user } = useUser();
  const [v, setV] = useState<Versions | null>(null);
  const [saved, setSaved] = useState<Versions | null>(null);
  const [stats, setStats] = useState<AppStat[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [a, s] = await Promise.all([
      dashPost<Versions>("/dash/appVersions"),
      dashPost<{ byApp: AppStat[] }>("/dash/socketAuthStats"),
    ]);
    if (a?.status && a.result) {
      setV(a.result);
      setSaved(a.result);
    }
    if (s?.status && s.result) setStats(s.result.byApp.sort((x, y) => y.connections - x.connections));
    if (!a?.status) setMsg({ ok: false, text: (a?.code && ERR[a.code]) || "فشل الاتصال بالخادم" });
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (user && user.role !== "super_admin") {
    return <p className="p-6 text-sm text-gray-500">للمسؤول الأعلى فقط.</p>;
  }

  const set = (k: keyof Versions) => (val: string) => setV((cur) => (cur ? { ...cur, [k]: val.trim() } : cur));
  const dirty = !!v && !!saved && (Object.keys(v) as (keyof Versions)[]).some((k) => v[k] !== saved[k]);
  const driverChanged =
    !!v && !!saved && (v.versionDriverAndroid !== saved.versionDriverAndroid || v.versionDriverIos !== saved.versionDriverIos);

  async function save() {
    if (!v || !saved) return;
    if (driverChanged && !confirm("تغيير نسخة السائق يُجبر كل السائقين ذوي النسخة الأقدم على التحديث. متابعة؟")) return;
    const patch: Partial<Versions> = {};
    (Object.keys(v) as (keyof Versions)[]).forEach((k) => {
      if (v[k] !== saved[k]) patch[k] = v[k];
    });
    setBusy(true);
    setMsg(null);
    const r = await dashPost<Versions>("/dash/saveAppVersions", patch);
    setBusy(false);
    if (r?.status && r.result) {
      setV(r.result);
      setSaved(r.result);
      setMsg({ ok: true, text: "تم الحفظ ✓" });
    } else {
      const field = (r as { field?: string } | null)?.field;
      setMsg({ ok: false, text: `${(r?.code && ERR[r.code]) || "فشل الحفظ"}${field ? ` (${field})` : ""}` });
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
        <Smartphone className="text-[#e91818]" /> نسخ التطبيقات · Versions des applications
      </h1>

      <ClientAssistantToggle />
      <DriverAiCallToggle />

      {/* النسخ */}
      <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        {!v ? (
          <p className="flex items-center gap-2 text-sm text-gray-400">
            <Loader2 size={16} className="animate-spin" /> جارٍ التحميل…
          </p>
        ) : (
          <>
            <div>
              <h2 className="font-bold text-gray-800">تطبيق الزبون</h2>
              <p className="mt-1 text-xs text-gray-500">
                أقل من «آخر نسخة» → اقتراح تحديث (مرة يومياً، مع زر «لاحقاً»). أقل من «الحد الأدنى» → تحديث إجباري.
                غيّر «آخر نسخة» فقط بعد نشرها في المتجر.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-gray-100 p-4">
                <p className="text-sm font-bold text-gray-700">Android</p>
                <Field
                  label="آخر نسخة"
                  hint={`رقم البناء: ${buildOf(v.versionClientAndroid) || "—"}`}
                  value={v.versionClientAndroid}
                  onChange={set("versionClientAndroid")}
                  placeholder="2.6.6+115"
                />
                <Field
                  label="الحد الأدنى (رقم البناء)"
                  hint="فارغ = لا تحديث إجباري"
                  value={v.minClientAndroid}
                  onChange={set("minClientAndroid")}
                  placeholder="112"
                />
              </div>
              <div className="space-y-3 rounded-xl border border-gray-100 p-4">
                <p className="text-sm font-bold text-gray-700">iOS</p>
                <Field
                  label="آخر نسخة"
                  hint={`رقم البناء: ${buildOf(v.versionClient) || "—"}`}
                  value={v.versionClient}
                  onChange={set("versionClient")}
                  placeholder="2.6.6+115"
                />
                <Field
                  label="الحد الأدنى (رقم البناء)"
                  hint="فارغ = لا تحديث إجباري"
                  value={v.minClient}
                  onChange={set("minClient")}
                  placeholder="112"
                />
              </div>
            </div>

            <div>
              <h2 className="font-bold text-gray-800">تطبيق السائق والمحل</h2>
              <p className="mt-1 text-xs text-amber-700">
                تنبيه: تطبيق السائق يُجبر على التحديث كل نسخة أقل من النسخة هنا.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="السائق Android" value={v.versionDriverAndroid} onChange={set("versionDriverAndroid")} />
              <Field label="السائق iOS" value={v.versionDriverIos} onChange={set("versionDriverIos")} />
              <Field label="المحل" value={v.versionResturants} onChange={set("versionResturants")} />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={save}
                disabled={busy || !dirty}
                className="inline-flex items-center gap-2 rounded-xl bg-[#e91818] px-5 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} حفظ
              </button>
              {dirty && (
                <button onClick={() => setV(saved)} className="text-sm text-gray-500 hover:underline">
                  تراجع
                </button>
              )}
              {msg && <span className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</span>}
            </div>
          </>
        )}
      </section>

      {/* مصادقة الـ socket */}
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-bold text-gray-800">
              <ShieldCheck size={18} className="text-[#e91818]" /> اتصالات الـ socket (آخر 7 أيام)
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              عندما تصبح نسبة الاتصالات بلا توكن صغيرة: ارفع «الحد الأدنى» أعلاه، ثم فعّل SOCKET_AUTH_REQUIRED=true في
              الخادم (المرحلة 3).
            </p>
          </div>
          <button onClick={load} className="rounded-lg p-2 text-gray-500 hover:bg-gray-50" title="تحديث">
            <RefreshCw size={16} />
          </button>
        </div>
        {!stats ? (
          <p className="text-sm text-gray-400">لا توجد بيانات بعد.</p>
        ) : !stats.length ? (
          <p className="text-sm text-gray-400">لا توجد اتصالات مسجلة بعد (تظهر بعد رفع الخادم الجديد).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="p-2 text-right">التطبيق</th>
                  <th className="p-2 text-right">بتوكن</th>
                  <th className="p-2 text-right">بلا توكن</th>
                  <th className="p-2 text-right">توكن قديم (هاتف)</th>
                  <th className="p-2 text-right">توكن غير صالح</th>
                  <th className="p-2 text-right">المجموع</th>
                  <th className="p-2 text-right">نسبة بلا توكن</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.app} className="border-t border-gray-50">
                    <td className="p-2 font-medium">{APP_LABEL[s.app] ?? s.app}</td>
                    <td className="p-2 text-green-700">{(s.user ?? 0) + (s.admin ?? 0)}</td>
                    <td className="p-2">{s.legacy ?? 0}</td>
                    <td className="p-2 text-amber-700">{s.phone_only ?? 0}</td>
                    <td className="p-2 text-amber-700">{s.invalid ?? 0}</td>
                    <td className="p-2">{s.connections}</td>
                    <td className="p-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          s.legacyPercent > 20
                            ? "bg-red-50 text-red-700"
                            : s.legacyPercent > 5
                              ? "bg-amber-50 text-amber-700"
                              : "bg-green-50 text-green-700"
                        }`}
                      >
                        {s.legacyPercent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}


/** Bulek AI (مساعد الزبون ✨): إظهار/إخفاء الزر في الرئيسية — يتطبّق في أقل من دقيقة، بلا تحديث التطبيق */
function ClientAssistantToggle() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    dashPost<{ enabled: boolean }>("/dash/clientAssistant", {}).then((r) => {
      if (r?.status && r.result) setEnabled(r.result.enabled);
    });
  }, []);
  const toggle = async () => {
    if (enabled === null) return;
    setBusy(true);
    setMsg(null);
    const r = await dashPost<{ enabled: boolean }>("/dash/saveClientAssistant", { enabled: !enabled });
    setBusy(false);
    if (r?.status && r.result) {
      setEnabled(r.result.enabled);
      setMsg({ ok: true, text: r.result.enabled ? "تم التشغيل (يبان في أقل من دقيقة)" : "تم الإخفاء (يختفي في أقل من دقيقة)" });
    } else {
      setMsg({ ok: false, text: "فشل الحفظ" });
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-gray-800">✨ Bulek AI · Assistant client</h2>
          <p className="mt-1 text-sm text-gray-500">
            زر المساعد الذكي في الصفحة الرئيسية عند الزبون. كي يكون مخفي، المحادثة تتمنع ثاني من السيرفر (حتى النسخ القديمة).
          </p>
        </div>
        {enabled === null ? (
          <Loader2 size={18} className="animate-spin text-gray-400" />
        ) : (
          <button
            onClick={toggle}
            disabled={busy}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? "bg-[#e91818]" : "bg-gray-300"} disabled:opacity-60`}
            title={enabled ? "ظاهر" : "مخفي"}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${enabled ? "left-[22px]" : "left-0.5"}`} />
          </button>
        )}
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );
}

/** مساعد السائق (AI): إظهار/إخفاء الزر + حدود الاستعمال (التكلفة) */
type AiCfg = { enabled: boolean; perOrder: number; perDay: number; maxMinutes: number; maxEdits: number };
const AI_FIELDS: { k: Exclude<keyof AiCfg, "enabled">; label: string; hint: string; min: number; max: number }[] = [
  { k: "perDay", label: "مكالمات لكل سائق في النهار", hint: "1 – 500", min: 1, max: 500 },
  { k: "perOrder", label: "مكالمات لكل طلبية", hint: "1 – 50", min: 1, max: 50 },
  { k: "maxMinutes", label: "مدة المكالمة القصوى (دقايق)", hint: "1 – 10", min: 1, max: 10 },
  { k: "maxEdits", label: "تعديلات لكل طلبية", hint: "1 – 50", min: 1, max: 50 },
];

function DriverAiCallToggle() {
  const [cfg, setCfg] = useState<AiCfg | null>(null);
  const [saved, setSaved] = useState<AiCfg | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    dashPost<AiCfg>("/dash/driverAiCall", {}).then((r) => {
      if (r?.status && r.result) {
        setCfg(r.result);
        setSaved(r.result);
      }
    });
  }, []);
  const save = async (next: AiCfg) => {
    setBusy(true);
    setMsg(null);
    const r = await dashPost<AiCfg>("/dash/saveDriverAiCall", next);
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
  const dirty = !!cfg && !!saved && AI_FIELDS.some((f) => cfg[f.k] !== saved[f.k]);
  // تقدير أسوأ حالة لسائق واحد في الشهر (≈ 0.04$ للدقيقة، سعر تقريبي)
  const worst = cfg ? Math.round(cfg.perDay * cfg.maxMinutes * 0.04 * 30) : 0;

  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-gray-800">📞 مساعد السائق (AI) · Assistant chauffeur</h2>
          <p className="mt-1 text-sm text-gray-500">
            زر «الزبون حب يبدّل؟» في صفحة الطلبية عند السائق. كي يكون مخفي، المكالمة تتمنع ثاني من السيرفر.
          </p>
        </div>
        {!cfg ? (
          <Loader2 size={18} className="animate-spin text-gray-400" />
        ) : (
          <button
            onClick={() => save({ ...(saved ?? cfg), enabled: !cfg.enabled })}
            disabled={busy}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${cfg.enabled ? "bg-[#e91818]" : "bg-gray-300"} disabled:opacity-60`}
            title={cfg.enabled ? "ظاهر" : "مخفي"}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${cfg.enabled ? "left-[22px]" : "left-0.5"}`} />
          </button>
        )}
      </div>

      {cfg && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AI_FIELDS.map((f) => (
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
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            أسوأ حالة لسائق واحد (يستعمل كامل الحد كل نهار): تقريباً <b>{worst}$</b> في الشهر — تقدير بسعر تقريبي، الحقيقي في Google AI Studio.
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
  );
}

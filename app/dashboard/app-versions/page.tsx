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

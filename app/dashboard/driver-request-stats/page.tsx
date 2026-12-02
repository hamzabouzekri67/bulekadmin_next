"use client";

import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";

/** إحصاءات «اطلب سائق» في Bulek Eats: من يرى البطاقة، من يضغط، من يفتح النموذج، من يرسل — web_backend service/driver_request_stats.ts */

type Funnel = Record<string, { count: number; clients: number }>;
interface ClientRow {
  clientId: string;
  name: string;
  phone: string;
  first: string;
  last: string;
  taps: number;
  forms: number;
  submits: number;
  errand: number;
  send: number;
  lastEvent: string;
  orders: number;
  completed: number;
}
interface Stats {
  days: number;
  funnel: Funnel;
  sources: { source: string; count: number }[];
  created: { mode: string | null; status: string | null; n: number }[];
  promos?: { kind: string; n: number; total: number }[];
  clients: ClientRow[];
}

const STEPS: [string, string, string][] = [
  ["card_view", "رأوا البطاقة", "👀"],
  ["tap", "ضغطوا (البطاقة أو الزر)", "👆"],
  ["form_open", "فتحوا النموذج", "📝"],
  ["quote_ok", "ظهر لهم السعر", "💰"],
  ["submit", "أرسلوا طلباً", "🚀"],
];
const SOURCE: Record<string, string> = {
  card: "البطاقة (الرئيسية)",
  card_errand: "زر «اشتري لي» في البطاقة",
  card_send: "زر «أرسل شيئاً» في البطاقة",
  center: "الزر الأوسط",
  active: "متابعة طلب جارٍ",
};
const EVENT: Record<string, string> = {
  card_tap: "ضغط البطاقة",
  center_tap: "ضغط الزر الأوسط",
  mode_open: "اختار الخدمة",
  form_open: "فتح النموذج",
  quote_ok: "رأى السعر",
  submit: "أرسل طلباً",
};

export default function DriverRequestStatsPage() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setData(null);
    const r = await dashPost<Stats>("/dash/driverRequestStats", { days });
    if (r?.status && r.result) {
      setData(r.result);
      setError("");
    } else setError("فشل التحميل");
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const f = data?.funnel ?? {};
  const tapClients = (f.card_tap?.clients ?? 0) + (f.center_tap?.clients ?? 0);
  const value = (k: string) => (k === "tap" ? { count: (f.card_tap?.count ?? 0) + (f.center_tap?.count ?? 0), clients: tapClients } : f[k] ?? { count: 0, clients: 0 });
  const top = Math.max(1, value("card_view").clients, tapClients);
  const createdTotal = (data?.created ?? []).reduce((s, c) => s + c.n, 0);
  const completed = (data?.created ?? []).filter((c) => c.status === "completed").reduce((s, c) => s + c.n, 0);

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <h1 className="text-xl font-black text-gray-900">🛍️ إحصاءات «اطلب سائق»</h1>
        <div className="ms-auto flex bg-white border border-gray-200 rounded-full p-1">
          {[1, 7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`px-3 py-1.5 rounded-full text-sm font-bold ${days === d ? "bg-black text-white" : "text-gray-600"}`}>
              {d === 1 ? "اليوم" : `${d} يوماً`}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-red-600 font-bold text-sm mb-3">{error}</p>}
      {!data ? (
        <p className="text-gray-400 text-sm">…</p>
      ) : (
        <>
          {/* القمع */}
          <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-5">
            <h2 className="font-extrabold mb-3">القمع (زبائن مختلفون)</h2>
            <div className="space-y-2">
              {STEPS.map(([k, label, icon]) => {
                const v = value(k);
                return (
                  <div key={k} className="flex items-center gap-3">
                    <span className="w-44 shrink-0 text-sm font-bold">
                      {icon} {label}
                    </span>
                    <div className="flex-1 h-8 bg-gray-100 rounded-lg overflow-hidden">
                      <div className="h-full bg-red-500/80 rounded-lg transition-all" style={{ width: `${Math.max(2, (v.clients / top) * 100)}%` }} />
                    </div>
                    <span className="w-28 shrink-0 text-sm text-end">
                      <b>{v.clients}</b> زبون · {v.count} مرة
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <Kpi label="طلبات منشأة" v={createdTotal} />
              <Kpi label="طلبات مُسلّمة" v={completed} />
              <Kpi label="من رأى → ضغط" v={pct(tapClients, value("card_view").clients)} />
              <Kpi label="من ضغط → أرسل" v={pct(value("submit").clients, tapClients)} />
            </div>
          </div>

          {/* مصادر الدخول */}
          <div className="grid md:grid-cols-2 gap-4 mb-5">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <h2 className="font-extrabold mb-3">من أين يدخلون؟</h2>
              {data.sources.length === 0 && <p className="text-gray-400 text-sm">—</p>}
              {data.sources.map((s) => (
                <div key={s.source} className="flex justify-between text-sm py-1.5 border-b border-gray-50">
                  <span>{SOURCE[s.source] ?? s.source}</span>
                  <b>{s.count}</b>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <h2 className="font-extrabold mb-3">الطلبات حسب النوع والحالة</h2>
              {data.created.length === 0 && <p className="text-gray-400 text-sm">لا طلبات بعد</p>}
              {data.created.map((c, i) => (
                <div key={i} className="flex justify-between text-sm py-1.5 border-b border-gray-50">
                  <span>
                    {c.mode === "errand" ? "🛍️ اشتري لي" : "📦 أرسل شيئاً"} · {c.status}
                  </span>
                  <b>{c.n}</b>
                </div>
              ))}
            </div>
          </div>

          {/* العروض */}
          {(data.promos ?? []).length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-5">
              <h2 className="font-extrabold mb-3">🎁 العروض (طلبات مُسلّمة)</h2>
              {(data.promos ?? []).map((p) => (
                <div key={p.kind} className="flex justify-between text-sm py-1.5 border-b border-gray-50">
                  <span>
                    {p.kind === "first" ? "أول طلب" : p.kind === "campaign" ? "حملة" : p.kind} · {p.n} طلب
                  </span>
                  <b>تحمّلت المنصة {p.total}</b>
                </div>
              ))}
            </div>
          )}

          {/* الزبائن */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
            <h2 className="font-extrabold p-4 pb-2">الزبائن الذين تفاعلوا ({data.clients.length})</h2>
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500 bg-gray-50">
                <tr>
                  <th className="p-2 text-start">الزبون</th>
                  <th className="p-2">ضغطات</th>
                  <th className="p-2">نماذج</th>
                  <th className="p-2">🛍️ / 📦</th>
                  <th className="p-2">طلبات (مُسلّمة)</th>
                  <th className="p-2 text-start">آخر نشاط</th>
                </tr>
              </thead>
              <tbody>
                {data.clients.map((c) => (
                  <tr key={c.clientId} className={`border-t border-gray-50 ${c.orders === 0 && c.forms > 0 ? "bg-amber-50/50" : ""}`}>
                    <td className="p-2">
                      <p className="font-bold">{c.name || "—"}</p>
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="text-xs text-gray-500" dir="ltr">
                          {c.phone}
                        </a>
                      )}
                    </td>
                    <td className="p-2 text-center">{c.taps}</td>
                    <td className="p-2 text-center">{c.forms}</td>
                    <td className="p-2 text-center">
                      {c.errand} / {c.send}
                    </td>
                    <td className="p-2 text-center font-bold">
                      {c.orders} ({c.completed})
                    </td>
                    <td className="p-2 text-xs text-gray-600">
                      {EVENT[c.lastEvent] ?? c.lastEvent} · {new Date(c.last).toLocaleString("ar-DZ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-gray-400 p-3">🟨 صف مظلل: فتح النموذج ولم يُرسل طلباً — مرشح للتواصل معه.</p>
          </div>
        </>
      )}
    </div>
  );
}

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

function Kpi({ label, v }: { label: string; v: number | string }) {
  return (
    <div className="bg-gray-50 rounded-xl p-3">
      <p className="text-xl font-black">{v}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );
}

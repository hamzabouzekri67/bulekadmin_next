"use client";

import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";

/**
 * «الإعلانات»: شحال جاب كل إعلان (utm_campaign في deep link تاع Meta).
 * أول إعلان يتحفظ على الزبون مرة وحدة، وكل طلبياتو تتحسب لنفس الإعلان (web_backend service/ad_report.ts).
 */

interface Row {
  campaign: string;
  source: string;
  newClients: number;
  buyers: number;
  orders: number;
  food: number;
  grandTotal: number;
  platformGross: number;
}
interface Res {
  days: number;
  rows: Row[];
}

const da = (n: number) => `${Math.round(n).toLocaleString("fr-DZ")} DA`;
const PERIODS: [number, string][] = [
  [7, "7 أيام"],
  [30, "30 يوماً"],
  [90, "90 يوماً"],
  [0, "الكل"],
];

export default function AdReportPage() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setRows(null);
    const r = await dashPost<Res>("/dash/adReport", { days });
    if (r?.status && r.result) {
      setRows(r.result.rows);
      setError("");
    } else setError("فشل التحميل");
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const total = (rows ?? []).reduce(
    (a, r) => ({
      newClients: a.newClients + r.newClients,
      buyers: a.buyers + r.buyers,
      orders: a.orders + r.orders,
      grandTotal: a.grandTotal + r.grandTotal,
      platformGross: a.platformGross + r.platformGross,
    }),
    { newClients: 0, buyers: 0, orders: 0, grandTotal: 0, platformGross: 0 },
  );

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <h1 className="text-xl font-black text-gray-900">📣 الإعلانات</h1>
        <div className="ms-auto flex bg-white border border-gray-200 rounded-full p-1">
          {PERIODS.map(([d, label]) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-full text-sm font-bold ${days === d ? "bg-black text-white" : "text-gray-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        حسب <code>utm_campaign</code> في رابط الإعلان. كل زبون يتحسب لأول إعلان جابو، وطلبياتو المكتملة الكل تتحسب لنفس الإعلان.
      </p>
      {error && <p className="text-red-600 font-bold text-sm mb-3">{error}</p>}

      <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="text-start p-3">الإعلان</th>
              <th className="p-3">المصدر</th>
              <th className="p-3">زبائن جداد</th>
              <th className="p-3">طلبوا</th>
              <th className="p-3">طلبيات مكتملة</th>
              <th className="p-3">المبلغ (الزبون)</th>
              <th className="p-3">مدخول المنصة</th>
            </tr>
          </thead>
          <tbody>
            {!rows && (
              <tr>
                <td colSpan={7} className="p-4 text-gray-400">…</td>
              </tr>
            )}
            {rows?.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4 text-gray-400">
                  لا توجد بيانات بعد — زيد <code>utm_campaign</code> في روابط الإعلانات (نسخة التطبيق الجديدة).
                </td>
              </tr>
            )}
            {rows?.map((r) => (
              <tr key={r.campaign} className="border-t border-gray-100">
                <td className="p-3 font-bold text-gray-900" dir="ltr">{r.campaign}</td>
                <td className="p-3 text-center text-gray-500" dir="ltr">{r.source || "—"}</td>
                <td className="p-3 text-center">{r.newClients}</td>
                <td className="p-3 text-center">{r.buyers}</td>
                <td className="p-3 text-center font-bold">{r.orders}</td>
                <td className="p-3 text-center">{da(r.grandTotal)}</td>
                <td className="p-3 text-center text-green-700 font-bold">{da(r.platformGross)}</td>
              </tr>
            ))}
            {!!rows?.length && (
              <tr className="border-t-2 border-gray-200 bg-gray-50 font-black">
                <td className="p-3">المجموع</td>
                <td className="p-3" />
                <td className="p-3 text-center">{total.newClients}</td>
                <td className="p-3 text-center">{total.buyers}</td>
                <td className="p-3 text-center">{total.orders}</td>
                <td className="p-3 text-center">{da(total.grandTotal)}</td>
                <td className="p-3 text-center text-green-700">{da(total.platformGross)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

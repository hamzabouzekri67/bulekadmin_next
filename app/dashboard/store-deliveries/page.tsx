"use client";

import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";

/** متابعة «طلب سائق من المحل» (STORE_DELIVERY) — web_backend service/store_deliveries.ts */

interface Row {
  _id: string;
  TrackingId: string;
  ville: string;
  status: string;
  reason: string | null;
  createdAt: string;
  store: { name: string; debt: number };
  customer: { name: string; phone: string };
  driver: string | null;
  goodsAmount: number;
  price: number;
  suggestedPrice: number | null;
  currency: string;
  money: { payStore: number; collect: number; driverOwes: number; storeCommission: number; driverCommission: number } | null;
  offers: { driver: string; price: number; status: string; at: string }[];
  priceHistory: { price: number; by: string; at: string }[];
  cancel: { fee: number; meters: number; reason?: string } | null;
}

const STATUS: Record<string, [string, string]> = {
  pending: ["نبحث عن سائق", "bg-blue-50 text-blue-700"],
  prepare: ["السائق في الطريق للمحل", "bg-teal-50 text-teal-700"],
  pickup: ["في الطريق للزبون", "bg-indigo-50 text-indigo-700"],
  completed: ["سُلّمت", "bg-green-50 text-green-700"],
  rejected: ["انتهت", "bg-gray-100 text-gray-600"],
};
const BY: Record<string, string> = { store: "المحل", driver: "عرض سائق", accept: "قبول" };

export default function StoreDeliveriesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await dashPost<{ rows: Row[]; pages: number }>("/dash/storeDeliveries", { status, page });
    setLoading(false);
    if (r?.status && r.result) {
      setRows(r.result.rows);
      setPages(r.result.pages);
      setError("");
    } else setError(r?.code === "FORBIDDEN" ? "لا صلاحية على هذه المنطقة" : "فشل التحميل");
  }, [status, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl font-black text-gray-900">🏪 طلبات سائقي المحلات</h1>
        <select
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
        >
          <option value="">كل الحالات</option>
          {Object.entries(STATUS).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="text-red-600 text-sm font-bold mb-3">{error}</p>}
      {loading ? (
        <p className="text-gray-400 text-sm">...</p>
      ) : rows.length === 0 ? (
        <p className="text-gray-400 text-sm py-10 text-center">لا توجد طلبات</p>
      ) : (
        <div className="space-y-2">
          {rows.map((o) => {
            const [label, cls] = STATUS[o.status] ?? [o.status, "bg-gray-100"];
            const why =
              o.status === "rejected" ? (o.reason === "STORE_CANCELLED" ? "ألغاها المحل" : o.reason === "ORDER_IGNORED" ? "لا سائق" : o.reason) : null;
            return (
              <div key={o._id} className="bg-white rounded-2xl border border-gray-100 p-3">
                <button className="w-full text-right" onClick={() => setOpen(open === o._id ? null : o._id)}>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-bold text-gray-900">{o.store.name}</span>
                    <span className="text-gray-400">→</span>
                    <span>{o.customer.name}</span>
                    <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${cls}`}>
                      {label}
                      {why ? ` · ${why}` : ""}
                    </span>
                    <span className="mr-auto text-xs text-gray-400">
                      #{o.TrackingId} · {o.ville} · {new Date(o.createdAt).toLocaleString("ar-DZ")}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-gray-600 flex flex-wrap gap-x-4">
                    <span>
                      التوصيل: <b>{o.price}</b> {o.currency}
                      {o.suggestedPrice ? ` (مقترح ${o.suggestedPrice})` : ""}
                    </span>
                    <span>البضاعة: {o.goodsAmount}</span>
                    {o.driver && <span>السائق: {o.driver}</span>}
                    {o.offers.length > 0 && <span>{o.offers.length} عرض</span>}
                    {o.cancel?.fee ? <span className="text-amber-700 font-bold">تعويض السائق {o.cancel.fee}</span> : null}
                  </div>
                </button>
                {open === o._id && (
                  <div className="mt-3 grid md:grid-cols-3 gap-3 text-xs">
                    <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                      <p className="font-bold text-gray-700">المال</p>
                      {o.money ? (
                        <>
                          <p>السائق يدفع للمحل: {o.money.payStore}</p>
                          <p>يحصّل من الزبون: {o.money.collect}</p>
                          <p>
                            خُصم من السائق: {o.money.driverOwes} ({o.money.storeCommission} محل + {o.money.driverCommission} سائق)
                          </p>
                        </>
                      ) : (
                        <p className="text-gray-400">لم يُتفق بعد</p>
                      )}
                      <p className="pt-1">هاتف الزبون: {o.customer.phone}</p>
                      {o.store.debt > 0 && <p className="text-amber-700">دين تعويضات على المحل: {o.store.debt}</p>}
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                      <p className="font-bold text-gray-700">العروض</p>
                      {o.offers.length === 0 && <p className="text-gray-400">—</p>}
                      {o.offers.map((f, i) => (
                        <p key={i}>
                          {f.driver}: <b>{f.price}</b> · {f.status === "chosen" ? "✅ اختير" : f.status === "rejected" ? "رُفض" : "مفتوح"}
                        </p>
                      ))}
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                      <p className="font-bold text-gray-700">تاريخ السعر</p>
                      {o.priceHistory.map((h, i) => (
                        <p key={i}>
                          {new Date(h.at).toLocaleTimeString("ar-DZ")} — {h.price} ({BY[h.by] ?? h.by})
                        </p>
                      ))}
                      {o.cancel && (
                        <p className="pt-1 text-gray-600">
                          إلغاء: قطع السائق {o.cancel.meters} م{o.cancel.reason ? ` — ${o.cancel.reason}` : ""}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {pages > 1 && (
        <div className="flex justify-center gap-2 mt-4">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1 rounded-lg border disabled:opacity-40">
            ‹
          </button>
          <span className="text-sm px-2 py-1">
            {page} / {pages}
          </span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="px-3 py-1 rounded-lg border disabled:opacity-40">
            ›
          </button>
        </div>
      )}
    </div>
  );
}

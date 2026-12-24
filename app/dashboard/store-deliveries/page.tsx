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
  requester?: "store" | "client";
  mode?: "errand" | "send" | null;
  client?: { name: string; phone: string; debt: number } | null;
  pickup?: { name: string; phone: string; address?: string; coordinates?: number[] | null };
  errand?: { list?: string; photo?: string; budget?: number; anyShop?: boolean; shopName?: string; actualGoods?: number | null; receiptPhoto?: string; receiptType?: "receipt" | "goods" } | null;
  send?: { desc?: string; photo?: string; size?: string; payer?: "sender" | "receiver" } | null;
  customer: { name: string; phone: string; address?: string; notes?: string; coordinates?: number[] | null };
  driver: string | null;
  driverInfo?: { id: string; phone: string; balance: number } | null;
  steps?: Record<string, boolean>;
  problem?: { open: boolean; reason: string; note?: string; at: string } | null;
  vehicleType?: string;
  distanceKm?: number | null;
  acceptedAt?: string | null;
  completedAt?: string | null;
  rejectedAt?: string | null;
  goodsAmount: number;
  price: number;
  suggestedPrice: number | null;
  currency: string;
  money: { payStore: number; collect: number; driverOwes: number; storeCommission: number; driverCommission: number; serviceFee?: number } | null;
  offers: { driver: string; price: number; status: string; at: string }[];
  priceHistory: { price: number; by: string; at: string }[];
  cancel: { fee: number; meters: number; reason?: string; by?: string; chargeTo?: string; revoked?: { at: string; reason: string; fee: number } } | null;
}

const PROBLEM: Record<string, string> = {
  no_answer: "📵 الزبون لا يرد",
  wrong_address: "📍 العنوان خاطئ",
  shop_closed: "🔒 المحل مغلق",
  not_available: "🚫 المنتجات غير متوفرة",
  vehicle: "🛵 عطل / طارئ",
  other: "❓ سبب آخر",
};
const STEPS: [string, string][] = [
  ["ACCEPTED", "قبول"],
  ["AT_STORE", "عند المحل"],
  ["BOUGHT", "اشترى"],
  ["PICKED_UP", "استلم"],
  ["AT_CUSTOMER", "عند الزبون"],
  ["DELIVERED", "سُلّم"],
];
const CANCEL_ERR: Record<string, string> = {
  REASON_REQUIRED: "اكتب سبب الإلغاء",
  INVALID_AMOUNT: "مبلغ غير صالح",
  NO_DRIVER: "لا سائق مُسند لتعويضه",
  INVALID_CHARGE: "اختيار غير صالح لمن يتحمل التعويض",
  NOT_CANCELLABLE: "الطلب انتهى أو تغيّرت حالته — حدّث الصفحة",
  FORBIDDEN: "لا صلاحية على هذه المنطقة",
  NOT_FOUND: "الطلب غير موجود",
};
const mapLink = (c?: number[] | null) => (c && c.length === 2 ? `https://maps.google.com/?q=${c[1]},${c[0]}` : null);

const STATUS: Record<string, [string, string]> = {
  pending: ["نبحث عن سائق", "bg-blue-50 text-blue-700"],
  prepare: ["السائق في الطريق للمحل", "bg-teal-50 text-teal-700"],
  pickup: ["في الطريق للزبون", "bg-indigo-50 text-indigo-700"],
  completed: ["سُلّمت", "bg-green-50 text-green-700"],
  rejected: ["انتهت", "bg-gray-100 text-gray-600"],
};
const BY: Record<string, string> = { store: "المحل", client: "الزبون", driver: "عرض سائق", accept: "قبول" };

export default function StoreDeliveriesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState("");
  // محلات (طلب سائق من المحل) أو زبائن (Bulek Eats: اشتري لي / أرسل شيئاً)
  const [who, setWho] = useState<"store" | "client">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("who") === "client" ? "client" : "store",
  );
  const [mode, setMode] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  // بلاغات السائقين + نافذة الإلغاء
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [openProblems, setOpenProblems] = useState(0);
  const [cancelRow, setCancelRow] = useState<Row | null>(null);
  const [budgetRow, setBudgetRow] = useState<Row | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await dashPost<{ rows: Row[]; pages: number; openProblems?: number }>("/dash/storeDeliveries", {
      status,
      page,
      requester: who,
      mode: who === "client" ? mode : "",
      problem: onlyProblems,
    });
    setLoading(false);
    if (r?.status && r.result) {
      setRows(r.result.rows);
      setPages(r.result.pages);
      setOpenProblems(r.result.openProblems ?? 0);
      setError("");
    } else setError(r?.code === "FORBIDDEN" ? "لا صلاحية على هذه المنطقة" : "فشل التحميل");
  }, [status, page, who, mode, onlyProblems]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl font-black text-gray-900">{who === "store" ? "🏪 طلبات سائقي المحلات" : "🛍️ طلبات سائقي الزبائن"}</h1>
        <div className="flex bg-white border border-gray-200 rounded-full p-1">
          {(["store", "client"] as const).map((k) => (
            <button
              key={k}
              onClick={() => {
                setWho(k);
                setPage(1);
                setOpen(null);
              }}
              className={`px-4 py-1.5 rounded-full text-sm font-bold ${who === k ? "bg-black text-white" : "text-gray-600"}`}
            >
              {k === "store" ? "محلات" : "زبائن"}
            </button>
          ))}
        </div>
        {who === "client" && (
          <select
            className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm"
            value={mode}
            onChange={(e) => {
              setPage(1);
              setMode(e.target.value);
            }}
          >
            <option value="">كل الأنواع</option>
            <option value="errand">🛍️ اشتري لي</option>
            <option value="send">📦 أرسل شيئاً</option>
          </select>
        )}
        <button
          onClick={() => {
            setPage(1);
            setOnlyProblems(!onlyProblems);
          }}
          className={`px-3 py-2 rounded-xl text-sm font-bold border ${onlyProblems ? "bg-orange-600 text-white border-orange-600" : "bg-white border-gray-200 text-orange-700"}`}
        >
          ⚠️ بلاغات السائقين{openProblems > 0 ? ` (${openProblems})` : ""}
        </button>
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
              o.status === "rejected" ? (o.reason === "STORE_CANCELLED" ? (o.requester === "client" ? "ألغاها الزبون" : "ألغاها المحل") : o.reason === "ORDER_IGNORED" ? "لا سائق" : o.reason === "ADMIN_CANCELLED" ? "ألغتها الإدارة" : o.reason) : null;
            const active = ["pending", "prepare", "pickup"].includes(o.status);
            return (
              <div key={o._id} className="bg-white rounded-2xl border border-gray-100 p-3">
                <button className="w-full text-right" onClick={() => setOpen(open === o._id ? null : o._id)}>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {o.requester === "client" ? (
                      <span className="font-bold text-gray-900">
                        {o.mode === "errand" ? "🛍️" : "📦"} {o.client?.name || "زبون"} · {o.pickup?.name}
                      </span>
                    ) : (
                      <span className="font-bold text-gray-900">{o.store.name}</span>
                    )}
                    <span className="text-gray-400">→</span>
                    <span>{o.customer.name}</span>
                    <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${cls}`}>
                      {label}
                      {why ? ` · ${why}` : ""}
                    </span>
                    {o.problem?.open && (
                      <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-orange-100 text-orange-700">
                        ⚠️ {PROBLEM[o.problem.reason] ?? o.problem.reason}
                      </span>
                    )}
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
                    {o.cancel?.fee ? (
                      <span className={`font-bold ${o.cancel.revoked ? "text-gray-400 line-through" : "text-amber-700"}`}>تعويض السائق {o.cancel.fee}</span>
                    ) : null}
                    {o.cancel?.revoked ? <span className="text-red-600 font-bold">سُحب التعويض</span> : null}
                  </div>
                </button>
                {open === o._id && (
                  <div className="mt-3 space-y-3 text-xs">
                    {o.problem?.open && (
                      <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 flex flex-wrap items-center gap-2">
                        <span className="font-bold text-orange-800">⚠️ بلاغ السائق: {PROBLEM[o.problem.reason] ?? o.problem.reason}</span>
                        {o.problem.note && <span className="text-orange-900">— {o.problem.note}</span>}
                        <span className="text-orange-600">{new Date(o.problem.at).toLocaleString("ar-DZ")}</span>
                        <button
                          className="ms-auto px-3 py-1 rounded-lg bg-white border border-orange-300 font-bold text-orange-700"
                          onClick={async () => {
                            const r = await dashPost("/dash/resolveStoreDeliveryProblem", { orderId: o._id });
                            if (r?.status) load();
                          }}
                        >
                          ✔️ تمت المعالجة (الطلب يستمر)
                        </button>
                      </div>
                    )}
                    {/* كل الأطراف والمراحل */}
                    <div className="grid md:grid-cols-3 gap-3">
                      <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                        <p className="font-bold text-gray-700">🛵 السائق</p>
                        {o.driverInfo ? (
                          <>
                            <p>{o.driver}</p>
                            <p>
                              <a href={`tel:${o.driverInfo.phone}`} dir="ltr" className="text-blue-600">
                                {o.driverInfo.phone}
                              </a>
                            </p>
                            <p>الرصيد: {o.driverInfo.balance}</p>
                          </>
                        ) : (
                          <p className="text-gray-400">لم يُسند</p>
                        )}
                        <p className="pt-1">
                          المركبة: {o.vehicleType || "—"} · {o.distanceKm ?? "—"} كم
                        </p>
                      </div>
                      <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                        <p className="font-bold text-gray-700">📍 الاستلام ← التوصيل</p>
                        <p>
                          {o.pickup?.name}
                          {o.pickup?.phone ? (
                            <>
                              {" "}
                              · <span dir="ltr">{o.pickup.phone}</span>
                            </>
                          ) : null}
                        </p>
                        {o.pickup?.address && <p className="text-gray-500">{o.pickup.address}</p>}
                        {mapLink(o.pickup?.coordinates) && (
                          <a href={mapLink(o.pickup?.coordinates)!} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                            خريطة الاستلام
                          </a>
                        )}
                        <p className="pt-1">
                          {o.customer.name} · <span dir="ltr">{o.customer.phone}</span>
                        </p>
                        {o.customer.address && <p className="text-gray-500">{o.customer.address}</p>}
                        {o.customer.notes && <p className="text-gray-500">📝 {o.customer.notes}</p>}
                        {mapLink(o.customer.coordinates) && (
                          <a href={mapLink(o.customer.coordinates)!} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                            خريطة التوصيل
                          </a>
                        )}
                      </div>
                      <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                        <p className="font-bold text-gray-700">⏱️ المراحل</p>
                        <p>أُنشئ: {new Date(o.createdAt).toLocaleString("ar-DZ")}</p>
                        <div className="flex flex-wrap gap-1 py-1">
                          {STEPS.filter(([k]) => k !== "BOUGHT" || o.mode === "errand").map(([k, l]) => (
                            <span key={k} className={`rounded-full px-2 py-0.5 ${o.steps?.[k] ? "bg-green-100 text-green-800 font-bold" : "bg-gray-200 text-gray-500"}`}>
                              {o.steps?.[k] ? "✓ " : ""}
                              {l}
                            </span>
                          ))}
                        </div>
                        {o.acceptedAt && <p>قُبل: {new Date(o.acceptedAt).toLocaleString("ar-DZ")}</p>}
                        {o.completedAt && <p>سُلّم: {new Date(o.completedAt).toLocaleString("ar-DZ")}</p>}
                        {o.rejectedAt && <p>انتهى: {new Date(o.rejectedAt).toLocaleString("ar-DZ")}</p>}
                        {o.cancel?.by === "admin" && (
                          <p className="text-red-700 font-bold pt-1">
                            ألغته الإدارة: {o.cancel.reason}
                            {o.cancel.fee ? ` · تعويض السائق ${o.cancel.fee} (${o.cancel.chargeTo === "client" ? "على الزبون" : o.cancel.chargeTo === "store" ? "على المحل" : "على التطبيق"})` : ""}
                          </p>
                        )}
                        {active && o.mode === "errand" && o.errand && !o.steps?.BOUGHT && (
                          <button
                            className="mt-2 w-full px-3 py-2 rounded-lg bg-emerald-600 text-white font-bold"
                            onClick={() => setBudgetRow(o)}
                          >
                            💰 رفع ميزانية المشتريات
                          </button>
                        )}
                        {active && (
                          <button
                            className="mt-2 w-full px-3 py-2 rounded-lg bg-red-600 text-white font-bold"
                            onClick={() => setCancelRow(o)}
                          >
                            ❌ إلغاء الطلب (الإدارة)
                          </button>
                        )}
                      </div>
                    </div>
                  <div className="grid md:grid-cols-3 gap-3">
                    <div className="bg-gray-50 rounded-xl p-3 space-y-1">
                      <p className="font-bold text-gray-700">المال</p>
                      {o.money ? (
                        <>
                          <p>السائق يدفع للمحل: {o.money.payStore}</p>
                          <p>يحصّل من الزبون: {o.money.collect}</p>
                          <p>
                            خُصم من السائق: {o.money.driverOwes} (
                            {o.requester === "client"
                              ? `${o.money.driverCommission} عمولة + ${o.money.serviceFee ?? 0} رسوم خدمة`
                              : `${o.money.storeCommission} محل + ${o.money.driverCommission} سائق`}
                            )
                          </p>
                        </>
                      ) : (
                        <p className="text-gray-400">لم يُتفق بعد</p>
                      )}
                      <p className="pt-1">هاتف الزبون: {o.customer.phone}</p>
                      {o.requester !== "client" && o.store.debt > 0 && <p className="text-amber-700">دين تعويضات على المحل: {o.store.debt}</p>}
                      {o.requester === "client" && o.client && (
                        <>
                          <p>
                            الزبون: {o.client.name} · <span dir="ltr">{o.client.phone}</span>
                          </p>
                          {o.client.debt > 0 && <p className="text-amber-700">دين تعويضات على الزبون: {o.client.debt}</p>}
                        </>
                      )}
                      {o.mode === "errand" && o.errand && (
                        <div className="pt-2 border-t border-gray-200 mt-2 space-y-1">
                          <p className="font-bold">🛍️ اشتري لي — {o.errand.anyShop ? "أي محل قريب" : o.errand.shopName || "محل محدد"}</p>
                          {o.errand.list && <p className="whitespace-pre-wrap">{o.errand.list}</p>}
                          {o.errand.photo && (
                            <a href={o.errand.photo} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                              صورة القائمة
                            </a>
                          )}
                          <p>الميزانية: {o.errand.budget}</p>
                          {o.errand.actualGoods != null && <p className="font-bold">المبلغ الفعلي: {o.errand.actualGoods}</p>}
                          {o.errand.receiptPhoto && (
                            <a href={o.errand.receiptPhoto} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                              {o.errand.receiptType === "goods" ? "🛍️ صورة المشتريات (لا توجد فاتورة)" : "🧾 الفاتورة"}
                            </a>
                          )}
                        </div>
                      )}
                      {o.mode === "send" && o.send && (
                        <div className="pt-2 border-t border-gray-200 mt-2 space-y-1">
                          <p className="font-bold">📦 {o.send.desc}</p>
                          <p>
                            الحجم: {o.send.size === "large" ? "كبير" : o.send.size === "medium" ? "متوسط" : "صغير"} · يدفع:{" "}
                            {o.send.payer === "sender" ? "المرسل" : "المستلم"}
                          </p>
                          {o.pickup?.phone && (
                            <p>
                              المرسل: {o.pickup.name} · <span dir="ltr">{o.pickup.phone}</span>
                            </p>
                          )}
                          {o.send.photo && (
                            <a href={o.send.photo} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                              صورة
                            </a>
                          )}
                        </div>
                      )}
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
                      {/* سحب تعويض الإلغاء: يُخصم من رصيد السائق ويُمحى الدين من الزبون / المحل */}
                      {o.status === "rejected" && (o.cancel?.fee ?? 0) > 0 && (
                        o.cancel?.revoked ? (
                          <p className="pt-1 text-red-700 font-bold">
                            سُحب التعويض ({o.cancel.revoked.fee}) — {o.cancel.revoked.reason} · {new Date(o.cancel.revoked.at).toLocaleString("ar-DZ")}
                          </p>
                        ) : (
                          <button
                            className="mt-2 w-full px-3 py-2 rounded-lg border border-red-300 bg-white text-red-700 font-bold"
                            onClick={async () => {
                              const reason = window.prompt(`سبب سحب تعويض ${o.cancel!.fee} ${o.currency} من السائق؟`)?.trim() ?? "";
                              if (reason.length < 3) return;
                              if (!window.confirm(`سيُخصم ${o.cancel!.fee} ${o.currency} من رصيد السائق ويُلغى الدين المقابل. متأكد؟`)) return;
                              const r = await dashPost("/dash/revokeStoreDeliveryCompensation", { orderId: o._id, reason });
                              if (r?.status) load();
                              else
                                window.alert(
                                  r?.code === "ALREADY_REVOKED" ? "سُحب التعويض من قبل" : r?.code === "FORBIDDEN" ? "لا صلاحية على هذه المنطقة" : "تعذّر سحب التعويض",
                                );
                            }}
                          >
                            ↩️ سحب التعويض من السائق
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {budgetRow && <BudgetDialog row={budgetRow} onClose={() => setBudgetRow(null)} onDone={() => { setBudgetRow(null); load(); }} />}
      {cancelRow && <CancelDialog row={cancelRow} onClose={() => setCancelRow(null)} onDone={() => { setCancelRow(null); load(); }} />}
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

const BUDGET_ERR: Record<string, string> = {
  INVALID_AMOUNT: "مبلغ غير صالح",
  REASON_REQUIRED: "السبب إلزامي",
  BUDGET_NOT_HIGHER: "الميزانية الجديدة يجب أن تكون أكبر من الحالية",
  ABOVE_MAX_BUDGET: "تتجاوز أقصى ميزانية مشتريات في المنطقة",
  ALREADY_BOUGHT: "السائق أكّد الشراء بالفعل",
  NOT_ACTIVE: "الطلب لم يعد جارياً",
  NOT_ERRAND: "ليس طلب «اشتري لي»",
  FORBIDDEN: "خارج مدنك",
  NOT_FOUND: "الطلب غير موجود",
};

/** اشتري لي: رفع ميزانية المشتريات بعد موافقة الزبون — web_backend adminRaiseErrandBudget */
function BudgetDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const old = row.errand?.budget ?? 0;
  const [budget, setBudget] = useState(String(old));
  const [reason, setReason] = useState("الزبون وافق هاتفياً");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const n = Math.floor(Number(budget) || 0);

  const submit = async () => {
    setBusy(true);
    setErr("");
    const r = await dashPost("/dash/adminRaiseErrandBudget", { orderId: row._id, budget: n, reason });
    setBusy(false);
    if (r?.status) onDone();
    else setErr(BUDGET_ERR[String(r?.code)] ?? "فشل التعديل");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" dir="rtl" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-black">💰 رفع الميزانية #{row.TrackingId}</h2>
        <p className="text-xs text-gray-500">
          الميزانية الحالية: {old} {row.currency}. ارفعها فقط بعد موافقة الزبون. يُبلَّغ السائق والزبون، ويعيد السائق فتح الطلب ليكمل الشراء.
        </p>
        <label className="block">
          <span className="block text-xs font-bold text-gray-700 mb-1">الميزانية الجديدة ({row.currency}) *</span>
          <input type="number" min={old + 1} className="w-full border border-gray-200 rounded-xl p-2 text-sm" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-xs font-bold text-gray-700 mb-1">السبب *</span>
          <textarea className="w-full border border-gray-200 rounded-xl p-2 text-sm" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {err && <p className="text-red-600 text-sm font-bold">{err}</p>}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-bold">
            رجوع
          </button>
          <button
            disabled={busy || n <= old || reason.trim().length < 3}
            onClick={submit}
            className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-40"
          >
            {busy ? "..." : "تأكيد الرفع"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** إلغاء إداري: سبب إلزامي + تعويض السائق (اختياري) ومن يتحمّله — web_backend store_delivery_admin.ts */
function CancelDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState(row.problem?.open ? PROBLEM[row.problem.reason]?.replace(/^\S+\s/, "") ?? "" : "");
  const bought = row.steps?.BOUGHT === true;
  // اقتراح: إن اشترى السائق ولم يُسلّم → يُعوَّض المشتريات + التوصيل
  const [pay, setPay] = useState(String(bought ? (row.errand?.actualGoods ?? 0) + row.price : 0));
  const [chargeTo, setChargeTo] = useState<"none" | "client" | "store">("none");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const payN = Math.max(0, Math.floor(Number(pay) || 0));

  const submit = async () => {
    setBusy(true);
    setErr("");
    const r = await dashPost("/dash/adminCancelStoreDelivery", { orderId: row._id, reason, driverPay: payN, chargeTo: payN > 0 ? chargeTo : "none" });
    setBusy(false);
    if (r?.status) onDone();
    else setErr(CANCEL_ERR[String(r?.code)] ?? "فشل الإلغاء");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" dir="rtl" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-black">❌ إلغاء الطلب #{row.TrackingId}</h2>
        <p className="text-xs text-gray-500">
          الحالة: {row.status}
          {bought ? ` · اشترى السائق بـ ${row.errand?.actualGoods ?? 0} ${row.currency}` : ""} · يُبلَّغ السائق و{row.requester === "client" ? "الزبون" : "المحل"} فوراً.
        </p>
        <label className="block">
          <span className="block text-xs font-bold text-gray-700 mb-1">سبب الإلغاء *</span>
          <textarea className="w-full border border-gray-200 rounded-xl p-2 text-sm" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {row.driverInfo && (
          <>
            <label className="block">
              <span className="block text-xs font-bold text-gray-700 mb-1">تعويض السائق ({row.currency}) — يُضاف لرصيده</span>
              <input type="number" min={0} className="w-full border border-gray-200 rounded-xl p-2 text-sm" value={pay} onChange={(e) => setPay(e.target.value)} />
              {bought && <span className="block text-[11px] text-gray-400 mt-1">مقترح: المشتريات + التوصيل (دفع من ماله ولم يحصّل)</span>}
            </label>
            {payN > 0 && (
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="font-bold text-gray-700 w-full">من يتحمّل التعويض؟</span>
                {(
                  [
                    ["none", "التطبيق"],
                    [row.requester === "client" ? "client" : "store", row.requester === "client" ? "الزبون (دين عليه)" : "المحل (دين عليه)"],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    onClick={() => setChargeTo(k)}
                    className={`px-3 py-1.5 rounded-lg border font-bold ${chargeTo === k ? "bg-black text-white border-black" : "bg-white border-gray-200"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {err && <p className="text-red-600 text-sm font-bold">{err}</p>}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-bold">
            رجوع
          </button>
          <button disabled={busy || reason.trim().length < 3} onClick={submit} className="flex-1 px-3 py-2 rounded-xl bg-red-600 text-white font-bold disabled:opacity-40">
            {busy ? "..." : "تأكيد الإلغاء"}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { curLabel } from "./i18n";
import { useEffect, useState } from "react";
import { shopPost } from "@/lib/shopApi";
import { useShop } from "./ShopContext";
import { useAlerts } from "./ShopAlerts";

/**
 * الطلبات (نفس سير العمل الحالي: الإدارة تقبل، المحل يُحضّر ويتابع):
 * أعمدة «قيد التحضير / في الطريق»، تنبيه صوتي متكرر + إشعار متصفح لكل طلبية جديدة حتى تُفتح، تفاصيل كاملة، والسجل.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- شكل بيانات الخادم (تطبيق المحل) مرن
type Any = Record<string, any>;
const n = (v: unknown) => Number(v) || 0;
const money = (v: unknown, c = "DZD") => `${n(v).toLocaleString("fr-DZ")} ${curLabel(c)}`;
/** مبلغ المحل: الصافي إن حُفظ، ثم إجمالي الطلبية، ثم مجموع أسعار المنتجات (طلبيات قديمة بلا مبالغ محفوظة) */
const storeAmount = (o: Any) => {
  for (const k of ["restaurantNetAmount", "totalOrderPrice", "originalFoodTotal"]) if (n(o[k]) > 0) return n(o[k]);
  return (o.listOrder ?? []).reduce((sum: number, it: Any) => sum + n(it.totalprice), 0);
};

const STATUS_LABEL: Record<string, { ar: string; fr: string; cls: string }> = {
  completed: { ar: "مكتملة", fr: "Livrée", cls: "bg-[#E7F5EA] text-[#1E6B33]" },
  rejected: { ar: "مرفوضة", fr: "Refusée", cls: "bg-[#FFE5E5] text-[#FF0000]" },
  incompleted: { ar: "غير مكتملة", fr: "Non terminée", cls: "bg-[#F1F2F4] text-[#8A8F98]" },
  prepare: { ar: "قيد التحضير", fr: "En préparation", cls: "bg-[#F1F2F4]" },
  delivery: { ar: "في الطريق", fr: "En route", cls: "bg-[#F1F2F4]" },
  pending: { ar: "في الانتظار", fr: "En attente", cls: "bg-[#F1F2F4]" },
};
const statusOf = (s: unknown, lang: "ar" | "fr") => {
  const k = String(s ?? "").toLowerCase();
  const v = STATUS_LABEL[k];
  return v ? { text: v[lang], cls: v.cls } : { text: String(s ?? ""), cls: "bg-[#F1F2F4]" };
};

const fullName = (p?: Any | null) => `${p?.firstName ?? ""} ${p?.lastName ?? ""}`.trim();

function Lines({ items, currency, t }: { items: Any[]; currency: string; t: (k: "free" | "note") => string }) {
  return (
    <div className="divide-y divide-[#F1F2F4]">
      {items.map((it, i) => {
        const free = n(it.freeQuantity);
        const sups: string[] = [];
        const walk = (v: unknown) => {
          if (!v) return;
          if (Array.isArray(v)) return v.forEach(walk);
          if (typeof v === "object") {
            const o = v as Any;
            const name = o.name ?? o.title ?? o.names;
            if (typeof name === "string" && name) sups.push(o.plusPrice ? `${name} (+${o.plusPrice})` : name);
            if (o.data) walk(o.data);
            if (o.list) walk(o.list);
          }
        };
        walk(it.listSuplement);
        return (
          <div key={i} className="py-2.5 flex gap-3">
            <span className="w-8 h-8 shrink-0 rounded-lg bg-[#191a1d] text-white grid place-items-center text-sm font-black">
              {n(it.qentity)}×
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-bold">{it.title}</p>
              {free > 0 && (
                <p className="text-xs font-bold text-[#1E6B33]">
                  🎁 {free} {t("free")}
                </p>
              )}
              {sups.length > 0 && <p className="text-xs text-[#8A8F98]">{sups.join(" · ")}</p>}
              {it.messageOrder && (
                <p className="text-xs text-[#FF0000] font-bold">
                  {t("note")}: {it.messageOrder}
                </p>
              )}
            </div>
            <span className="font-extrabold whitespace-nowrap">{money(it.totalprice, currency)}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function ShopOrders() {
  const { t, lang } = useShop();
  const [tab, setTab] = useState<"active" | "history">("active");
  const { orders, loading, fresh, markSeen, unlocked, unlock } = useAlerts();
  const [open, setOpen] = useState<Any | null>(null);

  const openOrder = async (o: Any) => {
    markSeen(String(o._id));
    setOpen(o);
    const r = await shopPost<Any>("storeWebOrder", { orderId: String(o._id) });
    if (r.status && r.result) setOpen({ ...o, ...r.result });
  };

  const cols: { key: string; title: string; list: Any[] }[] = [
    { key: "prepare", title: t("col_prepare"), list: orders.filter((o) => o.status === "prepare") },
    { key: "delivery", title: t("col_delivery"), list: orders.filter((o) => o.status === "delivery") },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="bg-white border border-[#E6E7EA] rounded-full p-1 flex">
          {(["active", "history"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-4 py-1.5 rounded-full text-sm font-bold ${tab === k ? "bg-[#191a1d] text-white" : ""}`}
            >
              {k === "active" ? t("orders_active") : t("orders_history")}
            </button>
          ))}
        </div>
        {!unlocked && (
          <button onClick={unlock} className="px-4 py-2 rounded-full bg-[#FF0000] text-white text-sm font-extrabold animate-pulse">
            🔔 {t("enable_alerts")}
          </button>
        )}
      </div>

      {tab === "history" ? (
        <History />
      ) : loading ? (
        <p className="text-[#8A8F98]">{t("loading")}</p>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E7EA] py-16 text-center text-[#8A8F98]">🍽️ {t("no_orders")}</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {cols.map((c) => (
            <section key={c.key} className="bg-white/60 rounded-2xl p-3 border border-[#E6E7EA]">
              <h2 className="font-extrabold mb-3 px-1 flex items-center gap-2">
                {c.title}
                <span className="text-xs bg-[#191a1d] text-white rounded-full px-2 py-0.5">{c.list.length}</span>
              </h2>
              <div className="space-y-3">
                {c.list.map((o) => {
                  const isNew = fresh.has(String(o._id));
                  const ready = n(o.timePredictable);
                  return (
                    <button
                      key={String(o._id)}
                      onClick={() => openOrder(o)}
                      className={`w-full text-start bg-white rounded-2xl border p-4 transition hover:shadow-md ${
                        isNew ? "border-[#FF0000] ring-2 ring-[#FF0000]/30" : "border-[#E6E7EA]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-black">#{o.TrackingId}</span>
                        {isNew && <span className="text-[11px] font-extrabold bg-[#FF0000] text-white rounded-full px-2 py-0.5">NEW</span>}
                        <span className="ms-auto text-xs bg-[#E7F5EA] text-[#1E6B33] font-extrabold rounded-lg px-2 py-0.5">
                          {money(storeAmount(o), o.currency)}
                        </span>
                      </div>
                      <p className="text-sm text-[#8A8F98] mt-1 truncate">
                        {(o.listOrder ?? []).map((it: Any) => `${n(it.qentity)}× ${it.title}`).join(" · ")}
                      </p>
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <span>👤 {fullName(o.send) || "—"}</span>
                        <span>🛵 {fullName(o.driver) || t("no_driver")}</span>
                        {ready > 0 && (
                          <span className="ms-auto font-bold">
                            ⏱ {new Date(ready).toLocaleTimeString(lang === "ar" ? "ar-DZ" : "fr-DZ", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {open && <OrderDrawer order={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function OrderDrawer({ order: o, onClose }: { order: Any; onClose: () => void }) {
  const { t, lang } = useShop();
  const c = o.currency ?? "DZD";
  const ready = n(o.timePredictable);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex" onClick={onClose}>
      <div className="flex-1 bg-black/40" />
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white overflow-y-auto p-5 animate-[slideIn_.25s_ease-out]"
        style={{ animationName: "none" }}
      >
        <div className="flex items-center gap-2 mb-4">
          <h3 className="text-xl font-black">
            {t("order")} #{o.TrackingId}
          </h3>
          <button onClick={onClose} className="ms-auto w-9 h-9 rounded-full bg-[#F1F2F4] font-black">
            ×
          </button>
        </div>
        {ready > 0 && (
          <p className="mb-4 text-sm font-bold bg-[#F1F2F4] rounded-xl px-3 py-2">
            ⏱ {t("ready_at")} {new Date(ready).toLocaleTimeString(lang === "ar" ? "ar-DZ" : "fr-DZ", { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
        <h4 className="text-xs font-bold text-[#8A8F98] mb-1">{t("items")}</h4>
        <Lines items={o.listOrder ?? []} currency={c} t={t} />
        <div className="mt-3 flex justify-between font-black text-lg border-t border-[#E6E7EA] pt-3">
          <span>{t("total")}</span>
          <span>{money(storeAmount(o), c)}</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#E6E7EA] p-3">
            <p className="text-xs text-[#8A8F98]">{t("customer")}</p>
            <p className="font-bold">{fullName(o.send) || "—"}</p>
          </div>
          <div className="rounded-2xl border border-[#E6E7EA] p-3">
            <p className="text-xs text-[#8A8F98]">{t("driver")}</p>
            <p className="font-bold">{fullName(o.driver) || t("no_driver")}</p>
            {o.driver?.phoneNumber && (
              <a href={`tel:${o.driver.phoneNumber}`} className="text-sm font-bold text-[#FF0000]" dir="ltr">
                {o.driver.phoneNumber}
              </a>
            )}
          </div>
        </div>
        {o.code && (
          <p className="mt-4 text-center text-sm">
            🔑 <span className="font-black text-lg tracking-widest">{o.code}</span>
          </p>
        )}
      </aside>
    </div>
  );
}

function History() {
  const { t, lang } = useShop();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ docs: Any[]; total: number } | null>(null);
  useEffect(() => {
    setData(null);
    shopPost<{ docs: Any[]; total: number }>("storeWebHistory", { page }).then((r) => setData(r.result ?? { docs: [], total: 0 }));
  }, [page]);
  if (!data) return <p className="text-[#8A8F98]">{t("loading")}</p>;
  const pages = Math.max(1, Math.ceil(n(data.total) / 10));
  return (
    <div>
      {data.docs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E7EA] py-16 text-center text-[#8A8F98]">{t("history_empty")}</div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E7EA] divide-y divide-[#F1F2F4]">
          {data.docs.map((o: Any) => (
            <div key={String(o._id)} className="p-4 flex flex-wrap items-center gap-3">
              <span className="font-black">#{o.TrackingId}</span>
              <span className={`text-xs rounded-full px-2 py-0.5 font-bold ${statusOf(o.status, lang).cls}`}>{statusOf(o.status, lang).text}</span>
              <span className="text-sm text-[#8A8F98] truncate flex-1 min-w-[8rem]">
                {(o.listOrder ?? []).map((it: Any) => `${n(it.qentity)}× ${it.title}`).join(" · ")}
              </span>
              <span className="text-xs text-[#8A8F98]">
                {o.createdAt ? new Date(o.createdAt).toLocaleString(lang === "ar" ? "ar-DZ" : "fr-DZ") : ""}
              </span>
              <span className="font-extrabold">{money(storeAmount(o), o.currency)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-center gap-3 mt-4">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-4 py-2 rounded-full border bg-white disabled:opacity-40 text-sm font-bold">
          {t("prev")}
        </button>
        <span className="text-sm">
          {t("page")} {page} / {pages}
        </span>
        <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="px-4 py-2 rounded-full border bg-white disabled:opacity-40 text-sm font-bold">
          {t("next")}
        </button>
      </div>
    </div>
  );
}

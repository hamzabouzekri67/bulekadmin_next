"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Preferences } from "@capacitor/preferences";
import { Ban, CalendarClock, RefreshCw, Store } from "lucide-react";

/*
 * الطلبيات المبرمجة (web_backend /scheduledOrders):
 * الزبون طلب ضرك على وقت لاحق. المحل ما يشوفهاش حتى الإطلاق (releaseAt = الوقت − 60 د).
 * إذا المحل عيّط وقال ما يخدمش → الـ Support يلغي هنا (واحدة ولا كامل طلبيات المحل).
 * الإلغاء: rejected + الفلوس ترجع للمحفظة + إشعار للزبون.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

interface ScheduledOrder {
  _id: string;
  TrackingId?: string;
  ville?: string;
  createdAt?: string;
  scheduledFor?: string;
  releaseAt?: string;
  grandTotal?: number;
  currency?: string;
  money?: {
    food: number;
    delivery: number;
    commission: number;
    commissionPercent: number;
    storeDiscounts: number;
    storeNet: number;
    total: number;
  };
  client: { name: string; phone: string };
  store: { _id: string; name: string; phone: string };
  items: { name: string; qty: number }[];
}
type Res<T> = { status: boolean; code?: string; message?: string; result?: T };

async function post<T>(path: string, body: unknown): Promise<T | null> {
  if (!API_URL) return null;
  const { value: token } = await Preferences.get({ key: "token" });
  try {
    const res = await fetch(API_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const REASONS = [
  { v: "store_closed_that_day", l: "Magasin fermé ce jour-là" },
  { v: "out_of_stock", l: "Rupture de stock" },
  { v: "client_request", l: "Demande du client" },
  { v: "other", l: "Autre" },
];

const money = (v?: number, cur?: string) => `${Math.round(v ?? 0).toLocaleString("fr-FR")} ${cur ?? "DA"}`;
const when = (d?: string) =>
  d
    ? new Date(d).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";

export default function ScheduledOrders() {
  const [orders, setOrders] = useState<ScheduledOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState(REASONS[0].v);

  const load = useCallback(async () => {
    setError(null);
    const r = await post<Res<{ orders: ScheduledOrder[] }>>("/dash/scheduledOrders", {});
    if (r?.status && r.result) setOrders(r.result.orders);
    else {
      setOrders([]);
      setError(r?.code === "FORBIDDEN" ? "Accès refusé" : "Erreur de connexion");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  // مجمّعة حسب المحل باش الـ Support يلقى طلبيات المحل اللي عيّط بسرعة
  const byStore = useMemo(() => {
    const m = new Map<string, { store: ScheduledOrder["store"]; orders: ScheduledOrder[] }>();
    for (const o of orders ?? []) {
      const g = m.get(o.store._id) ?? { store: o.store, orders: [] };
      g.orders.push(o);
      m.set(o.store._id, g);
    }
    return [...m.values()];
  }, [orders]);

  async function cancel(body: { orderId?: string; storeId?: string }, label: string) {
    const rl = REASONS.find((r) => r.v === reason)?.l ?? reason;
    if (!confirm(`${label}\nMotif : ${rl}\n\nLe client sera notifié et remboursé.`)) return;
    setBusy(body.orderId ?? body.storeId ?? null);
    const r = await post<Res<{ cancelled: number; total: number }>>("/dash/cancelScheduledOrders", { ...body, reason });
    setBusy(null);
    if (r?.status && r.result) {
      if (r.result.cancelled < r.result.total) alert(`${r.result.cancelled}/${r.result.total} annulée(s)`);
    } else alert(r?.message ?? "Erreur");
    load();
  }

  if (orders === null || (orders.length === 0 && !error)) return null;

  return (
    <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
            <CalendarClock className="text-[#e91818]" /> Commandes programmées
            {orders && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-sm text-gray-600">{orders.length}</span>}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Elles sont proposées aux livreurs 1 h avant l&apos;heure prévue. Si un magasin appelle pour dire qu&apos;il ne peut pas les
            préparer, annulez ici : le client est notifié et remboursé.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm">
            {REASONS.map((r) => (
              <option key={r.v} value={r.v}>
                {r.l}
              </option>
            ))}
          </select>
          <button onClick={load} className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50" title="Actualiser">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {byStore.map(({ store, orders: list }) => (
        <div key={store._id} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-gray-900">
              <Store size={18} className="text-[#e91818]" /> {store.name}
              {store.phone && (
                <span className="text-xs font-normal text-gray-500" dir="ltr">
                  +{store.phone.replace(/^\+/, "")}
                </span>
              )}
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{list.length}</span>
            </div>
            <button
              onClick={() => cancel({ storeId: store._id }, `Annuler les ${list.length} commande(s) programmée(s) de ${store.name} ?`)}
              disabled={busy !== null}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              <Ban size={14} /> {busy === store._id ? "..." : "Tout annuler"}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((o) => (
              <div key={o._id} className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">{when(o.scheduledFor)}</span>
                  <span className="text-gray-500">#{o.TrackingId ?? o._id.slice(-6)}</span>
                </div>
                <div className="text-sm">
                  <div className="font-semibold text-gray-900">{o.client.name || "Client"}</div>
                  <div className="text-xs text-gray-500" dir="ltr">
                    {o.client.phone ? `+${o.client.phone.replace(/^\+/, "")}` : "—"}
                  </div>
                </div>
                <ul className="space-y-0.5 text-xs text-gray-700">
                  {o.items.map((it, i) => (
                    <li key={i} className="truncate">
                      {it.qty} × {it.name}
                    </li>
                  ))}
                </ul>
                {o.money && (
                  <div className="space-y-1 rounded-lg bg-white p-2 text-xs ring-1 ring-gray-200">
                    <div className="flex justify-between"><span className="text-gray-500">Commande (plats)</span><span className="font-semibold">{money(o.money.food, o.currency)}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Livraison</span><span className="font-semibold">{money(o.money.delivery, o.currency)}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Commission{o.money.commissionPercent ? ` (${o.money.commissionPercent}%)` : ""}</span><span className="font-semibold text-red-600">−{money(o.money.commission, o.currency)}</span></div>
                    {o.money.storeDiscounts > 0 && (
                      <div className="flex justify-between"><span className="text-gray-500">Remises (magasin)</span><span className="font-semibold text-red-600">−{money(o.money.storeDiscounts, o.currency)}</span></div>
                    )}
                    <div className="flex justify-between border-t border-dashed border-gray-200 pt-1"><span className="text-gray-500">Net magasin</span><span className="font-bold text-green-700">{money(o.money.storeNet, o.currency)}</span></div>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-gray-200 pt-2 text-xs text-gray-500">
                  <span>Envoi au magasin : {when(o.releaseAt)}</span>
                  <span className="text-sm font-bold text-gray-900">Total client {money(o.money?.total ?? o.grandTotal, o.currency)}</span>
                </div>
                <button
                  onClick={() => cancel({ orderId: o._id }, `Annuler la commande de ${o.client.name || "ce client"} (${when(o.scheduledFor)}) ?`)}
                  disabled={busy !== null}
                  className="w-full rounded-lg bg-white py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-40"
                >
                  {busy === o._id ? "..." : "Annuler"}
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

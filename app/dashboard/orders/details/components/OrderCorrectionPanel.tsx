"use client";

import { useState } from "react";
import { Preferences } from "@capacitor/preferences";
import { useUser } from "@/app/context/UserContext";

/*
 * تصحيح حالة طلبية بالغلط (web_backend /revertCompletedOrder و /completeCancelledOrder) — super_admin فقط.
 * - مكمّلة بالغلط ← ترجع «في الطريق» عند نفس السائق، والعمولة ترجعلو (تتخصم مرة وحدة كي يكمّلها).
 * - ملغية بالغلط وهي توصّلت ← تولّي مكمّلة، والعمولة تتخصم على السائق مرة وحدة.
 * الخادم يحسب غير الفرق مع اللي تخصم قبل (driverFeeCharged) ← حتى لو تضغط زوج مرات ما يتخصمش مرتين.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const CANCELLED = ["rejected", "incompleted", "Incompleted", "cancelled"];

export interface CorrectableOrder {
  _id?: string;
  id?: string;
  status?: string;
  orderType?: string;
  TrackingId?: string;
  driverId?: unknown;
  driver?: { _id?: string; id?: string } | null;
  walletUsed?: number | string;
}

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Réservé au super administrateur · للـ super admin برك",
  NO_DRIVER: "Aucun livreur sur cette commande · ما كاينش ليفرور على هاذ الطلبية",
  NOT_COMPLETED: "La commande n'est plus « livrée » · الطلبية ماراهيش مكمّلة",
  NOT_CANCELLED: "La commande n'est plus annulée · الطلبية ماراهيش ملغية",
  HAS_WALLET: "Payée en partie par le portefeuille : à corriger manuellement · فيها كاش باك، صلّحها باليد",
  UNSUPPORTED_TYPE: "Type de commande non pris en charge · نوع الطلبية ما يتقبلش",
  ORDER_NOT_FOUND: "Commande introuvable · الطلبية ما كاينش",
  DRIVER_NOT_FOUND: "Livreur introuvable · الليفرور ما كاينش",
};

type Resp = { status: boolean; code?: string; result?: { driverRefund?: number; driverCharge?: number } };

async function post(path: string, body: unknown): Promise<Resp | null> {
  if (!API_URL) return null;
  const { value: token } = await Preferences.get({ key: "token" });
  try {
    const res = await fetch(API_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
    return (await res.json()) as Resp;
  } catch {
    return null;
  }
}

export default function OrderCorrectionPanel({ order, onDone }: { order: CorrectableOrder | null; onDone?: () => void }) {
  const { user } = useUser();
  const [confirm, setConfirm] = useState<"revert" | "complete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!order || user?.role !== "super_admin") return null;
  if (order.orderType === "STORE_DELIVERY") return null;
  const orderId = order._id ?? order.id;
  const hasDriver = !!(order.driverId || order.driver?._id || order.driver?.id);
  const isCompleted = order.status === "completed";
  const isCancelled = CANCELLED.includes(String(order.status));
  if (!orderId || !hasDriver || (!isCompleted && !isCancelled)) return null;

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    setMsg(null);
    const r = await post(confirm === "revert" ? "/revertCompletedOrder" : "/completeCancelledOrder", { orderId });
    setBusy(false);
    setConfirm(null);
    if (!r) return setMsg({ ok: false, text: "Erreur réseau · مشكل في الشبكة" });
    if (!r.status) return setMsg({ ok: false, text: ERRORS[r.code ?? ""] ?? r.code ?? "Erreur" });
    const refund = Math.round(Number(r.result?.driverRefund) || 0);
    const charge = Math.round(Number(r.result?.driverCharge) || 0);
    setMsg({
      ok: true,
      text:
        confirm === "revert"
          ? `✅ Rendue au livreur · رجعت للليفرور — ${refund} DA remboursés au livreur`
          : `✅ Marquée livrée · ولّات مكمّلة — ${charge} DA débités du livreur`,
    });
    onDone?.();
  };

  return (
    <div className="space-y-2">
      {isCompleted && (
        <button
          type="button"
          onClick={() => setConfirm("revert")}
          className="w-full rounded-xl border border-amber-200 bg-amber-50 py-2.5 text-sm font-bold text-amber-800 transition hover:bg-amber-100"
        >
          ↩️ Livrée par erreur : rendre au livreur · ترجّع للليفرور
        </button>
      )}
      {isCancelled && (
        <button
          type="button"
          onClick={() => setConfirm("complete")}
          className="w-full rounded-xl border border-blue-200 bg-blue-50 py-2.5 text-sm font-bold text-blue-800 transition hover:bg-blue-100"
        >
          ✅ Annulée par erreur : marquer livrée · تولّي مكمّلة
        </button>
      )}
      {msg && (
        <p className={`rounded-lg p-2 text-xs ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>
      )}

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900">
              {confirm === "revert" ? "Rendre la commande au livreur ?" : "Marquer la commande livrée ?"}
            </h3>
            <p className="text-xs text-gray-600" dir="rtl">
              {confirm === "revert"
                ? `الطلبية #${order.TrackingId ?? ""} ترجع «في الطريق» عند نفس الليفرور، والعمولة اللي تخصمت عليه ترجعلو. كي يكمّلها من التطبيق تتخصم مرة وحدة.`
                : `الطلبية #${order.TrackingId ?? ""} تولّي مكمّلة، والعمولة تتخصم على الليفرور مرة وحدة (إذا تخصمت قبل ما تتخصمش ثاني).`}
            </p>
            <p className="text-[11px] text-gray-500" dir="rtl">
              الكاش باك، الطوابع، الـ bonus والمؤثر ما يتبدّلوش.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={run}
                className="flex-1 rounded-xl bg-[#e91818] py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {busy ? "..." : "Confirmer · تأكيد"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm(null)}
                className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-bold text-gray-700"
              >
                Annuler · رجوع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import { dashPost } from "@/lib/dashApi";

/** تعديل تخفيض المطعم على طلب جارٍ (القيمة + من يتحمّل) — web_backend adminEditOrderDiscount */
export type DiscountEditableOrder = {
  _id: string;
  status: string;
  currency?: string;
  totalOrderPrice?: number;
  discountAmount?: number;
  grandTotal?: number;
  discountSettings?: {
    discountType?: "percentage" | "fixed";
    discountValue?: number;
    sponsoredBy?: { restaurantShare?: number; platformShare?: number };
  } | null;
};

const ACTIVE = ["pending", "ready", "prepare", "delivery", "held"];
const ERR: Record<string, string> = {
  INVALID_AMOUNT: "Valeur invalide",
  INVALID_SHARE: "Répartition invalide (0–100)",
  REASON_REQUIRED: "Motif obligatoire",
  NOT_ACTIVE: "La commande n'est plus en cours",
  CHANGED_RETRY: "La commande vient de changer — réessayez",
  FORBIDDEN: "Hors de vos villes",
  NOT_FOOD_ORDER: "Pas une commande restaurant",
  NOT_FOUND: "Commande introuvable",
};

export default function DiscountEditPanel({ order, onDone }: { order: DiscountEditableOrder; onDone: () => void }) {
  const ds = order.discountSettings ?? {};
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"percentage" | "fixed">(ds.discountType ?? "percentage");
  const [value, setValue] = useState(String(ds.discountValue ?? 0));
  const [plat, setPlat] = useState(Number(ds.sponsoredBy?.platformShare ?? 0));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!ACTIVE.includes(order.status)) return null;

  const cur = order.currency ?? "DA";
  const food = Number(order.totalOrderPrice) || 0;
  const v = Math.max(0, Number(value) || 0);
  const disc = Math.min(food, type === "percentage" ? (food * Math.min(100, v)) / 100 : v);
  const newTotal = Math.max(0, Math.round((Number(order.grandTotal) || 0) + (Number(order.discountAmount) || 0) - disc));
  const platAmt = (disc * plat) / 100;

  const submit = async () => {
    setBusy(true);
    setErr("");
    const r = await dashPost("/dash/adminEditOrderDiscount", { orderId: order._id, discountType: type, discountValue: v, platformShare: plat, reason });
    setBusy(false);
    if (r?.status) {
      setOpen(false);
      onDone();
    } else setErr(ERR[String(r?.code)] ?? "Échec de la modification");
  };

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-3 w-full py-2.5 rounded-xl bg-gray-900 text-white font-bold text-sm">
        ✏️ Modifier la remise (montant / qui paie)
      </button>
    );

  return (
    <div className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3 bg-white">
      <p className="font-bold text-sm">✏️ Modifier la remise</p>
      <div className="grid grid-cols-2 gap-2">
        <select className="border border-gray-200 rounded-lg p-2 text-sm" value={type} onChange={(e) => setType(e.target.value as "percentage" | "fixed")}>
          <option value="percentage">Pourcentage (%)</option>
          <option value="fixed">Montant fixe ({cur})</option>
        </select>
        <input type="number" min={0} max={type === "percentage" ? 100 : undefined} className="border border-gray-200 rounded-lg p-2 text-sm" value={value} onChange={(e) => setValue(e.target.value)} />
      </div>
      <div>
        <div className="flex justify-between text-xs font-bold text-gray-700 mb-1">
          <span>Restaurant {100 - plat}%</span>
          <span>App {plat}%</span>
        </div>
        <input type="range" min={0} max={100} step={5} className="w-full" value={plat} onChange={(e) => setPlat(Number(e.target.value))} />
        <div className="flex gap-1 mt-1">
          {[0, 50, 100].map((p) => (
            <button key={p} onClick={() => setPlat(p)} className={`flex-1 text-xs py-1 rounded border ${plat === p ? "bg-gray-900 text-white" : "border-gray-200"}`}>
              {p === 0 ? "100% resto" : p === 100 ? "100% app" : "50 / 50"}
            </button>
          ))}
        </div>
      </div>
      <div className="bg-gray-50 rounded-lg p-2 text-xs space-y-1">
        <div className="flex justify-between"><span>Remise</span><b className="text-red-600">-{disc.toFixed(0)} {cur}</b></div>
        <div className="flex justify-between"><span>Part resto / app</span><span>{(disc - platAmt).toFixed(0)} / {platAmt.toFixed(0)} {cur}</span></div>
        <div className="flex justify-between"><span>Total client</span><span><s className="text-gray-400">{order.grandTotal}</s> → <b>{newTotal} {cur}</b></span></div>
      </div>
      <textarea placeholder="Motif *" rows={2} className="w-full border border-gray-200 rounded-lg p-2 text-sm" value={reason} onChange={(e) => setReason(e.target.value)} />
      {err && <p className="text-red-600 text-sm font-bold">{err}</p>}
      <div className="flex gap-2">
        <button onClick={() => setOpen(false)} className="flex-1 py-2 rounded-lg border border-gray-200 font-bold text-sm">Annuler</button>
        <button disabled={busy || reason.trim().length < 3 || (type === "percentage" && v > 100)} onClick={submit} className="flex-1 py-2 rounded-lg bg-gray-900 text-white font-bold text-sm disabled:opacity-40">
          {busy ? "..." : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import { dashPost } from "@/lib/dashApi";

/** تعديل «Remise publicité» (Home-ads) على طلب جارٍ: المبلغ + من يتحمّل — web_backend adminEditCampaignDiscount */
export type CampaignEditableOrder = {
  _id: string;
  status: string;
  currency?: string;
  totalOrderPrice?: number;
  originalFoodTotal?: number;
  grandTotal?: number;
  campaignDiscount?: number;
  campaignStoreShare?: number;
  campaignPlatformShare?: number;
};

const ACTIVE = ["pending", "ready", "prepare", "delivery", "held"];
const ERR: Record<string, string> = {
  INVALID_AMOUNT: "Montant invalide",
  ABOVE_TOTAL: "Remise supérieure au prix des articles",
  INVALID_SHARE: "Répartition invalide (0–100)",
  REASON_REQUIRED: "Motif obligatoire",
  NO_CHANGE: "Aucun changement",
  NOT_ACTIVE: "La commande n'est plus en cours",
  CHANGED_RETRY: "La commande vient de changer — réessayez",
  FORBIDDEN: "Hors de vos villes",
  NOT_FOOD_ORDER: "Pas une commande restaurant",
  NOT_FOUND: "Commande introuvable",
};
const n = (x: unknown) => Number(x) || 0;

export default function CampaignEditPanel({ order, onDone }: { order: CampaignEditableOrder; onDone: () => void }) {
  const old = n(order.campaignDiscount);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(old));
  const [plat, setPlat] = useState(old > 0 ? Math.round((n(order.campaignPlatformShare) * 100) / old) : 0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!ACTIVE.includes(order.status) || old <= 0) return null;

  const cur = order.currency ?? "DA";
  const original = n(order.originalFoodTotal) || n(order.totalOrderPrice) + old;
  const disc = Math.round(Math.min(original, Math.max(0, n(amount))));
  const platAmt = Math.round((disc * plat) / 100);
  const newTotal = Math.max(0, Math.round(n(order.grandTotal) + old - disc));

  const submit = async () => {
    setBusy(true);
    setErr("");
    const r = await dashPost("/dash/adminEditCampaignDiscount", { orderId: order._id, discount: disc, platformShare: plat, reason });
    setBusy(false);
    if (r?.status) {
      setOpen(false);
      onDone();
    } else setErr(ERR[String(r?.code)] ?? "Échec de la modification");
  };

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-1 w-full py-1.5 rounded bg-purple-700 text-white font-bold text-xs">
        ✏️ Modifier la remise publicité
      </button>
    );

  return (
    <div className="mt-1 border border-purple-200 rounded p-2 space-y-2 bg-white">
      <label className="block text-xs font-bold text-gray-700">
        Remise totale ({cur}) — max {original}
        <input type="number" min={0} max={original} className="mt-1 w-full border border-gray-200 rounded p-1.5 text-sm" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <div>
        <div className="flex justify-between text-xs font-bold text-gray-700">
          <span>Resto {100 - plat}%</span>
          <span>App {plat}%</span>
        </div>
        <input type="range" min={0} max={100} step={5} className="w-full" value={plat} onChange={(e) => setPlat(Number(e.target.value))} />
        <div className="flex gap-1">
          {[0, 50, 100].map((p) => (
            <button key={p} onClick={() => setPlat(p)} className={`flex-1 text-[11px] py-1 rounded border ${plat === p ? "bg-purple-700 text-white" : "border-gray-200"}`}>
              {p === 0 ? "100% resto" : p === 100 ? "100% app" : "50 / 50"}
            </button>
          ))}
        </div>
      </div>
      <div className="bg-purple-50 rounded p-1.5 text-xs space-y-0.5">
        <div className="flex justify-between"><span>Part resto / app</span><span>{disc - platAmt} / {platAmt} {cur}</span></div>
        <div className="flex justify-between"><span>Articles après remise</span><span>{original - disc} {cur}</span></div>
        <div className="flex justify-between"><span>Total client</span><span><s className="text-gray-400">{order.grandTotal}</s> → <b>{newTotal} {cur}</b></span></div>
      </div>
      <textarea placeholder="Motif *" rows={2} className="w-full border border-gray-200 rounded p-1.5 text-sm" value={reason} onChange={(e) => setReason(e.target.value)} />
      {err && <p className="text-red-600 text-xs font-bold">{err}</p>}
      <div className="flex gap-2">
        <button onClick={() => setOpen(false)} className="flex-1 py-1.5 rounded border border-gray-200 font-bold text-xs">Annuler</button>
        <button disabled={busy || reason.trim().length < 3} onClick={submit} className="flex-1 py-1.5 rounded bg-purple-700 text-white font-bold text-xs disabled:opacity-40">
          {busy ? "..." : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}

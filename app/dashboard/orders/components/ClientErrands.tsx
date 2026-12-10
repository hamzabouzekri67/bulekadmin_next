"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";
import { useI18n } from "@/app/context/I18nContext";

/**
 * طلبات «اشتري لي / أرسل شيئاً» الجارية من زبائن Bulek Eats (orders: STORE_DELIVERY، requester=client).
 * منفصلة عن طلبات الأكل وبلون مختلف؛ التفاصيل والإجراءات في /dashboard/store-deliveries.
 */
interface Row {
  _id: string;
  TrackingId: string;
  ville: string;
  status: string;
  mode?: "errand" | "send" | null;
  client?: { name?: string; phone?: string } | null;
  pickup?: { name?: string } | null;
  customer: { name: string; address?: string };
  errand?: { list?: string; budget?: number; anyShop?: boolean; shopName?: string } | null;
  send?: { desc?: string; size?: string } | null;
  driver: string | null;
  problem?: { open: boolean } | null;
  price: number;
  currency: string;
  offers?: { driver: string; price: number; status: string; at: string }[];
  createdAt?: string;
}

const TXT = {
  fr: {
    title: "Achète-moi / Envoyer un colis",
    none: "Aucune demande en cours",
    loadErr: "Impossible de charger les demandes",
    forbidden: "Pas d'accès à cette région",
    client: "Client",
    errand: "Achète-moi",
    send: "Envoyer un colis",
    anyShop: "N'importe quel magasin proche",
    problem: "⚠️ Signalement",
    offers: "offre(s) chauffeur",
    best: "meilleur prix",
    asked: "prix client",
    see: "Voir",
    pending: "Recherche d'un chauffeur",
    prepare: "Chauffeur en route",
    pickup: "En route vers le client",
    min: "min",
    h: "h",
  },
  ar: {
    title: "اشتري لي / أرسل شيئاً",
    none: "لا توجد طلبات جارية",
    loadErr: "تعذّر تحميل الطلبات",
    forbidden: "لا صلاحية على هذه المنطقة",
    client: "زبون",
    errand: "اشتري لي",
    send: "أرسل شيئاً",
    anyShop: "أي محل قريب",
    problem: "⚠️ بلاغ",
    offers: "عرض من السائقين",
    best: "أقل سعر",
    asked: "سعر الزبون",
    see: "عرض",
    pending: "نبحث عن سائق",
    prepare: "السائق في الطريق",
    pickup: "في الطريق للزبون",
    min: "د",
    h: "سا",
  },
};

const STATUS_CLS: Record<string, string> = {
  pending: "bg-blue-100 text-blue-800",
  prepare: "bg-teal-100 text-teal-800",
  pickup: "bg-indigo-100 text-indigo-800",
};

export default function ClientErrands() {
  const { lang } = useI18n();
  const t = TXT[lang === "ar" ? "ar" : "fr"];
  const ago = (d?: string) => {
    if (!d) return "";
    const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
    return m < 60 ? `${m} ${t.min}` : `${Math.floor(m / 60)} ${t.h}`;
  };
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await dashPost<{ rows: Row[] }>("/dash/storeDeliveries", { requester: "client", status: "active", page: 1 });
    if (r?.status && r.result) {
      setRows(r.result.rows);
      setErr("");
    } else setErr(r?.code === "FORBIDDEN" ? "FORBIDDEN" : "ERR");
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div>
      <h1 className="text-xl font-bold pl-2">
        {t.title} ({rows.length})
      </h1>

      {!loaded ? (
        <h1 className="px-2 pt-4 text-gray-500">...</h1>
      ) : err ? (
        <h1 className="px-2 pt-4 text-red-600">{err === "FORBIDDEN" ? t.forbidden : t.loadErr}</h1>
      ) : rows.length === 0 ? (
        <h1 className="px-2 pt-4 text-gray-500">{t.none}</h1>
      ) : (
        <div className="pt-3 space-y-2">
          {rows.map((o) => {
            const errand = o.mode === "errand";
            const label = (t as Record<string, string>)[o.status] ?? o.status;
            const cls = STATUS_CLS[o.status] ?? "bg-gray-100 text-gray-700";
            return (
              <div
                key={o._id}
                className="flex items-center justify-between p-3 border rounded-lg bg-white shadow-sm hover:shadow transition"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-medium text-lg">
                    {errand ? "🛍️" : "📦"} {o.client?.name || t.client}
                  </span>
                  <span className="font-medium text-xs truncate">
                    {errand ? t.errand : t.send}
                    {errand && (o.errand?.anyShop ? ` · ${t.anyShop}` : o.errand?.shopName || o.pickup?.name ? ` · ${o.errand?.shopName || o.pickup?.name}` : "")}
                    {o.ville ? ` · ${o.ville}` : ""}
                  </span>
                  {o.status === "pending" && (() => {
                    const open = (o.offers ?? []).filter((f) => f.status === "open");
                    if (open.length === 0) return null;
                    const best = Math.min(...open.map((f) => f.price));
                    return (
                      <span className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        💬 {open.length} {t.offers} · {t.best} {best} {o.currency} · {t.asked} {o.price}
                      </span>
                    );
                  })()}
                </div>

                <div className="flex items-center gap-2 mr-3 whitespace-nowrap">
                  <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${cls}`}>
                    {o.problem?.open ? t.problem : label}
                  </span>
                  <span className="text-md text-gray-600">{ago(o.createdAt)}</span>
                </div>

                <Link href="/dashboard/store-deliveries?who=client" className="text-blue-600 hover:underline text-md">
                  {t.see}
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

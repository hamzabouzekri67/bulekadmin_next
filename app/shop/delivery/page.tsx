"use client";

import { curLabel } from "../i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  APIProvider,
  Map,
  Marker,
  useMap,
  type MapMouseEvent,
} from "@vis.gl/react-google-maps";
import { shopPost } from "@/lib/shopApi";
import { useShop } from "../ShopContext";

/**
 * طلب سائق لطلبية خارج التطبيق (STORE_DELIVERY) — نفس خادم ونفس طلبات تطبيق المحل:
 * نموذج (زبون + دبوس على الخريطة + مبلغ البضاعة + سعرك) | الطلبات الجارية والسابقة | تفاصيل مع العروض المباشرة والخريطة
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- شكل بيانات الخادم (تطبيق المحل) مرن
type Any = Record<string, any>;
const n = (v: unknown) => Number(v) || 0;
const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

const T = {
  ar: {
    new_req: "طلب سائق جديد",
    customer_name: "اسم الزبون",
    customer_phone: "هاتف الزبون",
    pin: "انقر على الخريطة لتحديد موقع الزبون",
    pick_btn: "📍 حدد موقع الزبون",
    picked: "✅ تم تحديد الموقع — تغيير",
    show_map: "🗺️ عرض الخريطة",
    hide_map: "إخفاء الخريطة",
    go_store: "🏪 موقع المحل",
    go_me: "📍 موقعي الحالي",
    geo_denied: "تعذّر تحديد موقعك — اسمح للمتصفح بالوصول إلى الموقع",
    enlarge: "⤢ تكبير",
    shrink: "⤡ تصغير",
    address: "تفاصيل العنوان",
    goods: "مبلغ البضاعة (0 إن كان مدفوعاً)",
    price: "سعر التوصيل",
    suggested: "المقترح",
    min: "الأدنى",
    notes: "ملاحظات للسائق",
    pays_you: "يدفع لك السائق",
    customer_pays: "يدفع الزبون",
    send: "أرسل للسائقين",
    active: "طلبات جارية",
    past: "طلبات سابقة",
    empty: "لا طلبات بعد",
    pickup: "نقطة الاستلام",
    dest: "الوجهة",
    offers: "عروض السائقين — اختر واحداً",
    waiting: "بانتظار قبول سائق أو عروض...",
    choose: "اختر",
    raise: "ارفع السعر",
    cancel: "إلغاء الطلب",
    cancel_q: "إلغاء هذا الطلب؟",
    cancel_q2:
      "السائق في الطريق. إن قطع مسافة يُحتسب له تعويض على المحل. إلغاء؟",
    call: "اتصال",
    st: {
      pending: "نبحث عن سائق",
      prepare: "السائق في الطريق للمحل",
      pickup: "في الطريق للزبون",
      completed: "تم التسليم",
      no_driver: "لم يُعثر على سائق",
      cancelled: "ملغى",
    },
    km: "كم",
    trip: "المدة",
    fee_due: "تعويض السائق",
    sent: "تم إرسال الطلب ✅",
  },
  fr: {
    new_req: "Nouvelle demande de livreur",
    customer_name: "Nom du client",
    customer_phone: "Téléphone du client",
    pin: "Cliquez sur la carte pour placer le client",
    pick_btn: "📍 Placer le client sur la carte",
    picked: "✅ Position choisie — modifier",
    show_map: "🗺️ Afficher la carte",
    hide_map: "Masquer la carte",
    go_store: "🏪 Position du magasin",
    go_me: "📍 Ma position",
    geo_denied: "Position indisponible — autorisez la localisation dans le navigateur",
    enlarge: "⤢ Agrandir",
    shrink: "⤡ Réduire",
    address: "Détails de l'adresse",
    goods: "Montant marchandise (0 si payé)",
    price: "Prix de livraison",
    suggested: "Suggéré",
    min: "Min",
    notes: "Notes pour le livreur",
    pays_you: "Le livreur vous paie",
    customer_pays: "Le client paie",
    send: "Envoyer aux livreurs",
    active: "Demandes en cours",
    past: "Demandes passées",
    empty: "Aucune demande",
    pickup: "Point de retrait",
    dest: "Destination",
    offers: "Offres des livreurs — choisissez",
    waiting: "En attente d'un livreur ou d'offres...",
    choose: "Choisir",
    raise: "Augmenter",
    cancel: "Annuler la demande",
    cancel_q: "Annuler cette demande ?",
    cancel_q2:
      "Le livreur est en route. Une compensation peut être due. Annuler ?",
    call: "Appeler",
    st: {
      pending: "Recherche de livreur",
      prepare: "Livreur vers le magasin",
      pickup: "En route vers le client",
      completed: "Livrée",
      no_driver: "Aucun livreur",
      cancelled: "Annulée",
    },
    km: "km",
    trip: "Durée",
    fee_due: "Compensation livreur",
    sent: "Demande envoyée ✅",
  },
};

const ERRS: Record<string, string> = {
  OUT_OF_COVERAGE: "خارج منطقة الخدمة / Hors zone",
  NOT_ENABLED: "الخدمة غير مفعّلة في مدينتك / Service non activé",
  PRICE_BELOW_MIN: "السعر أقل من الحد الأدنى / Prix trop bas",
  TOO_MANY_ACTIVE: "طلبات جارية كثيرة / Trop de demandes",
  INVALID_PHONE: "هاتف غير صالح / Téléphone invalide",
  INVALID_NAME: "الاسم مطلوب / Nom requis",
  OFFER_EXPIRED: "انتهى العرض / Offre expirée",
  NOT_CANCELLABLE: "لا يمكن الإلغاء بعد الاستلام / Impossible après retrait",
  ALREADY_ASSIGNED: "أُسند بالفعل / Déjà attribuée",
};

function stateOf(o: Any): keyof (typeof T)["ar"]["st"] {
  if (o.status === "rejected")
    return o.reason === "ORDER_IGNORED" ? "no_driver" : "cancelled";
  return (
    ["pending", "prepare", "pickup", "completed"].includes(o.status)
      ? o.status
      : "pending"
  ) as never;
}
const active = (o: Any) => ["pending", "prepare", "pickup"].includes(o.status);
const ll = (c?: number[] | null) =>
  Array.isArray(c) && c.length >= 2
    ? { lat: Number(c[1]), lng: Number(c[0]) }
    : null;
const rid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

function Route({ o, x }: { o: Any; x: (typeof T)["ar"] }) {
  return (
    <div className="space-y-1">
      <div className="flex items-start gap-3">
        <span className="w-6 h-6 rounded-full bg-[#F1F2F4] grid place-items-center text-xs">
          ↓
        </span>
        <div className="min-w-0">
          <p className="font-bold truncate">{o.pickup?.name}</p>
          <p className="text-xs text-[#8A8F98]">{x.pickup}</p>
        </div>
      </div>
      <div className="ms-3 h-3 border-s-2 border-dashed border-[#C9CCD1]" />
      <div className="flex items-start gap-3">
        <span className="w-6 h-6 rounded-full bg-[#191a1d] text-white grid place-items-center text-xs">
          ●
        </span>
        <div className="min-w-0">
          <p className="font-bold truncate">
            {o.customer?.address || o.customer?.name}
          </p>
          <p className="text-xs text-[#8A8F98]">
            {o.customer?.name} · {x.dest}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function ShopDelivery() {
  const { lang, me, socket } = useShop();
  const x = T[lang];
  const [rows, setRows] = useState<Any[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2800);
  };
  const errText = (r: Any) => ERRS[r.code] ?? r.code ?? "Error";

  const load = useCallback(async () => {
    const r = await shopPost<Any[]>("storeDeliveries");
    if (r.status && Array.isArray(r.result)) setRows(r.result);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 12_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    const h = () => load();
    socket.on("storeDeliveryUpdate", h);
    return () => {
      socket.off("storeDeliveryUpdate", h);
    };
  }, [socket, load]);

  // عدّاد العروض محلياً
  useEffect(() => {
    const id = setInterval(() => {
      setRows((rs) =>
        rs.map((o) =>
          o.offers?.length
            ? {
                ...o,
                offers: o.offers
                  .map((f: Any) => ({
                    ...f,
                    expiresInSec: n(f.expiresInSec) - 1,
                  }))
                  .filter((f: Any) => f.expiresInSec > 0),
              }
            : o,
        ),
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const opened = rows.find((o) => o.orderId === openId) ?? null;

  return (
    <div className="grid lg:grid-cols-[420px_1fr] gap-5">
      <RequestForm
        x={x}
        storeLoc={ll(me?.location)}
        onSent={() => (flash(x.sent), load())}
        errText={errText}
      />
      <section>
        {(["active", "past"] as const).map((k) => {
          const list = rows.filter((o) =>
            k === "active" ? active(o) : !active(o),
          );
          if (!list.length && k === "past") return null;
          return (
            <div key={k} className="mb-6">
              <h2 className="text-lg font-black mb-3">
                {k === "active" ? x.active : x.past}
              </h2>
              {list.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E6E7EA] py-10 text-center text-[#8A8F98]">
                  {x.empty}
                </div>
              ) : (
                <div className="grid xl:grid-cols-2 gap-3">
                  {list.map((o) => {
                    const st = stateOf(o);
                    return (
                      <button
                        key={o.orderId}
                        onClick={() => setOpenId(o.orderId)}
                        className="text-start bg-white rounded-2xl border border-[#E6E7EA] p-4 hover:shadow-md transition"
                      >
                        <div className="flex gap-3">
                          <div className="flex-1 min-w-0">
                            <Route o={o} x={x} />
                          </div>
                          <div className="text-end shrink-0 space-y-2">
                            <span className="inline-block text-sm font-extrabold bg-[#E7F5EA] text-[#1E6B33] rounded-lg px-2 py-0.5">
                              {o.price} {curLabel(o.currency)}
                            </span>
                            <p className="text-sm font-black">
                              {o.distanceKm ?? "—"} {x.km}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center gap-2 text-xs">
                          <span
                            className={`font-bold rounded-full px-2 py-0.5 ${
                              st === "pending" || st === "no_driver"
                                ? "bg-[#FFE5E5] text-[#FF0000]"
                                : st === "completed"
                                  ? "bg-[#E7F5EA] text-[#1E6B33]"
                                  : "bg-[#F1F2F4]"
                            }`}
                          >
                            {x.st[st]}
                          </span>
                          {o.offers?.length > 0 && (
                            <span className="font-bold rounded-full px-2 py-0.5 bg-[#FF0000] text-white">
                              {o.offers.length} 💬
                            </span>
                          )}
                          <span className="ms-auto text-[#8A8F98]">
                            #{o.TrackingId}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </section>
      {opened && (
        <Detail
          o={opened}
          x={x}
          onClose={() => setOpenId(null)}
          reload={load}
          flash={flash}
          errText={errText}
        />
      )}
      {toast && (
        <div className="fixed bottom-6 inset-x-0 flex justify-center z-[60]">
          <div className="bg-[#191a1d] text-white px-5 py-3 rounded-full text-sm font-bold shadow-lg">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}

/** أزرار داخل الخريطة: الرجوع لموقع المحل، أو موقع الجهاز الحالي (GPS المتصفح) */
function MapJump({
  store,
  x,
  onMe,
}: {
  store: { lat: number; lng: number } | null;
  x: (typeof T)["ar"];
  onMe?: (p: { lat: number; lng: number }) => void;
}) {
  const map = useMap();
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [err, setErr] = useState(false);
  const go = (p: { lat: number; lng: number }, zoom = 17) => {
    map?.panTo(p);
    map?.setZoom(zoom);
  };
  const locate = () => {
    setErr(false);
    if (!("geolocation" in navigator)) return setErr(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(p);
        go(p);
        onMe?.(p);
      },
      () => setErr(true),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };
  return (
    <>
      {me && <Marker position={me} label="📍" />}
      <div className="absolute top-2 start-2 z-10 flex flex-col gap-1.5 items-start">
        {store && (
          <button type="button" onClick={() => go(store)} className="bg-white/95 rounded-full px-3 py-1 text-xs font-bold shadow">
            {x.go_store}
          </button>
        )}
        <button type="button" onClick={locate} className="bg-white/95 rounded-full px-3 py-1 text-xs font-bold shadow">
          {x.go_me}
        </button>
        {err && <span className="bg-white/95 rounded-lg px-2 py-1 text-[11px] font-bold text-[#FF0000] max-w-[14rem]">{x.geo_denied}</span>}
      </div>
    </>
  );
}

function RequestForm({
  x,
  storeLoc,
  onSent,
  errText,
}: {
  x: (typeof T)["ar"];
  storeLoc: { lat: number; lng: number } | null;
  onSent: () => void;
  errText: (r: Any) => string;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [goods, setGoods] = useState("");
  const [notes, setNotes] = useState("");
  const [to, setTo] = useState<{ lat: number; lng: number } | null>(null);
  // الخريطة تُحمَّل عند الطلب فقط (تكلفة Google Maps لكل تحميل)
  const [mapOpen, setMapOpen] = useState(false);
  const [big, setBig] = useState(false);
  const [quote, setQuote] = useState<Any | null>(null);
  const [vehicle, setVehicle] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const reqId = useRef(rid());

  const pin = async (p: { lat: number; lng: number }) => {
    setTo(p);
    setQuote(null);
    setMsg(null);
    const r = await shopPost<Any>("storeDeliveryQuote", { to: p });
    if (!r.status || !r.result) return setMsg(errText(r));
    setQuote(r.result);
    const v = r.result.vehicles?.[0];
    setVehicle(v?.cartype ?? null);
    setPrice(String(Math.max(n(v?.suggested), n(r.result.minPrice))));
  };

  const g = n(goods);
  const p = n(price);
  const sc = quote
    ? quote.storeCommissionType === "percent"
      ? Math.round((g * Math.min(100, n(quote.storeCommissionValue))) / 100)
      : n(quote.storeCommissionValue)
    : 0;
  const storeCommission = Math.min(g, sc);

  const submit = async () => {
    if (!to || !quote) return setMsg(x.pin);
    setBusy(true);
    setMsg(null);
    const r = await shopPost("storeDeliveryCreate", {
      customerName: name,
      customerPhone: phone,
      address,
      notes,
      to,
      goodsAmount: g,
      price: p,
      vehicle,
      quoteToken: quote.quoteToken,
      requestId: reqId.current,
    });
    setBusy(false);
    if (!r.status) {
      if (String(r.code).startsWith("QUOTE_")) reqId.current = rid();
      return setMsg(errText(r));
    }
    reqId.current = rid();
    setName("");
    setPhone("");
    setAddress("");
    setGoods("");
    setNotes("");
    setTo(null);
    setMapOpen(false);
    setQuote(null);
    onSent();
  };

  const inputCls =
    "w-full bg-[#F1F2F4] rounded-xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#191a1d]";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="bg-white rounded-2xl border border-[#E6E7EA] p-4 h-fit lg:sticky lg:top-24 space-y-3"
    >
      <h2 className="text-lg font-black">{x.new_req}</h2>
      <div className="grid grid-cols-2 gap-2">
        <input
          className={inputCls}
          placeholder={x.customer_name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          className={inputCls}
          placeholder={x.customer_phone}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          dir="ltr"
          inputMode="tel"
        />
      </div>
      {!mapOpen ? (
        <button
          type="button"
          onClick={() => setMapOpen(true)}
          className={`w-full py-3 rounded-xl font-bold border-2 border-dashed transition ${
            to
              ? "border-[#1E8E3E] text-[#1E6B33] bg-[#E7F5EA]"
              : "border-[#191a1d] hover:bg-[#F1F2F4]"
          }`}
        >
          {to ? x.picked : x.pick_btn}
        </button>
      ) : (
        <div
          className={
            big
              ? "fixed inset-3 md:inset-8 z-[80] rounded-2xl overflow-hidden border border-[#E6E7EA] shadow-2xl bg-white"
              : "rounded-xl overflow-hidden border border-[#E6E7EA] h-56 relative"
          }
        >
          {KEY ? (
            <APIProvider apiKey={KEY}>
              <Map
                defaultCenter={storeLoc ?? { lat: 36.75, lng: 3.06 }}
                defaultZoom={13}
                gestureHandling="greedy"
                disableDefaultUI
                onClick={(e: MapMouseEvent) => {
                  const l = e.detail.latLng;
                  if (l) pin({ lat: l.lat, lng: l.lng });
                }}
              >
                {storeLoc && <Marker position={storeLoc} label="🏪" />}
                <MapJump store={storeLoc} x={x} />
                {to && (
                  <Marker
                    position={to}
                    draggable
                    onDragEnd={(e) =>
                      e.latLng &&
                      pin({ lat: e.latLng.lat(), lng: e.latLng.lng() })
                    }
                  />
                )}
              </Map>
            </APIProvider>
          ) : (
            <div className="h-full grid place-items-center text-xs text-[#8A8F98]">
              NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
            </div>
          )}
          {!to && (
            <div className="absolute bottom-2 inset-x-2 text-center text-xs font-bold bg-white/90 rounded-lg py-1.5">
              {x.pin}
            </div>
          )}
          <div className="absolute top-2 end-2 flex gap-2">
            <button
              type="button"
              onClick={() => setBig(!big)}
              className="bg-white/95 rounded-full px-3 py-1 text-xs font-bold shadow"
            >
              {big ? x.shrink : x.enlarge}
            </button>
            <button
              type="button"
              onClick={() => {
                setBig(false);
                setMapOpen(false);
              }}
              className="bg-white/95 rounded-full px-3 py-1 text-xs font-bold shadow"
            >
              {x.hide_map}
            </button>
          </div>
        </div>
      )}
      <input
        className={inputCls}
        placeholder={x.address}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
      />
      <input
        className={inputCls}
        placeholder={x.goods}
        value={goods}
        onChange={(e) => setGoods(e.target.value.replace(/\D/g, ""))}
        inputMode="numeric"
      />
      {quote && (
        <>
          <p className="text-xs text-[#8A8F98]">
            {quote.distanceKm} {x.km} · ~{quote.minutes} min
          </p>
          {quote.vehicles?.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {quote.vehicles.map((v: Any) => (
                <button
                  type="button"
                  key={v.cartype}
                  onClick={() => {
                    setVehicle(v.cartype);
                    setPrice(
                      String(Math.max(n(v.suggested), n(quote.minPrice))),
                    );
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border ${vehicle === v.cartype ? "bg-[#191a1d] text-white border-[#191a1d]" : "border-[#E6E7EA]"}`}
                >
                  {v.labels?.ar ?? v.cartype} · {v.suggested}
                </button>
              ))}
            </div>
          )}
          <div>
            <label className="text-xs font-bold text-[#8A8F98]">
              {x.price} ({x.suggested}:{" "}
              {quote.vehicles?.find((v: Any) => v.cartype === vehicle)
                ?.suggested ?? "—"}{" "}
              · {x.min}: {quote.minPrice})
            </label>
            <input
              className={inputCls + " text-lg font-black"}
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
            />
          </div>
          <div className="bg-[#F1F2F4] rounded-xl p-3 text-sm">
            <p className="font-bold">
              {x.pays_you}: {g - storeCommission} {curLabel(quote.currency)}
            </p>
            <p>
              {x.customer_pays}: {g + p} {curLabel(quote.currency)}
            </p>
          </div>
        </>
      )}
      <textarea
        className={inputCls}
        rows={2}
        placeholder={x.notes}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      {msg && <p className="text-sm font-bold text-[#FF0000]">{msg}</p>}
      <button
        disabled={busy || !quote}
        className="w-full py-3 rounded-full bg-[#FF0000] text-white font-extrabold disabled:opacity-40"
      >
        {busy ? "…" : x.send}
      </button>
    </form>
  );
}

function Detail({
  o,
  x,
  onClose,
  reload,
  flash,
  errText,
}: {
  o: Any;
  x: (typeof T)["ar"];
  onClose: () => void;
  reload: () => void;
  flash: (m: string) => void;
  errText: (r: Any) => string;
}) {
  const [busy, setBusy] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [big, setBig] = useState(false);
  const st = stateOf(o);
  const picked = o.steps?.PICKED_UP === true;
  const cancellable =
    (o.status === "pending" || o.status === "prepare" || st === "no_driver") &&
    !picked;
  const store = ll(o.pickup?.coordinates);
  const drop = ll(o.customer?.coordinates);
  const car = ll(o.driver?.location);
  const center = useMemo(
    () => car ?? store ?? drop ?? { lat: 36.75, lng: 3.06 },
    [car, store, drop],
  );

  const run = async (path: string, body: Any, ok?: string) => {
    if (busy) return;
    setBusy(true);
    const r = await shopPost<Any>(path, { orderId: o.orderId, ...body });
    setBusy(false);
    if (!r.status) flash(errText(r));
    else if (ok) flash(ok);
    reload();
    return r;
  };

  return (
    <div className="fixed inset-0 z-50 flex" onClick={onClose}>
      <div className="flex-1 bg-black/40" />
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl h-full bg-white overflow-y-auto"
      >
        {mapOpen && (
          <div
            className={
              big
                ? "fixed inset-3 md:inset-8 z-[80] rounded-2xl overflow-hidden shadow-2xl bg-[#F1F2F4]"
                : "h-64 bg-[#F1F2F4] relative"
            }
          >
            {KEY && (
              <APIProvider apiKey={KEY}>
                <Map
                  defaultCenter={center}
                  defaultZoom={13}
                  disableDefaultUI
                  gestureHandling="greedy"
                >
                  {store && <Marker position={store} label="🏪" />}
                  <MapJump store={store} x={x} />
                  {drop && <Marker position={drop} />}
                  {car && <Marker position={car} label="🛵" />}
                </Map>
              </APIProvider>
            )}
            <div className="absolute top-2 end-2 flex gap-2">
              <button
                onClick={() => setBig(!big)}
                className="bg-white/95 rounded-full px-3 py-1 text-xs font-bold shadow"
              >
                {big ? x.shrink : x.enlarge}
              </button>
              <button
                onClick={() => {
                  setBig(false);
                  setMapOpen(false);
                }}
                className="bg-white/95 rounded-full px-3 py-1 text-xs font-bold shadow"
              >
                {x.hide_map}
              </button>
            </div>
          </div>
        )}
        <div className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <h3 className="text-xl font-black">#{o.TrackingId}</h3>
            <span className="text-xs font-bold rounded-full px-2 py-0.5 bg-[#F1F2F4]">
              {x.st[st]}
            </span>
            {!mapOpen && (
              <button
                onClick={() => setMapOpen(true)}
                className="ms-auto px-3 py-1.5 rounded-full border border-[#191a1d] text-xs font-bold"
              >
                {x.show_map}
              </button>
            )}
            <button
              onClick={onClose}
              className={`${mapOpen ? "ms-auto " : ""}w-9 h-9 rounded-full bg-[#F1F2F4] font-black`}
            >
              ×
            </button>
          </div>
          <div className="rounded-2xl border border-[#E6E7EA] p-4 flex gap-3">
            <div className="flex-1 min-w-0">
              <Route o={o} x={x} />
            </div>
            <div className="text-end space-y-2">
              <span className="inline-block text-sm font-extrabold bg-[#E7F5EA] text-[#1E6B33] rounded-lg px-2 py-0.5">
                {o.price} {curLabel(o.currency)}
              </span>
              <p className="text-sm font-black">
                {o.distanceKm ?? "—"} {x.km}
              </p>
            </div>
          </div>

          {o.driver && (
            <div className="mt-4 rounded-2xl border border-[#E6E7EA] p-3 flex items-center gap-3">
              {o.driver.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={o.driver.image}
                  alt=""
                  className="w-11 h-11 rounded-full object-cover"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-[#F1F2F4]" />
              )}
              <div className="flex-1">
                <p className="font-bold">{o.driver.name}</p>
                <p className="text-xs text-[#8A8F98]">{o.driver.vehicle}</p>
              </div>
              {o.driver.phone && (
                <a
                  href={`tel:${o.driver.phone}`}
                  className="px-4 py-2 rounded-full bg-[#191a1d] text-white text-sm font-bold"
                >
                  {x.call}
                </a>
              )}
            </div>
          )}

          {o.status === "pending" && (
            <div className="mt-4">
              {o.offers?.length ? (
                <>
                  <p className="font-extrabold mb-2">{x.offers}</p>
                  <div className="space-y-2">
                    {o.offers.map((f: Any) => (
                      <div
                        key={f.id}
                        className="rounded-2xl border border-[#E6E7EA] p-3 flex items-center gap-3"
                      >
                        {f.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={f.image}
                            alt=""
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[#F1F2F4]" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate">{f.name}</p>
                          <p className="text-xs text-[#8A8F98]">
                            {f.vehicle}
                            {f.distanceM != null
                              ? ` · ${(n(f.distanceM) / 1000).toFixed(1)} km`
                              : ""}{" "}
                            · {f.expiresInSec}s
                          </p>
                        </div>
                        <button
                          disabled={busy}
                          onClick={() =>
                            run("storeDeliveryChoose", { driverId: f.id }, "✅")
                          }
                          className="px-4 py-2 rounded-full bg-[#FF0000] text-white font-black disabled:opacity-40"
                        >
                          {f.price} {curLabel(o.currency)}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="bg-[#F1F2F4] rounded-xl p-3 text-sm">
                  ⏳ {x.waiting}
                </p>
              )}
            </div>
          )}

          <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
            <Info k={x.customer_name} v={o.customer?.name} />
            <Info k={x.customer_phone} v={o.customer?.phone} />
            <Info k={x.trip} v={o.minutes ? `${o.minutes} min` : "—"} />
            <Info k={x.goods} v={`${n(o.goodsAmount)} ${curLabel(o.currency)}`} />
            <Info k={x.pays_you} v={`${n(o.money?.payStore)} ${curLabel(o.currency)}`} />
            <Info
              k={x.customer_pays}
              v={`${n(o.money?.collect)} ${curLabel(o.currency)}`}
            />
          </div>
          {o.customer?.notes && (
            <p className="mt-4 rounded-xl border border-[#E6E7EA] p-3 text-sm">
              📝 {o.customer.notes}
            </p>
          )}
          {n(o.cancel?.fee) > 0 && (
            <p className="mt-3 text-sm font-bold text-[#FF0000]">
              {x.fee_due}: {o.cancel.fee} {curLabel(o.currency)}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {(o.status === "pending" || st === "no_driver") &&
              [50, 100].map((add) => (
                <button
                  key={add}
                  disabled={busy}
                  onClick={() => run("storeDeliveryRaise", { add })}
                  className="px-4 py-2.5 rounded-full border border-[#191a1d] font-bold disabled:opacity-40"
                >
                  {x.raise} +{add}
                </button>
              ))}
            {cancellable && (
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm(o.driver ? x.cancel_q2 : x.cancel_q))
                    run("storeDeliveryCancel", {}, "✅");
                }}
                className="ms-auto px-4 py-2.5 rounded-full font-bold text-[#FF0000] hover:bg-[#FFE5E5] disabled:opacity-40"
              >
                {x.cancel}
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Info({ k, v }: { k: string; v?: string | null }) {
  return (
    <div>
      <p className="text-xs text-[#8A8F98]">{k}</p>
      <p className="font-bold">{v || "—"}</p>
    </div>
  );
}

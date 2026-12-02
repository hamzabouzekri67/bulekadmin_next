"use client";

import ClientDeliveryEditor, { EMPTY_CD, type ClientDelivery } from "./ClientDeliveryEditor";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Calculator, Loader2, MapPin, Package, Plus, Save, Trash2, Truck, X } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/app/context/I18nContext";
import { dashPost } from "@/lib/dashApi";
import VehicleServices from "./VehicleServices";
import dynamic from "next/dynamic";

const CenterMap = dynamic(() => import("./CenterMap"), { ssr: false });

/*
 * مناطق توصيل الطرود (colis_region) — السوبر أدمين فقط (web_backend service/colis_regions.ts).
 * bulek_backend يقرأ هذه القيم مباشرة (service/colis_pricing.ts): التعديل يسري على الطلبات الجديدة فوراً.
 */

type Langs = { ar?: string; fr?: string; en?: string };
interface Vehicle {
  _id?: string;
  cartype: string;
  image: string;
  message: string;
  enabled: boolean;
  extraFee: number | string;
  labels: Langs;
  descriptions: Langs;
}
interface AppCountry {
  country: string;
  currency: string;
  timeZone: string;
  status: boolean;
  regions: { ville: string; lat: number | null; lng: number | null }[];
}
interface ColisRegion {
  _id?: string;
  country: string;
  ville: string;
  lat: number | string | null;
  lng: number | string | null;
  isActive: boolean;
  allowInterCity: boolean;
  /** اختياري: مدن مرتبطة يُسمح بالإرسال بينها */
  linkedRegionIds: string[];
  /** المركز كان محفوظاً معكوساً [lat, lng] وصُحّح للعرض — يُصلَح في القاعدة عند الحفظ */
  centerSwapped?: boolean;
  radius_km: number | string;
  basePrice: number | string;
  threshold_km: number | string;
  extraKmRate: number | string;
  feeService: number | string;
  feedelivery: number | string;
  maxDistanceKm: number | string;
  perMinuteRate: number | string;
  minPrice: number | string;
  maxPrice: number | string;
  freeWaitMinutes: number | string;
  waitingRate: number | string;
  distanceMode: "road" | "straight";
  /** طلب سائق من المحل (bulek_backend service/store_delivery.ts) */
  storeDelivery?: StoreDelivery;
  /** طلب سائق من الزبون (Bulek Eats) */
  clientDelivery?: ClientDelivery;
  openTime: string;
  closeTime: string;
  currency: string;
  timeZone: string;
  options: Vehicle[];
  updatedAt?: string | null;
}

interface StoreDelivery {
  enabled: boolean;
  minPrice: number | string;
  storeCommissionType: "percent" | "fixed";
  storeCommissionValue: number | string;
  driverCommissionType: "percent" | "fixed";
  driverCommissionValue: number | string;
  waveSize?: number | string;
  offerSeconds?: number | string;
  counterMaxPct?: number | string;
  cancelFee?: number | string;
  cancelMinMeters?: number | string;
}

const EMPTY_SD: StoreDelivery = {
  enabled: false,
  minPrice: 0,
  storeCommissionType: "fixed",
  storeCommissionValue: 0,
  driverCommissionType: "fixed",
  driverCommissionValue: 0,
  waveSize: 5,
  offerSeconds: 60,
  counterMaxPct: 100,
  cancelFee: 100,
  cancelMinMeters: 300,
};

const EMPTY: ColisRegion = {
  country: "",
  ville: "",
  lat: "",
  lng: "",
  isActive: true,
  allowInterCity: false,
  linkedRegionIds: [],
  radius_km: 15,
  basePrice: 200,
  threshold_km: 5,
  extraKmRate: 70,
  feeService: 50,
  feedelivery: 0,
  maxDistanceKm: 0,
  perMinuteRate: 0,
  minPrice: 0,
  maxPrice: 0,
  freeWaitMinutes: 5,
  waitingRate: 0,
  distanceMode: "road",
  openTime: "08:00",
  closeTime: "22:00",
  currency: "DZD",
  timeZone: "Africa/Algiers",
  options: [
    { cartype: "moto", image: "", message: "moto_desc", enabled: true, extraFee: 0, labels: { ar: "دراجة نارية", fr: "Moto" }, descriptions: {} },
  ],
};

const ERRORS: Record<string, [string, string]> = {
  INVALID_VILLE: ["اسم المدينة غير صالح", "Nom de ville invalide"],
  INVALID_CENTER: ["إحداثيات المركز غير صالحة", "Coordonnées du centre invalides"],
  INVALID_NUMBER: ["قيمة رقمية غير صالحة", "Valeur numérique invalide"],
  INVALID_DATE: ["تاريخ غير صالح (البداية قبل النهاية)", "Date invalide (début avant fin)"],
  INVALID_HOURS: ["ساعات العمل غير صالحة (HH:MM)", "Horaires invalides (HH:MM)"],
  INVALID_CURRENCY: ["العملة غير صالحة (3 أحرف)", "Devise invalide (3 lettres)"],
  INVALID_TIMEZONE: ["المنطقة الزمنية غير صالحة", "Fuseau horaire invalide"],
  INVALID_CARTYPE: ["رمز المركبة: أحرف لاتينية صغيرة وأرقام و _ فقط", "Code véhicule : a-z, 0-9 et _ uniquement"],
  DUPLICATE_CARTYPE: ["رمز مركبة مكرر", "Code véhicule en double"],
  INVALID_IMAGE: ["رابط الصورة يجب أن يبدأ بـ https://", "L'image doit commencer par https://"],
  TOO_MANY_VEHICLES: ["10 مركبات كحد أقصى", "10 véhicules maximum"],
  VILLE_EXISTS: ["هذه المدينة موجودة", "Cette ville existe déjà"],
  MAX_BELOW_MIN: ["الحد الأقصى أقل من الحد الأدنى", "Le prix maximum est inférieur au minimum"],
  CITY_NOT_IN_APP: ["اختر مدينة من مدن التطبيق", "Choisissez une ville de l'application"],
  NOT_FOUND: ["المنطقة غير موجودة", "Région introuvable"],
  FORBIDDEN: ["للمسؤول الأعلى فقط", "Réservé au super administrateur"],
};

const n = (v: unknown, d = 0) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};

/** نفس صيغة bulek_backend service/colis_pricing.ts basePriceFor */
function priceFor(dist: number, r: ColisRegion, minutes = 0) {
  const base = n(r.basePrice, 200);
  const th = n(r.threshold_km, 5);
  const rate = n(r.extraKmRate, 70);
  const fee = n(r.feeService, 0);
  const variable = Math.max(0, dist - th) * rate + Math.max(0, minutes) * n(r.perMinuteRate, 0);
  let price = base + fee + variable;
  if (variable > 0) price = Math.ceil(price / 10) * 10;
  const min = n(r.minPrice, 0);
  const max = n(r.maxPrice, 0);
  if (min > 0) price = Math.max(price, min);
  if (max > 0 && max >= min) price = Math.min(price, max);
  return price;
}


/** «36.75,3.05» أو رابط Google Maps (@36.75,3.05 أو q=36.75,3.05) */
function parseLatLng(s: string): [number, number] | null {
  const m = s.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

export default function ColisRegionsPage() {
  const { user } = useUser();
  const { lang } = useI18n();
  const ar = lang === "ar";
  const tx = (a: string, f: string) => (ar ? a : f);

  const [rows, setRows] = useState<ColisRegion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<ColisRegion | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [simKm, setSimKm] = useState(8);
  const [cities, setCities] = useState<AppCountry[]>([]);

  const errText = (code?: string, field?: string) => {
    const e = code ? ERRORS[code] : null;
    const base = e ? tx(e[0], e[1]) : tx("فشل الحفظ", "Échec de l'enregistrement");
    return field ? `${base} (${field})` : base;
  };

  const load = useCallback(async () => {
    setLoading(true);
    const [r, c] = await Promise.all([
      dashPost<ColisRegion[]>("/dash/colisRegions"),
      dashPost<AppCountry[]>("/dash/colisAppCities"),
    ]);
    if (c?.status) setCities(c.result ?? []);
    if (r?.status) {
      setRows(r.result ?? []);
      setError("");
    } else setError(r ? errText(r.code) : tx("فشل الاتصال", "Erreur de connexion"));
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const save = async () => {
    if (!edit) return;
    setSaving(true);
    setFormError("");
    const r = await dashPost<ColisRegion>("/dash/saveColisRegion", edit);
    setSaving(false);
    if (r?.status) {
      setEdit(null);
      load();
    } else setFormError(r ? errText(r.code, (r as { field?: string }).field) : tx("فشل الاتصال", "Erreur de connexion"));
  };

  const remove = async (r: ColisRegion) => {
    if (!confirm(tx(`حذف منطقة «${r.ville}»؟ لن تُقبل طلبات طرود فيها.`, `Supprimer « ${r.ville} » ? Plus aucun colis n'y sera accepté.`))) return;
    const res = await dashPost("/dash/deleteColisRegion", { _id: r._id });
    if (res?.status) load();
    else alert(errText(res?.code));
  };

  const toggleActive = async (r: ColisRegion) => {
    const res = await dashPost("/dash/saveColisRegion", { ...r, isActive: !r.isActive });
    if (res?.status) load();
    else alert(errText(res?.code, (res as { field?: string } | null)?.field));
  };

  if (user && user.role !== "super_admin") {
    return <div className="p-10 text-center text-gray-500">{tx("للمسؤول الأعلى فقط", "Réservé au super administrateur")}</div>;
  }

  return (
    <div className="p-4 sm:p-6 lg:p-10 bg-gray-100 min-h-screen text-gray-900" dir={ar ? "rtl" : "ltr"}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-red-600 text-white flex items-center justify-center">
            <Package size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-black">{tx("مناطق توصيل الطرود", "Zones de livraison de colis")}</h1>
            <p className="text-xs text-gray-500">
              {tx("المدن، الأسعار، المركبات وساعات العمل — يسري على الطلبات الجديدة فوراً", "Villes, prix, véhicules et horaires — appliqué immédiatement aux nouvelles commandes")}
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setFormError("");
            setEdit(structuredClone(EMPTY));
          }}
          className="flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-2xl"
        >
          <Plus size={16} /> {tx("إضافة مدينة", "Ajouter une ville")}
        </button>
      </div>

      <VehicleServices tx={tx} />

      {error && <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-sm border border-red-200">{error}</div>}

      {loading ? (
        <div className="flex justify-center p-16">
          <Loader2 className="animate-spin text-red-600" size={32} />
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-3xl p-14 text-center text-gray-500 border border-gray-200">
          {tx("لا توجد أي منطقة — توصيل الطرود غير متاح في أي مدينة.", "Aucune zone — la livraison de colis n'est disponible nulle part.")}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const enabled = r.options.filter((o) => o.enabled);
            return (
              <div key={r._id} className={`bg-white rounded-3xl border p-5 shadow-sm ${r.isActive ? "border-gray-200" : "border-gray-300 opacity-70"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-black flex items-center gap-2">
                      <MapPin size={18} className="text-red-600" /> {r.ville}
                      {r.country && <span className="text-xs font-semibold text-gray-400">· {r.country}</span>}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {tx("نصف القطر", "Rayon")}: {r.radius_km} km ·{" "}
                      {r.openTime && r.closeTime ? `${r.openTime} → ${r.closeTime}` : "24/24"}
                    </p>
                  </div>
                  <button
                    onClick={() => toggleActive(r)}
                    className={`text-xs font-bold px-3 py-1 rounded-full ${r.isActive ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}
                  >
                    {r.isActive ? tx("مفعّلة", "Active") : tx("متوقفة", "Inactive")}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                  <Stat label={tx("السعر الأساسي", "Prix de base")} value={`${n(r.basePrice) + n(r.feeService)} ${r.currency}`} />
                  <Stat label={tx(`حتى ${r.threshold_km} كم`, `Jusqu'à ${r.threshold_km} km`)} value={`+${r.extraKmRate}/km`} />
                  <Stat
                    label={tx("بين المدن", "Inter-villes")}
                    value={
                      r.allowInterCity
                        ? tx("الكل", "Toutes")
                        : r.linkedRegionIds?.length
                          ? `${r.linkedRegionIds.length} ${tx("مرتبطة", "liée(s)")}`
                          : tx("لا", "Non")
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {enabled.length === 0 && r.options.length > 0 && (
                    <span className="text-xs text-red-600 font-bold">{tx("كل المركبات معطلة!", "Tous les véhicules désactivés !")}</span>
                  )}
                  {r.options.map((o) => (
                    <span
                      key={o.cartype}
                      className={`text-xs px-2.5 py-1 rounded-full border ${o.enabled ? "bg-gray-50 border-gray-200 text-gray-800" : "bg-white border-dashed border-gray-300 text-gray-400 line-through"}`}
                    >
                      <Truck size={11} className="inline -mt-0.5" /> {o.labels?.[ar ? "ar" : "fr"] || o.cartype}
                      {n(o.extraFee) > 0 && ` +${o.extraFee}`}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 mt-5">
                  <button
                    onClick={() => {
                      setFormError("");
                      const copy = structuredClone(r);
                      if (!copy.country) {
                        const key = copy.ville.trim().toLowerCase();
                        copy.country =
                          cities.find((c) => c.regions.some((x) => x.ville.trim().toLowerCase() === key))?.country ?? "";
                      }
                      setEdit(copy);
                    }}
                    className="flex-1 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-sm font-bold"
                  >
                    {tx("تعديل", "Modifier")}
                  </button>
                  <button onClick={() => remove(r)} className="px-3 py-2 rounded-xl bg-red-50 text-red-700 hover:bg-red-100">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {edit && (
        <Editor
          value={edit}
          onChange={setEdit}
          onClose={() => setEdit(null)}
          onSave={save}
          saving={saving}
          error={formError}
          tx={tx}
          ar={ar}
          simKm={simKm}
          setSimKm={setSimKm}
          cities={cities}
          taken={rows.filter((x) => x._id !== edit._id).map((x) => x.ville.trim().toLowerCase())}
          others={rows.filter((x) => x._id && x._id !== edit._id).map((x) => ({ _id: x._id!, ville: x.ville }))}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-xl p-2 border border-gray-100">
      <div className="text-[10px] text-gray-500">{label}</div>
      <div className="text-sm font-black">{value}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-gray-700">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="text-[11px] text-gray-400 mt-0.5 block">{hint}</span>}
    </label>
  );
}

const inputCls = "w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500";

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex items-center gap-2 text-sm font-semibold">
      <span className={`w-10 h-6 rounded-full relative transition ${checked ? "bg-red-600" : "bg-gray-300"}`}>
        <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${checked ? "right-1" : "right-5"}`} />
      </span>
      {label}
    </button>
  );
}

function Editor({
  value: r,
  onChange,
  onClose,
  onSave,
  saving,
  error,
  tx,
  ar,
  simKm,
  setSimKm,
  cities,
  taken,
  others,
}: {
  value: ColisRegion;
  onChange: (r: ColisRegion) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  error: string;
  tx: (a: string, f: string) => string;
  ar: boolean;
  simKm: number;
  setSimKm: (n: number) => void;
  cities: AppCountry[];
  taken: string[];
  others: { _id: string; ville: string }[];
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const interMode: "none" | "linked" | "all" = r.allowInterCity ? "all" : r.linkedRegionIds.length || linkOpen ? "linked" : "none";
  const country = cities.find((c) => c.country === r.country);
  const set = <K extends keyof ColisRegion>(k: K, v: ColisRegion[K]) => onChange({ ...r, [k]: v });
  const setVehicle = (i: number, patch: Partial<Vehicle>) =>
    onChange({ ...r, options: r.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const move = (i: number, d: number) => {
    const list = [...r.options];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    onChange({ ...r, options: list });
  };
  const allDay = !r.openTime && !r.closeTime;
  // وقت الرحلة التقديري للمحاكاة: ~30 كم/س في المدينة (الخادم يأخذ الوقت الفعلي من Valhalla)
  const simMinutes = Math.round((simKm / 30) * 60);
  const base = useMemo(() => priceFor(simKm, r, simMinutes), [simKm, r, simMinutes]);
  const commissionPct = Math.round(n(r.feedelivery) * 1000) / 10;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-3xl max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-7"
        onClick={(e) => e.stopPropagation()}
        dir={ar ? "rtl" : "ltr"}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-black">{r._id ? `${tx("تعديل", "Modifier")} — ${r.ville}` : tx("مدينة جديدة", "Nouvelle ville")}</h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>

        {/* المدينة والتغطية */}
        <Section title={tx("المدينة والتغطية", "Ville et couverture")}>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={tx("الدولة", "Pays")}>
              <select
                className={inputCls}
                value={r.country}
                onChange={(e) => {
                  const c = cities.find((x) => x.country === e.target.value);
                  onChange({ ...r, country: e.target.value, ville: "", currency: c?.currency ?? r.currency, timeZone: c?.timeZone ?? r.timeZone });
                }}
              >
                <option value="">{tx("— اختر الدولة —", "— Choisir le pays —")}</option>
                {cities.map((c) => (
                  <option key={c.country} value={c.country}>
                    {c.country}
                    {!c.status ? ` (${tx("متوقفة", "inactive")})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={tx("المدينة (من مدن التطبيق)", "Ville (de l'application)")}
              hint={tx("المدن المضافة في «إعدادات المناطق» فقط", "Uniquement les villes de « Paramètres des régions »")}
            >
              <select
                className={inputCls}
                value={r.ville}
                disabled={!country}
                onChange={(e) => {
                  const city = country?.regions.find((x) => x.ville === e.target.value);
                  const hasCenter = r.lat !== "" && r.lat !== null && r._id;
                  onChange({
                    ...r,
                    ville: e.target.value,
                    // المركز من إحداثيات المدينة في التطبيق (يمكن تعديله بعدها)
                    lat: !hasCenter && city?.lat != null ? city.lat : r.lat,
                    lng: !hasCenter && city?.lng != null ? city.lng : r.lng,
                  });
                }}
              >
                <option value="">{tx("— اختر المدينة —", "— Choisir la ville —")}</option>
                {(country?.regions ?? []).map((c) => {
                  const used = taken.includes(c.ville.trim().toLowerCase());
                  return (
                    <option key={c.ville} value={c.ville} disabled={used}>
                      {c.ville}
                      {used ? ` (${tx("مضافة", "déjà ajoutée")})` : ""}
                    </option>
                  );
                })}
                {/* منطقة قديمة باسم غير موجود في التطبيق */}
                {r.ville && country && !country.regions.some((c) => c.ville === r.ville) && (
                  <option value={r.ville} disabled>
                    {r.ville} ({tx("ليست في التطبيق", "hors application")})
                  </option>
                )}
              </select>
            </Field>
            <Field
              label={tx("المركز (lat,lng)", "Centre (lat,lng)")}
              hint={tx("أو حدده على الخريطة بالأسفل، أو الصق رابط Google Maps", "Ou choisissez-le sur la carte ci-dessous, ou collez un lien Google Maps")}
            >
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  dir="ltr"
                  value={r.lat !== "" && r.lat !== null ? `${r.lat},${r.lng}` : ""}
                  onChange={(e) => {
                    const p = parseLatLng(e.target.value);
                    if (p) onChange({ ...r, lat: p[0], lng: p[1] });
                    else if (!e.target.value) onChange({ ...r, lat: "", lng: "" });
                  }}
                  placeholder="35.6971,-0.6308"
                />
                {/* المركز يظهر في المكان الخطأ → عكس lat/lng */}
                <button
                  type="button"
                  title={tx("عكس lat و lng", "Inverser lat et lng")}
                  disabled={r.lat === "" || r.lat === null}
                  onClick={() => onChange({ ...r, lat: r.lng, lng: r.lat, centerSwapped: false })}
                  className="shrink-0 px-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-black disabled:opacity-40"
                >
                  ⇄
                </button>
              </div>
              {r.centerSwapped && (
                <span className="block mt-1 text-[11px] font-bold text-amber-700">
                  {tx("كان المركز محفوظاً معكوساً وصُحّح تلقائياً — اضغط «حفظ» لتثبيت التصحيح.", "Le centre était inversé et a été corrigé — cliquez « Enregistrer » pour l'appliquer.")}
                </span>
              )}
            </Field>
            <Field
              label={tx("نصف قطر التغطية (كم)", "Rayon de couverture (km)")}
              hint={tx("كل نقطة أبعد من هذا عن المركز = خارج الخدمة", "Au-delà du centre = hors service")}
            >
              <input type="number" min={1} max={300} className={inputCls} value={r.radius_km} onChange={(e) => set("radius_km", e.target.value)} />
            </Field>
            <div className="flex items-end sm:col-span-2">
              <Toggle checked={r.isActive} onChange={(v) => set("isActive", v)} label={tx("الخدمة مفعّلة في هذه المدينة", "Service actif dans cette ville")} />
            </div>
          </div>
          {/* الخريطة: نقرة أو سحب الدبوس لتحديد المركز، والدائرة = منطقة التغطية */}
          <div className="mt-3">
            <div className="h-72 sm:h-80 rounded-2xl overflow-hidden border border-gray-200 bg-gray-50">
              <CenterMap
                center={r.lat !== "" && r.lat !== null && r.lng !== "" && r.lng !== null ? { lat: n(r.lat), lng: n(r.lng) } : null}
                radiusKm={n(r.radius_km, 15)}
                fitKey={`${r.ville}|${r.radius_km}|${r.lat === "" || r.lat === null ? "none" : "set"}`}
                onChange={(c) => onChange({ ...r, lat: c.lat, lng: c.lng })}
              />
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              {tx(
                "انقر على الخريطة أو اسحب الدبوس لتحديد المركز. الدائرة الحمراء = منطقة التغطية.",
                "Cliquez sur la carte ou déplacez l'épingle pour fixer le centre. Le cercle rouge = zone couverte.",
              )}
            </p>
          </div>
        </Section>

        {/* الأسعار */}
        <Section title={tx("الأسعار", "Prix")}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Field label={tx(`السعر الأساسي (${r.currency})`, `Prix de base (${r.currency})`)}>
              <input type="number" min={0} className={inputCls} value={r.basePrice} onChange={(e) => set("basePrice", e.target.value)} />
            </Field>
            <Field label={tx("المسافة المشمولة (كم)", "Distance incluse (km)")}>
              <input type="number" min={0} step={0.5} className={inputCls} value={r.threshold_km} onChange={(e) => set("threshold_km", e.target.value)} />
            </Field>
            <Field label={tx("سعر كل كم إضافي", "Prix par km supplémentaire")}>
              <input type="number" min={0} className={inputCls} value={r.extraKmRate} onChange={(e) => set("extraKmRate", e.target.value)} />
            </Field>
            <Field label={tx("رسوم الخدمة", "Frais de service")}>
              <input type="number" min={0} className={inputCls} value={r.feeService} onChange={(e) => set("feeService", e.target.value)} />
            </Field>
            <Field
              label={tx("عمولة المنصة من السعر الأساسي (%)", "Commission sur le prix de base (%)")}
              hint={tx(
                `يُخصم من رصيد السائق: ${Math.round(n(r.basePrice) * n(r.feedelivery) + n(r.feeService))} ${r.currency}`,
                `Débité du solde du livreur : ${Math.round(n(r.basePrice) * n(r.feedelivery) + n(r.feeService))} ${r.currency}`,
              )}
            >
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                className={inputCls}
                value={commissionPct}
                onChange={(e) => set("feedelivery", Math.min(1, Math.max(0, n(e.target.value) / 100)))}
              />
            </Field>
            <Field label={tx("العملة", "Devise")} hint={tx("من إعدادات الدولة", "Selon le pays")}>
              <input className={`${inputCls} opacity-70`} dir="ltr" value={country?.currency ?? r.currency} readOnly />
            </Field>
            <Field label={tx("سعر كل دقيقة من وقت الرحلة", "Prix par minute de trajet")} hint={tx("0 = لا يُحسب", "0 = non facturé")}>
              <input type="number" min={0} step={0.5} className={inputCls} value={r.perMinuteRate} onChange={(e) => set("perMinuteRate", e.target.value)} />
            </Field>
            <Field label={tx("الحد الأدنى للسعر", "Prix minimum")} hint={tx("0 = بلا حد", "0 = sans limite")}>
              <input type="number" min={0} className={inputCls} value={r.minPrice} onChange={(e) => set("minPrice", e.target.value)} />
            </Field>
            <Field label={tx("الحد الأقصى للسعر", "Prix maximum")} hint={tx("0 = بلا حد", "0 = sans limite")}>
              <input type="number" min={0} className={inputCls} value={r.maxPrice} onChange={(e) => set("maxPrice", e.target.value)} />
            </Field>
          </div>

          <StoreDeliveryEditor
            value={r.storeDelivery ?? EMPTY_SD}
            currency={r.currency}
            onChange={(v) => set("storeDelivery", v)}
          />
          <ClientDeliveryEditor
            value={r.clientDelivery ?? EMPTY_CD}
            currency={r.currency}
            onChange={(v) => set("clientDelivery", v)}
          />

          <div className="mt-3 grid sm:grid-cols-2 gap-3">
            <Field
              label={tx("طريقة حساب المسافة", "Calcul de la distance")}
              hint={
                r.distanceMode === "road"
                  ? tx("مسافة الطريق الفعلية (خادم Valhalla الخاص بنا). عند تعذّرها: خط مستقيم × 1.3", "Distance routière réelle (notre serveur Valhalla). À défaut : vol d'oiseau × 1,3")
                  : tx("خط مستقيم — أقل من الطريق الفعلي عادة", "Vol d'oiseau — généralement plus court que la route")
              }
            >
              <select className={inputCls} value={r.distanceMode} onChange={(e) => set("distanceMode", e.target.value as "road" | "straight")}>
                <option value="road">{tx("مسافة الطريق (موصى به)", "Distance routière (recommandé)")}</option>
                <option value="straight">{tx("خط مستقيم", "Vol d'oiseau")}</option>
              </select>
            </Field>
          </div>
          <div className="mt-4 p-3 rounded-2xl bg-amber-50 border border-amber-200">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-800">
              <Calculator size={16} /> {tx("محاكاة السعر", "Simulation")}
              <input
                type="number"
                min={0}
                step={0.5}
                value={simKm}
                onChange={(e) => setSimKm(n(e.target.value))}
                className="w-20 bg-white border border-amber-300 rounded-lg px-2 py-1 text-sm"
              />
              {r.distanceMode === "road" ? tx("كم بالطريق", "km par la route") : tx("كم (خط مستقيم)", "km (à vol d'oiseau)")}
              <span className="text-[11px] font-normal text-amber-700">
                · ~{simMinutes} {tx("د", "min")}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 mt-2 text-sm">
              {(r.options.length ? r.options.filter((o) => o.enabled) : [{ cartype: "moto", extraFee: 0, labels: {} } as unknown as Vehicle]).map((o) => (
                <span key={o.cartype} className="px-3 py-1 rounded-full bg-white border border-amber-200">
                  {o.labels?.[ar ? "ar" : "fr"] || o.cartype}: <b>{base + n(o.extraFee)} {r.currency}</b>
                </span>
              ))}
            </div>
          </div>
        </Section>

        {/* ساعات العمل والقواعد */}
        <Section title={tx("ساعات العمل والقواعد", "Horaires et règles")}>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Toggle
                checked={allDay}
                onChange={(v) => onChange({ ...r, openTime: v ? "" : "08:00", closeTime: v ? "" : "22:00" })}
                label={tx("مفتوح 24/24", "Ouvert 24h/24")}
              />
              {!allDay && (
                <div className="flex items-center gap-2">
                  <input type="time" className={inputCls} value={r.openTime} onChange={(e) => set("openTime", e.target.value)} />
                  <span>→</span>
                  <input type="time" className={inputCls} value={r.closeTime} onChange={(e) => set("closeTime", e.target.value)} />
                </div>
              )}
              <p className="text-[11px] text-gray-400">{tx("مثلاً 18:00 → 02:00 يعمل بعد منتصف الليل", "Ex. 18:00 → 02:00 passe minuit")}</p>
            </div>
            <Field label={tx("المنطقة الزمنية", "Fuseau horaire")} hint={tx("من إعدادات الدولة", "Selon le pays")}>
              <input className={`${inputCls} opacity-70`} dir="ltr" value={country?.timeZone ?? r.timeZone} readOnly />
            </Field>
            <div className="space-y-2">
              <Field label={tx("الإرسال إلى مدينة أخرى", "Envoi vers une autre ville")} hint={tx("يُحسب بأسعار مدينة المُرسِل", "Calculé avec les prix de la ville d'expédition")}>
                <select
                  className={inputCls}
                  value={interMode}
                  onChange={(e) => {
                    const v = e.target.value;
                    setLinkOpen(v === "linked");
                    onChange({
                      ...r,
                      allowInterCity: v === "all",
                      linkedRegionIds: v === "linked" ? r.linkedRegionIds : [],
                    });
                  }}
                >
                  <option value="none">{tx("غير مسموح", "Non autorisé")}</option>
                  <option value="linked">{tx("مدن مرتبطة فقط", "Villes liées uniquement")}</option>
                  <option value="all">{tx("كل المدن المغطاة", "Toutes les villes couvertes")}</option>
                </select>
              </Field>
              {interMode === "linked" && (
                <div className="flex flex-wrap gap-1.5">
                  {others.length === 0 && <span className="text-[11px] text-gray-400">{tx("لا توجد مدن أخرى", "Aucune autre ville")}</span>}
                  {others.map((o) => {
                    const on = r.linkedRegionIds.includes(o._id);
                    return (
                      <button
                        key={o._id}
                        type="button"
                        onClick={() =>
                          set(
                            "linkedRegionIds",
                            on ? r.linkedRegionIds.filter((x) => x !== o._id) : [...r.linkedRegionIds, o._id],
                          )
                        }
                        className={`text-xs px-3 py-1 rounded-full border ${on ? "bg-red-600 border-red-600 text-white" : "bg-white border-gray-300 text-gray-700"}`}
                      >
                        {o.ville}
                      </button>
                    );
                  })}
                  <p className="w-full text-[11px] text-gray-400">{tx("الربط في الاتجاهين", "Liaison dans les deux sens")}</p>
                </div>
              )}
            </div>
            <Field label={tx("أقصى مسافة للطلب (كم)", "Distance maximale (km)")} hint={tx("0 = بلا حد", "0 = sans limite")}>
              <input type="number" min={0} className={inputCls} value={r.maxDistanceKm} onChange={(e) => set("maxDistanceKm", e.target.value)} />
            </Field>
          </div>
        </Section>

        {/* الانتظار */}
        <Section title={tx("وقت الانتظار", "Temps d'attente")}>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field
              label={tx("دقائق مجانية (عند المرسل وعند المستلم)", "Minutes gratuites (expéditeur et destinataire)")}
              hint={tx("يبدأ العدّ عند وصول السائق على بعد 100 م", "Le décompte démarre quand le livreur arrive à 100 m")}
            >
              <input type="number" min={0} max={120} className={inputCls} value={r.freeWaitMinutes} onChange={(e) => set("freeWaitMinutes", e.target.value)} />
            </Field>
            <Field label={tx("سعر كل دقيقة انتظار إضافية", "Prix par minute d'attente")} hint={tx("0 = لا يُحسب", "0 = non facturé")}>
              <input type="number" min={0} className={inputCls} value={r.waitingRate} onChange={(e) => set("waitingRate", e.target.value)} />
            </Field>
          </div>
          <p className="text-[11px] text-gray-500 mt-2">
            {tx(
              "يُقاس الانتظار ويُسجَّل في كل طلبية. لا يُضاف بعد لما يدفعه الزبون: تطبيق السائق لا يعرضه حتى التحديث القادم.",
              "L'attente est mesurée et enregistrée dans chaque commande. Elle n'est pas encore ajoutée au montant payé : l'app livreur ne l'affiche pas avant la prochaine mise à jour.",
            )}
          </p>
        </Section>

        {/* المركبات */}
        <Section title={tx("المركبات المتوفرة", "Véhicules disponibles")}>
          <p className="text-[11px] text-gray-500 mb-3">
            {tx(
              "الأولى المفعّلة هي الافتراضية. الرسوم الإضافية تظهر في إصدار التطبيق الجديد فقط؛ الإصدارات القديمة تدفع السعر الأساسي.",
              "Le premier véhicule actif est celui par défaut. Le supplément n'apparaît que dans la nouvelle version de l'app ; les anciennes paient le prix de base.",
            )}
          </p>
          <div className="space-y-3">
            {r.options.map((o, i) => (
              <div key={o._id ?? `new-${i}`} className={`p-4 rounded-2xl border ${o.enabled ? "border-gray-200 bg-gray-50" : "border-dashed border-gray-300 bg-white"}`}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <Toggle checked={o.enabled} onChange={(v) => setVehicle(i, { enabled: v })} label={o.labels?.[ar ? "ar" : "fr"] || o.cartype || tx("مركبة", "Véhicule")} />
                  <div className="flex gap-1">
                    <button onClick={() => move(i, -1)} className="p-1.5 rounded-lg hover:bg-gray-200" title="↑">
                      <ArrowUp size={14} />
                    </button>
                    <button onClick={() => move(i, 1)} className="p-1.5 rounded-lg hover:bg-gray-200" title="↓">
                      <ArrowDown size={14} />
                    </button>
                    <button
                      onClick={() => onChange({ ...r, options: r.options.filter((_, j) => j !== i) })}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <Field label={tx("الرمز", "Code")} hint="moto, car, van…">
                    <input
                      className={inputCls}
                      dir="ltr"
                      value={o.cartype}
                      disabled={!!o._id}
                      onChange={(e) => setVehicle(i, { cartype: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })}
                    />
                  </Field>
                  <Field label={tx("رسوم إضافية", "Supplément")}>
                    <input type="number" min={0} className={inputCls} value={o.extraFee} onChange={(e) => setVehicle(i, { extraFee: e.target.value })} />
                  </Field>
                  <Field label={tx("رابط الصورة", "Lien image")}>
                    <input className={inputCls} dir="ltr" value={o.image} onChange={(e) => setVehicle(i, { image: e.target.value.trim() })} placeholder="https://…" />
                  </Field>
                  <div className="flex items-end">
                    {o.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={o.image} alt="" className="h-12 w-12 object-contain rounded-lg bg-white border" />
                    ) : (
                      <span className="text-[11px] text-gray-400">{tx("بلا صورة", "Sans image")}</span>
                    )}
                  </div>
                  {(["ar", "fr", "en"] as const).map((l) => (
                    <Field key={`l-${l}`} label={`${tx("الاسم", "Nom")} (${l})`}>
                      <input
                        className={inputCls}
                        dir={l === "ar" ? "rtl" : "ltr"}
                        maxLength={40}
                        value={o.labels?.[l] ?? ""}
                        onChange={(e) => setVehicle(i, { labels: { ...o.labels, [l]: e.target.value } })}
                      />
                    </Field>
                  ))}
                  <div className="hidden sm:block" />
                  {(["ar", "fr", "en"] as const).map((l) => (
                    <Field key={`d-${l}`} label={`${tx("الوصف", "Description")} (${l})`}>
                      <input
                        className={inputCls}
                        dir={l === "ar" ? "rtl" : "ltr"}
                        maxLength={120}
                        value={o.descriptions?.[l] ?? ""}
                        onChange={(e) => setVehicle(i, { descriptions: { ...o.descriptions, [l]: e.target.value } })}
                      />
                    </Field>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {r.options.length < 10 && (
            <button
              onClick={() =>
                onChange({
                  ...r,
                  options: [...r.options, { cartype: "", image: "", message: "", enabled: true, extraFee: 0, labels: {}, descriptions: {} }],
                })
              }
              className="mt-3 flex items-center gap-2 text-sm font-bold text-red-600"
            >
              <Plus size={15} /> {tx("إضافة مركبة", "Ajouter un véhicule")}
            </button>
          )}
        </Section>

        {error && <div className="mb-3 p-3 rounded-xl bg-red-50 text-red-700 text-sm border border-red-200">{error}</div>}

        <div className="flex gap-2 sticky bottom-0 bg-white pt-3">
          <button
            onClick={onSave}
            disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {tx("حفظ", "Enregistrer")}
          </button>
          <button onClick={onClose} className="px-6 py-3 rounded-2xl bg-gray-100 font-bold">
            {tx("إلغاء", "Annuler")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h3 className="text-sm font-black text-gray-800 mb-3 pb-2 border-b border-gray-100">{title}</h3>
      {children}
    </section>
  );
}


/** طلب سائق من المحل: تفعيل، أدنى سعر، عمولة المحل (من البضاعة) وعمولة السائق (من التوصيل) */
function StoreDeliveryEditor({
  value: sd,
  currency,
  onChange,
}: {
  value: StoreDelivery;
  currency: string;
  onChange: (v: StoreDelivery) => void;
}) {
  const set = <K extends keyof StoreDelivery>(k: K, v: StoreDelivery[K]) => onChange({ ...sd, [k]: v });
  const num = (v: unknown) => Math.max(0, Number(v) || 0);
  const calc = (type: string, value: unknown, base: number) =>
    Math.min(base, type === "percent" ? Math.round((base * Math.min(100, num(value))) / 100) : Math.round(num(value)));
  // مثال حي: بضاعة 1000 وتوصيل 300
  const store = calc(sd.storeCommissionType, sd.storeCommissionValue, 1000);
  const driver = calc(sd.driverCommissionType, sd.driverCommissionValue, 300);
  const commission = (k: "store" | "driver", label: string, hint: string) => {
    const typeKey = `${k}CommissionType` as const;
    const valueKey = `${k}CommissionValue` as const;
    return (
      <label className="block">
        <span className="block text-xs font-bold text-gray-600 mb-1">{label}</span>
        <div className="flex gap-2">
          <select
            className={`${inputCls} w-28`}
            value={sd[typeKey]}
            onChange={(e) => set(typeKey, e.target.value === "percent" ? "percent" : "fixed")}
          >
            <option value="fixed">{currency}</option>
            <option value="percent">%</option>
          </select>
          <input
            type="number"
            min={0}
            max={sd[typeKey] === "percent" ? 100 : undefined}
            className={inputCls}
            value={sd[valueKey]}
            onChange={(e) => set(valueKey, e.target.value)}
          />
        </div>
        <span className="block text-[11px] text-gray-400 mt-1">{hint}</span>
      </label>
    );
  };
  return (
    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-4" dir="rtl">
      <label className="flex items-center gap-2 font-bold text-sm text-gray-800">
        <input type="checkbox" checked={sd.enabled} onChange={(e) => set("enabled", e.target.checked)} />
        🏪 طلبات المحلات (المحل يطلب سائقاً لطلبية خارج التطبيق)
      </label>
      {sd.enabled && (
        <>
          <div className="mt-3 grid sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-xs font-bold text-gray-600 mb-1">أدنى سعر توصيل يضعه المحل</span>
              <input type="number" min={0} className={inputCls} value={sd.minPrice} onChange={(e) => set("minPrice", e.target.value)} />
              <span className="block text-[11px] text-gray-400 mt-1">0 = الحد الأدنى للطرود أعلاه</span>
            </label>
            {commission("store", "عمولة المحل (من مبلغ البضاعة)", "تُطرح مما يدفعه السائق للمحل")}
            {commission("driver", "عمولة السائق (من سعر التوصيل)", "تُخصم من رصيد السائق عند التسليم")}
          </div>
          <div className="mt-3 grid sm:grid-cols-5 gap-3">
            {(
              [
                ["waveSize", "سائقون في كل موجة", 5],
                ["offerSeconds", "مدة العرض (ثانية)", 60],
                ["counterMaxPct", "أقصى عرض سائق (% فوق سعر المحل)", 100],
                ["cancelFee", `تعويض إلغاء المحل (${currency})`, 100],
                ["cancelMinMeters", "يُعوَّض إن قطع السائق (متر)", 300],
              ] as const
            ).map(([k, label, def]) => (
              <label key={k} className="block">
                <span className="block text-xs font-bold text-gray-600 mb-1">{label}</span>
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={sd[k] ?? def}
                  onChange={(e) => set(k, e.target.value)}
                />
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs text-gray-600 bg-white rounded-xl px-3 py-2 border border-gray-100">
            مثال: بضاعة 1000 + توصيل 300 → السائق يدفع للمحل <b>{1000 - store}</b>، يحصّل من الزبون <b>1300</b>،
            ويُخصم من رصيده عند التسليم <b>{store + driver}</b> {currency} ({store} عمولة المحل + {driver} عمولة السائق).
          </p>
        </>
      )}
    </div>
  );
}

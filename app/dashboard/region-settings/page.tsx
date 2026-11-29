"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Globe2, Loader2, MapPin, Plus, Save, SlidersHorizontal, Store, Trash2, Truck, Users, X } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/app/context/I18nContext";
import { dashPost, type DashRes } from "@/lib/dashApi";

/*
 * إعدادات المناطق (country_details) — السوبر أدمين فقط (web_backend service/region_settings.ts).
 * قائمة الحقول وحدودها تأتي من الخادم؛ هنا التسميات والشرح فقط.
 * bulek_backend يقرأ هذه القيم بلا كاش: التعديل يسري على الطلبيات الجديدة فوراً.
 */

type FieldType = "int" | "num" | "bool" | "hour";
type Group = "delivery" | "night" | "fees" | "boost" | "courses" | "operations";
interface FieldSpec {
  key: string;
  group: Group;
  type: FieldType;
  min?: number;
  max?: number;
  step?: number;
  fallback?: number | boolean;
  zeroIsFallback?: boolean;
}
type Val = number | boolean | null;
interface Region {
  ville: string;
  lat: number | null;
  lng: number | null;
  values: Record<string, Val>;
  stores: number;
  drivers: number;
  admins: number;
}
interface Country {
  country: string;
  currency: string;
  status: boolean;
  timeZone: string;
  regions: Region[];
}

type L = { ar: string; fr: string; hintAr?: string; hintFr?: string; unit?: "money" | "m" | "%" | "km" | "h" };
const LABELS: Record<string, L> = {
  priceFixed: { ar: "سعر التوصيل الأساسي", fr: "Prix de livraison de base", unit: "money" },
  defaultkm: {
    ar: "المسافة المشمولة بالسعر الأساسي",
    fr: "Distance incluse dans le prix de base",
    unit: "m",
    hintAr: "بعدها يُضاف سعر كل شريحة (~180 م)",
    hintFr: "Au-delà, chaque palier (~180 m) est facturé",
  },
  pricePar300meter: { ar: "سعر الشريحة الإضافية", fr: "Prix par palier supplémentaire", unit: "money" },
  defultmaxmeter: {
    ar: "مسافة بداية الشريحة المرتفعة",
    fr: "Distance du palier élevé",
    unit: "m",
    hintAr: "من هذه المسافة يُستعمل سعر الشريحة المرتفعة. 0 = المرتفعة دائماً، فارغ = لا تُستعمل",
    hintFr: "À partir de cette distance, le palier élevé s'applique. 0 = toujours, vide = jamais",
  },
  maxmeterprice: { ar: "سعر الشريحة المرتفعة", fr: "Prix du palier élevé", unit: "money" },
  basePriceForFirstPart: {
    ar: "سعر خاص للمسافات القصيرة",
    fr: "Prix spécial courte distance",
    unit: "money",
    hintAr: "0 = معطّل. نهاراً فقط وخارج الضواحي",
    hintFr: "0 = désactivé. De jour uniquement, hors périphérie",
  },
  baseLimitForSpecialPrice: { ar: "حد المسافة القصيرة", fr: "Limite courte distance", unit: "m" },
  priceNight: { ar: "بداية الليل", fr: "Début de la nuit", unit: "h" },
  priceNightTo: { ar: "نهاية الليل", fr: "Fin de la nuit", unit: "h" },
  priceFixedNight: {
    ar: "سعر التوصيل الليلي",
    fr: "Prix de livraison de nuit",
    unit: "money",
    hintAr: "يُطبَّق ليلاً إن لم توجد مسافة إضافية. 0 = السعر العادي",
    hintFr: "Appliqué la nuit si aucune distance supplémentaire. 0 = prix normal",
  },
  feepercent: { ar: "نسبة رسوم الخدمة", fr: "Frais de service (%)", unit: "%" },
  feepercentmini: {
    ar: "أدنى مبلغ تُحسب عليه النسبة",
    fr: "Montant minimum pour le calcul",
    unit: "money",
    hintAr: "طلبية أصغر تُحسب رسومها على هذا المبلغ",
    hintFr: "Une commande plus petite est calculée sur ce montant",
  },
  platformFeeStore: {
    ar: "عمولة المطعم الافتراضية",
    fr: "Commission magasin par défaut",
    unit: "%",
    hintAr: "إن لم تكن للمحل عمولة خاصة",
    hintFr: "Si le magasin n'a pas de commission propre",
  },
  costdriver: { ar: "رسوم ثابتة إضافية (السائق)", fr: "Frais fixes livreur", unit: "money" },
  isBoost: {
    ar: "رسوم ثابتة بدل النسبة",
    fr: "Frais fixes au lieu du %",
    hintAr: "+ خصم مبلغ من أجرة السائق",
    hintFr: "+ remise sur la course du livreur",
  },
  limitPriceFees: { ar: "حد مبلغ الطلبية", fr: "Seuil du montant de commande", unit: "money" },
  minPlatformFess: { ar: "الرسوم فوق الحد", fr: "Frais au-dessus du seuil", unit: "money" },
  maxPlatformFess: { ar: "الرسوم تحت الحد", fr: "Frais en dessous du seuil", unit: "money" },
  discountMontent: { ar: "خصم من أجرة السائق", fr: "Remise sur la course", unit: "money" },
  courses: { ar: "زيادة توصيل المحلات", fr: "Supplément livraison magasins", unit: "money" },
  minOrderPrice: { ar: "الحد الأدنى للشراء", fr: "Minimum d'achat", unit: "money" },
  limitPriceFeesCourses: { ar: "حد مبلغ الطلبية", fr: "Seuil du montant de commande", unit: "money" },
  minPlatformFessCourses: { ar: "الرسوم فوق الحد", fr: "Frais au-dessus du seuil", unit: "money" },
  maxPlatformFessCourses: { ar: "الرسوم تحت الحد", fr: "Frais en dessous du seuil", unit: "money" },
  isBoostCourses: { ar: "خصم من أجرة السائق (محلات)", fr: "Remise livreur (magasins)" },
  discountMontentCourses: { ar: "مبلغ الخصم", fr: "Montant de la remise", unit: "money" },
  driverCount: {
    ar: "عدد السائقين في كل موجة",
    fr: "Livreurs par vague",
    hintAr: "يُرسل الطلب لهؤلاء معاً، ثم موجة أخرى إن لم يقبل أحد",
    hintFr: "La commande leur est envoyée ensemble, puis nouvelle vague si personne n'accepte",
  },
  autoAccepted: {
    ar: "بحث تلقائي عن سائق",
    fr: "Recherche de livreur automatique",
    hintAr: "بدون انتظار أدمين",
    hintFr: "Sans attendre un administrateur",
  },
  storeRadiusKm: { ar: "مسافة ظهور المحلات", fr: "Distance d'affichage des magasins", unit: "km" },
};

const GROUPS: { id: Group; ar: string; fr: string }[] = [
  { id: "operations", ar: "التشغيل", fr: "Opérations" },
  { id: "delivery", ar: "سعر التوصيل", fr: "Prix de livraison" },
  { id: "night", ar: "الليل", fr: "Nuit" },
  { id: "fees", ar: "رسوم المنصة", fr: "Frais de la plateforme" },
  { id: "boost", ar: "رسوم ثابتة (المطاعم)", fr: "Frais fixes (restaurants)" },
  { id: "courses", ar: "المحلات (courses)", fr: "Magasins (courses)" },
];

const ERR: Record<string, { ar: string; fr: string }> = {
  FORBIDDEN: { ar: "للمسؤول الأعلى فقط", fr: "Réservé au super administrateur" },
  INVALID_VALUE: { ar: "قيمة غير صالحة", fr: "Valeur invalide" },
  UNKNOWN_FIELD: { ar: "حقل غير معروف", fr: "Champ inconnu" },
  NOTHING_TO_SAVE: { ar: "لا يوجد تغيير", fr: "Aucune modification" },
  REGION_NOT_FOUND: { ar: "المنطقة غير موجودة", fr: "Région introuvable" },
  INVALID_REGION: { ar: "منطقة غير صالحة", fr: "Région invalide" },
  INVALID_VILLE: { ar: "اسم منطقة غير صالح", fr: "Nom de ville invalide" },
  INVALID_COORDS: { ar: "إحداثيات غير صالحة", fr: "Coordonnées invalides" },
  INVALID_COUNTRY: { ar: "دولة غير صالحة", fr: "Pays invalide" },
  DUPLICATE_VILLE: { ar: "المنطقة موجودة مسبقاً", fr: "Cette ville existe déjà" },
  REGION_IN_USE: {
    ar: "لا يمكن الحذف: فيها محلات أو سائقون أو أدمين",
    fr: "Suppression impossible : magasins, livreurs ou admins rattachés",
  },
};

export default function RegionSettingsPage() {
  const { user } = useUser();
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [fields, setFields] = useState<FieldSpec[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState("");
  const [ville, setVille] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const errMsg = useCallback(
    (r: DashRes<unknown> | null) => {
      const e = r?.code ? ERR[r.code] : null;
      const field = (r as { field?: string } | null)?.field;
      const base = e ? (ar ? e.ar : e.fr) : ar ? "فشل الاتصال" : "Erreur de connexion";
      const f = field && LABELS[field] ? ` — ${ar ? LABELS[field].ar : LABELS[field].fr}` : "";
      return base + f;
    },
    [ar],
  );

  const load = useCallback(async () => {
    setLoading(true);
    const r = await dashPost<{ fields: FieldSpec[]; countries: Country[] }>("/dash/regionSettings");
    setLoading(false);
    if (r?.status && r.result) {
      setFields(r.result.fields);
      setCountries(r.result.countries);
      setErr(null);
    } else setErr(errMsg(r));
  }, [errMsg]);
  useEffect(() => {
    load();
  }, [load]);

  const c = countries.find((x) => x.country === country) ?? countries[0];
  const region = c?.regions.find((r) => r.ville === ville) ?? c?.regions[0];

  if (user && user.role !== "super_admin") {
    return <p className="p-6 text-sm text-gray-500">{ar ? "للمسؤول الأعلى فقط." : "Réservé au super administrateur."}</p>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <SlidersHorizontal className="text-[#e91818]" /> {ar ? "إعدادات المناطق" : "Paramètres des régions"}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {ar
              ? "الأسعار والرسوم وعدد السائقين لكل منطقة. التعديل يسري على الطلبيات الجديدة فوراً، ويُسجَّل في سجل النشاط."
              : "Prix, frais et nombre de livreurs par région. Appliqué immédiatement aux nouvelles commandes et enregistré dans le journal."}
          </p>
        </div>
        {c && (
          <select
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold"
            value={c.country}
            onChange={(e) => {
              setCountry(e.target.value);
              setVille("");
            }}
          >
            {countries.map((x) => (
              <option key={x.country} value={x.country}>
                {x.country}
              </option>
            ))}
          </select>
        )}
      </div>

      {err && <p className="text-sm text-red-600">{err}</p>}
      {loading && !countries.length ? (
        <p className="flex items-center gap-2 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> {ar ? "جارٍ التحميل…" : "Chargement…"}
        </p>
      ) : !c ? (
        <p className="text-sm text-gray-400">{ar ? "لا توجد دول." : "Aucun pays."}</p>
      ) : (
        <>
          <CountryCard key={c.country} c={c} ar={ar} errMsg={errMsg} onSaved={load} />
          <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
            <div className="space-y-2">
              {c.regions.map((r) => (
                <button
                  key={r.ville}
                  onClick={() => setVille(r.ville)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-start text-sm ${
                    region?.ville === r.ville
                      ? "border-[#e91818] bg-red-50 font-bold text-[#e91818]"
                      : "border-gray-200 bg-white text-gray-800 hover:bg-gray-50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <MapPin size={14} /> {r.ville}
                  </span>
                  {(Number(r.values.driverCount) || 0) < 1 && (
                    <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-700">!</span>
                  )}
                </button>
              ))}
              <button
                onClick={() => setAdding(true)}
                className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                <Plus size={15} /> {ar ? "منطقة جديدة" : "Nouvelle région"}
              </button>
            </div>
            {region ? (
              <RegionForm
                key={`${c.country}:${region.ville}`}
                country={c}
                region={region}
                fields={fields}
                ar={ar}
                errMsg={errMsg}
                onSaved={load}
                onDeleted={() => {
                  setVille("");
                  load();
                }}
              />
            ) : (
              <p className="text-sm text-gray-400">{ar ? "لا توجد مناطق." : "Aucune région."}</p>
            )}
          </div>
        </>
      )}

      {adding && c && (
        <AddRegionModal
          c={c}
          ar={ar}
          errMsg={errMsg}
          onClose={() => setAdding(false)}
          onSaved={(v) => {
            setAdding(false);
            setVille(v);
            load();
          }}
        />
      )}
    </div>
  );
}

type ErrFn = (r: DashRes<unknown> | null) => string;

function CountryCard({ c, ar, errMsg, onSaved }: { c: Country; ar: boolean; errMsg: ErrFn; onSaved: () => void }) {
  const [status, setStatus] = useState(c.status);
  const [tz, setTz] = useState(c.timeZone);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = status !== c.status || tz !== c.timeZone;

  async function save() {
    if (!status && c.status && !confirm(ar ? "تعطيل الدولة يخفيها من التطبيقات. متأكد؟" : "Désactiver ce pays le masque des applications. Continuer ?"))
      return;
    setBusy(true);
    setMsg(null);
    const r = await dashPost("/dash/saveCountrySettings", { country: c.country, status, timeZone: tz });
    setBusy(false);
    if (r?.status) {
      setMsg({ ok: true, text: ar ? "تم الحفظ ✓" : "Enregistré ✓" });
      onSaved();
    } else setMsg({ ok: false, text: errMsg(r) });
  }

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 text-sm shadow-sm">
      <span className="flex items-center gap-2 font-bold text-gray-900">
        <Globe2 size={16} className="text-[#e91818]" /> {c.country}
      </span>
      <span className="text-gray-500">
        {ar ? "العملة:" : "Devise :"} <b className="uppercase">{c.currency}</b>
      </span>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="accent-[#e91818]" checked={status} onChange={(e) => setStatus(e.target.checked)} />
        {ar ? "مفعّلة" : "Active"}
      </label>
      <label className="flex items-center gap-2">
        {ar ? "المنطقة الزمنية" : "Fuseau horaire"}
        <input className="w-44 rounded-lg border border-gray-200 px-2 py-1" value={tz} onChange={(e) => setTz(e.target.value)} />
      </label>
      <button
        onClick={save}
        disabled={!dirty || busy}
        className="rounded-xl bg-gray-900 px-4 py-1.5 font-bold text-white disabled:opacity-30"
      >
        {ar ? "حفظ" : "Enregistrer"}
      </button>
      {msg && <span className={msg.ok ? "text-green-700" : "text-red-600"}>{msg.text}</span>}
    </div>
  );
}

const unitText = (u: L["unit"], currency: string, ar: boolean) =>
  u === "money" ? currency.toUpperCase() : u === "m" ? (ar ? "م" : "m") : u === "km" ? "km" : u === "%" ? "%" : u === "h" ? (ar ? "سا" : "h") : "";

function RegionForm({
  country,
  region,
  fields,
  ar,
  errMsg,
  onSaved,
  onDeleted,
}: {
  country: Country;
  region: Region;
  fields: FieldSpec[];
  ar: boolean;
  errMsg: ErrFn;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  // مسودة نصية للحقول الرقمية (حتى يمكن مسح الحقل أثناء الكتابة)
  const initial = useMemo(() => {
    const d: Record<string, string | boolean> = {};
    for (const f of fields) {
      const v = region.values[f.key];
      d[f.key] = f.type === "bool" ? v === true : v == null ? "" : String(v);
    }
    return d;
  }, [fields, region]);
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const changed = fields.filter((f) => draft[f.key] !== initial[f.key]);
  const invalid = changed.filter((f) => {
    if (f.type === "bool") return false;
    const s = String(draft[f.key]).trim();
    const n = Number(s);
    if (s === "" || !Number.isFinite(n)) return true;
    if ((f.type === "int" || f.type === "hour") && !Number.isInteger(n)) return true;
    return (f.min != null && n < f.min) || (f.max != null && n > f.max);
  });

  async function save() {
    const patch: Record<string, number | boolean> = {};
    for (const f of changed) patch[f.key] = f.type === "bool" ? draft[f.key] === true : Number(draft[f.key]);
    setBusy(true);
    setMsg(null);
    const r = await dashPost("/dash/saveRegionSettings", { country: country.country, ville: region.ville, patch });
    setBusy(false);
    if (r?.status) {
      setMsg({ ok: true, text: ar ? "تم الحفظ ✓" : "Enregistré ✓" });
      onSaved();
    } else setMsg({ ok: false, text: errMsg(r) });
  }

  async function remove() {
    if (!confirm(ar ? `حذف المنطقة ${region.ville}؟` : `Supprimer la région ${region.ville} ?`)) return;
    setBusy(true);
    const r = await dashPost("/dash/deleteRegion", { country: country.country, ville: region.ville });
    setBusy(false);
    if (r?.status) onDeleted();
    else setMsg({ ok: false, text: errMsg(r) });
  }

  const inUse = region.stores + region.drivers + region.admins > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <MapPin size={18} className="text-[#e91818]" /> {region.ville}
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <Store size={12} /> {region.stores} {ar ? "محل" : "magasin(s)"}
            </span>
            <span className="flex items-center gap-1">
              <Truck size={12} /> {region.drivers} {ar ? "سائق" : "livreur(s)"}
            </span>
            <span className="flex items-center gap-1">
              <Users size={12} /> {region.admins} {ar ? "أدمين" : "admin(s)"}
            </span>
          </div>
        </div>
        <button
          onClick={remove}
          disabled={busy || inUse}
          title={inUse ? (ar ? ERR.REGION_IN_USE.ar : ERR.REGION_IN_USE.fr) : undefined}
          className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-30"
        >
          <Trash2 size={14} /> {ar ? "حذف المنطقة" : "Supprimer"}
        </button>
      </div>

      {GROUPS.map((g) => {
        const list = fields.filter((f) => f.group === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-gray-900">{ar ? g.ar : g.fr}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((f) => {
                const l = LABELS[f.key] ?? { ar: f.key, fr: f.key };
                const hint = ar ? l.hintAr : l.hintFr;
                const isChanged = draft[f.key] !== initial[f.key];
                const bad = invalid.includes(f);
                if (f.type === "bool")
                  return (
                    <label
                      key={f.key}
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${isChanged ? "border-amber-300 bg-amber-50" : "border-gray-100"}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-[#e91818]"
                        checked={draft[f.key] === true}
                        onChange={(e) => setDraft({ ...draft, [f.key]: e.target.checked })}
                      />
                      <span>
                        <span className="font-semibold text-gray-800">{ar ? l.ar : l.fr}</span>
                        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
                      </span>
                    </label>
                  );
                const empty = initial[f.key] === "";
                return (
                  <label key={f.key} className="block text-sm">
                    <span className="font-semibold text-gray-800">{ar ? l.ar : l.fr}</span>
                    <span className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={f.min}
                        max={f.max}
                        step={f.step ?? 1}
                        value={String(draft[f.key])}
                        placeholder={empty && f.fallback != null ? String(f.fallback) : undefined}
                        onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                        className={`w-full rounded-lg border px-2 py-1.5 ${
                          bad ? "border-red-400 bg-red-50" : isChanged ? "border-amber-300 bg-amber-50" : "border-gray-200"
                        }`}
                      />
                      <span className="w-10 shrink-0 text-xs text-gray-500">{unitText(l.unit, country.currency, ar)}</span>
                    </span>
                    {hint && <span className="mt-0.5 block text-xs text-gray-500">{hint}</span>}
                    {bad && (
                      <span className="mt-0.5 block text-xs text-red-600">
                        {f.min ?? 0} – {f.max}
                      </span>
                    )}
                    {empty && !isChanged && (
                      <span className="mt-0.5 block text-xs text-amber-600">
                        {f.fallback == null
                          ? ar
                            ? "فارغ"
                            : "Vide"
                          : ar
                            ? `فارغ — يُستعمل ${f.fallback}`
                            : `Vide — ${f.fallback} utilisé`}
                      </span>
                    )}
                    {f.zeroIsFallback && initial[f.key] === "0" && !isChanged && (
                      <span className="mt-0.5 block text-xs text-amber-600">
                        {ar ? `0 غير مدعوم — يُستعمل ${f.fallback}` : `0 non pris en charge — ${f.fallback} utilisé`}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <button
          onClick={save}
          disabled={busy || !changed.length || invalid.length > 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#e91818] px-5 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {ar ? `حفظ (${changed.length})` : `Enregistrer (${changed.length})`}
        </button>
        {changed.length > 0 && (
          <button onClick={() => setDraft(initial)} className="text-sm text-gray-500 hover:underline">
            {ar ? "تراجع" : "Annuler"}
          </button>
        )}
        {msg && <span className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function AddRegionModal({
  c,
  ar,
  errMsg,
  onClose,
  onSaved,
}: {
  c: Country;
  ar: boolean;
  errMsg: ErrFn;
  onClose: () => void;
  onSaved: (ville: string) => void;
}) {
  const [ville, setVille] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [copyFrom, setCopyFrom] = useState(c.regions[0]?.ville ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm";

  async function save() {
    setBusy(true);
    setErr(null);
    const r = await dashPost("/dash/addRegion", { country: c.country, ville, lat: Number(lat), lng: Number(lng), copyFrom });
    setBusy(false);
    if (r?.status) onSaved(ville.trim().replace(/\s+/g, " "));
    else setErr(errMsg(r));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Plus size={18} className="text-[#e91818]" /> {ar ? "منطقة جديدة في" : "Nouvelle région —"} {c.country}
          </h2>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>
        <label className="block text-sm">
          {ar ? "الاسم (كما في التطبيقات)" : "Nom (comme dans les applications)"}
          <input className={input} value={ville} maxLength={50} onChange={(e) => setVille(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm">
            {ar ? "خط العرض" : "Latitude"}
            <input className={input} inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} />
          </label>
          <label className="block text-sm">
            {ar ? "خط الطول" : "Longitude"}
            <input className={input} inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm">
          {ar ? "نسخ الإعدادات من" : "Copier les paramètres de"}
          <select className={input} value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            <option value="">{ar ? "— القيم الافتراضية —" : "— valeurs par défaut —"}</option>
            {c.regions.map((r) => (
              <option key={r.ville} value={r.ville}>
                {r.ville}
              </option>
            ))}
          </select>
        </label>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button
          onClick={save}
          disabled={busy || !ville.trim() || !lat || !lng}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e91818] py-2.5 text-sm font-bold text-white disabled:opacity-40"
        >
          {busy && <Loader2 size={16} className="animate-spin" />} {ar ? "إضافة" : "Ajouter"}
        </button>
      </div>
    </div>
  );
}

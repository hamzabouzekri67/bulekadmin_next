"use client";

import { useCallback, useEffect, useState } from "react";
import { Bike, Car, Eye, EyeOff, Loader2, Package, Plus, Save, Truck, UtensilsCrossed } from "lucide-react";
import { dashPost } from "@/lib/dashApi";

/*
 * أنواع مركبات السائقين وتوزيع الطلبات عليها (web_backend service/driver_services.ts):
 *  - الخدمات لكل نوع: أكل/محلات و/أو طرود
 *  - الطرود: أي أنواع مركبات الطرود يحملها (شاحنة تحمل الكل، دراجة الصغيرة فقط…)
 *  - إضافة نوع جديد (يظهر للسائقين عند التسجيل في كل المدن) أو إخفاؤه
 */

type Service = "food" | "colis";
interface Vehicle {
  name: string;
  icon: string;
  isActive: boolean;
  drivers: number;
  cities: number;
  services: Service[];
  parcels: string[];
}
interface Data {
  parcelTypes: string[];
  vehicles: Vehicle[];
}

const iconFor = (name: string) =>
  /truck|camion|van|شاحن/i.test(name) ? <Truck size={18} /> : /moto|scoot|bike|velo|cycle|دراج/i.test(name) ? <Bike size={18} /> : <Car size={18} />;

export default function VehicleServices({ tx }: { tx: (a: string, f: string) => string }) {
  const [data, setData] = useState<Data | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const r = await dashPost<Data>("/dash/vehicleServiceRules");
    if (r?.status && r.result) setData(r.result);
    else setMsg({ ok: false, text: tx("تعذّر التحميل", "Chargement impossible") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patch = (name: string, f: (v: Vehicle) => Vehicle) => {
    setData((d) => (d ? { ...d, vehicles: d.vehicles.map((v) => (v.name === name ? f(v) : v)) } : d));
    setDirty(true);
    setMsg(null);
  };

  const toggleService = (v: Vehicle, s: Service) =>
    patch(v.name, (x) => {
      const next = x.services.includes(s) ? x.services.filter((y) => y !== s) : [...x.services, s];
      return next.length ? { ...x, services: next } : x; // خدمة واحدة على الأقل
    });

  const toggleParcel = (v: Vehicle, p: string) =>
    patch(v.name, (x) => {
      const next = x.parcels.includes(p) ? x.parcels.filter((y) => y !== p) : [...x.parcels, p];
      return next.length ? { ...x, parcels: next } : x;
    });

  const save = async () => {
    if (!data) return;
    setSaving(true);
    const r = await dashPost("/dash/saveVehicleServiceRules", {
      rules: Object.fromEntries(data.vehicles.map((v) => [v.name, v.services])),
      parcels: Object.fromEntries(data.vehicles.map((v) => [v.name, v.parcels])),
    });
    setSaving(false);
    if (r?.status) {
      setDirty(false);
      setMsg({ ok: true, text: tx("تم الحفظ — يسري على الطلبات الجديدة خلال 30 ثانية", "Enregistré — appliqué sous 30 s") });
    } else setMsg({ ok: false, text: tx("فشل الحفظ", "Échec de l'enregistrement") + (r?.code ? ` (${r.code})` : "") });
  };

  const saveType = async (name: string, icon: string, isActive: boolean) => {
    setAdding(true);
    const r = await dashPost("/dash/saveVehicleType", { name, icon, isActive });
    setAdding(false);
    if (r?.status) {
      setNewName("");
      setNewIcon("");
      await load();
    } else
      setMsg({
        ok: false,
        text:
          r?.code === "INVALID_CARTYPE"
            ? tx("الرمز: أحرف لاتينية صغيرة وأرقام و _ (2–30)", "Code : a-z, 0-9 et _ (2–30)")
            : r?.code === "INVALID_IMAGE"
              ? tx("رابط الأيقونة يجب أن يبدأ بـ https://", "L'icône doit commencer par https://")
              : tx("فشل الحفظ", "Échec de l'enregistrement"),
      });
  };

  return (
    <section className="bg-white rounded-3xl border border-gray-200 p-5 mb-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-black">{tx("أنواع المركبات: من يستقبل أي طلبات؟", "Types de véhicules : qui reçoit quoi ?")}</h2>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {tx(
              "يطبَّق على كل السائقين بهذا النوع. مثال: شاحنة تحمل كل الطرود، دراجة الطرود الصغيرة فقط ولا تستقبل الأكل.",
              "S'applique à tous les livreurs de ce type. Ex. : un camion prend tous les colis, une moto seulement les petits et pas les repas.",
            )}
          </p>
        </div>
        <button
          onClick={save}
          disabled={!dirty || saving}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-40"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {tx("حفظ", "Enregistrer")}
        </button>
      </div>

      {!data ? (
        <Loader2 className="animate-spin text-gray-400" size={20} />
      ) : (
        <div className="divide-y divide-gray-100">
          {data.vehicles.length === 0 && <p className="text-sm text-gray-400 py-3">{tx("لا توجد أنواع مركبات بعد", "Aucun type de véhicule")}</p>}
          {data.vehicles.map((v) => {
            const colis = v.services.includes("colis");
            return (
              <div key={v.name} className={`py-4 ${v.isActive ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-700 overflow-hidden">
                    {v.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={v.icon} alt="" className="w-8 h-8 object-contain" />
                    ) : (
                      iconFor(v.name)
                    )}
                  </span>
                  <span className="grow min-w-[140px]">
                    <span className="block text-sm font-black uppercase">{v.name}</span>
                    <span className="block text-[11px] text-gray-400">
                      {v.drivers} {tx("سائق", "livreur(s)")} · {v.cities} {tx("مدينة", "ville(s)")}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={adding}
                    onClick={() => saveType(v.name, v.icon, !v.isActive)}
                    title={tx("الظهور للسائقين عند التسجيل", "Visible à l'inscription des livreurs")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      v.isActive ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"
                    }`}
                  >
                    {v.isActive ? <Eye size={12} /> : <EyeOff size={12} />}
                    {v.isActive ? tx("ظاهر في التسجيل", "Visible à l'inscription") : tx("مخفي", "Masqué")}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 mt-3 ps-[52px]">
                  {(
                    [
                      ["food", <UtensilsCrossed key="f" size={14} />, tx("أكل ومحلات", "Repas & magasins")],
                      ["colis", <Package key="c" size={14} />, tx("طرود", "Colis")],
                    ] as [Service, React.ReactNode, string][]
                  ).map(([s, ic, label]) => {
                    const on = v.services.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleService(v, s)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition ${
                          on ? "bg-red-600 border-red-600 text-white" : "bg-white border-gray-300 text-gray-400 line-through"
                        }`}
                      >
                        {ic} {label}
                      </button>
                    );
                  })}
                </div>

                {colis && data.parcelTypes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 ps-[52px]">
                    <span className="text-[11px] text-gray-500 me-1">{tx("يحمل طرود:", "Colis acceptés :")}</span>
                    {data.parcelTypes.map((p) => {
                      const on = v.parcels.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => toggleParcel(v, p)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-bold uppercase ${
                            on ? "bg-gray-900 border-gray-900 text-white" : "bg-white border-gray-300 text-gray-400"
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* إضافة نوع */}
      <div className="mt-4 pt-4 border-t border-gray-100">
        <p className="text-xs font-bold text-gray-700 mb-2">{tx("إضافة نوع مركبة", "Ajouter un type de véhicule")}</p>
        <div className="flex flex-wrap gap-2">
          <input
            dir="ltr"
            value={newName}
            onChange={(e) => setNewName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
            placeholder="truck, bicycle, van…"
            className="flex-1 min-w-[140px] bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
          />
          <input
            dir="ltr"
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value.trim())}
            placeholder={tx("رابط الأيقونة https://… (اختياري)", "Lien icône https://… (optionnel)")}
            className="flex-[2] min-w-[200px] bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={!newName || adding}
            onClick={() => saveType(newName, newIcon, true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-sm font-bold disabled:opacity-40"
          >
            {adding ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {tx("إضافة", "Ajouter")}
          </button>
        </div>
        <p className="text-[11px] text-gray-400 mt-1">
          {tx(
            "يُضاف لكل المدن ويظهر للسائقين الجدد عند التسجيل. ليقبل الزبون طرد «شاحنة» أضف نفس الرمز كمركبة في إعدادات المدينة بالأسفل.",
            "Ajouté à toutes les villes et proposé à l'inscription. Pour qu'un client commande un colis « camion », ajoutez le même code comme véhicule dans la ville ci-dessous.",
          )}
        </p>
      </div>

      {msg && <p className={`mt-3 text-xs font-bold ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );
}

"use client";
import { MapPin } from "lucide-react";
import { ALL_REGIONS, useRegion } from "../../context/UserContext";
import { useI18n } from "../../context/I18nContext";

/**
 * محوّل المنطقة: يظهر فقط لمن له أكثر من منطقة (إضافية / مؤقتة / كل المناطق).
 * كل صفحات الطلبيات والسائقين والمتاجر تعمل على المنطقة المختارة، والخادم يتحقق منها.
 * إشعارات الطلبيات الجديدة تصل من كل المناطق مهما كان الاختيار.
 */
export default function RegionSwitcher() {
  const { currentVille, setCurrentVille, villes, regions, allRegions } = useRegion();
  const { lang } = useI18n();
  if (!allRegions && villes.length < 2) return null;

  const until = (ville: string) => {
    const r = regions.find((x) => x.ville.toLowerCase() === ville.toLowerCase());
    if (!r?.expiresAt) return "";
    const d = new Date(r.expiresAt);
    const txt = d.toLocaleDateString(lang === "ar" ? "ar-DZ" : "fr-FR", { day: "2-digit", month: "2-digit" });
    return lang === "ar" ? ` (مؤقتة حتى ${txt})` : ` (jusqu'au ${txt})`;
  };

  return (
    <label className="mt-3 block">
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-red-100 mb-1">
        <MapPin size={13} />
        {lang === "ar" ? "المنطقة" : "Région"}
      </span>
      <select
        value={currentVille}
        onChange={(e) => setCurrentVille(e.target.value)}
        className="w-full rounded-lg bg-black/20 border border-white/10 px-2 py-1.5 text-sm font-bold text-white outline-none focus:border-white/40 [&>option]:text-black"
      >
        {allRegions && <option value={ALL_REGIONS}>{lang === "ar" ? "كل المناطق" : "Toutes les régions"}</option>}
        {villes.map((v) => (
          <option key={v} value={v}>
            {v}
            {until(v)}
          </option>
        ))}
      </select>
    </label>
  );
}

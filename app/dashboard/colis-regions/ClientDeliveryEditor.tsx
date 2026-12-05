"use client";

/**
 * «اطلب سائق» للزبون (Bulek Eats: اشتري لي / أرسل شيئاً) — إعدادات المدينة
 * (bulek_backend service/client_delivery.ts · web_backend cleanClientDelivery)
 */
export interface ClientDelivery {
  enabled: boolean;
  minPrice: number | string;
  driverCommissionType: "percent" | "fixed";
  driverCommissionValue: number | string;
  maxBudget: number | string;
  /** اشتري لي: هامش % فوق ميزانية الزبون يقبله السائق دون الرجوع إليه (0..50) */
  budgetMarginPct?: number | string;
  /** رسوم خدمة على الزبون: ثابت أو % من التوصيل — 0 = بلا رسوم */
  serviceFeeType?: "percent" | "fixed";
  serviceFeeValue?: number | string;
  /** سعر الابتداء حسب المسافة: startPrice يشمل includedKm ثم perKm لكل كم؛ minPct = أدنى سعر % منه (0 = تسعير الطرود) */
  startPrice?: number | string;
  includedKm?: number | string;
  perKm?: number | string;
  minPct?: number | string;
  /** العروض (المنصة تتحمل التخفيض): أول طلب + حملة بتاريخ */
  promo?: { firstOrder?: PromoRule; campaign?: PromoRule };
  waveSize?: number | string;
  offerSeconds?: number | string;
  counterMaxPct?: number | string;
  cancelFee?: number | string;
  cancelMinMeters?: number | string;
}

export interface PromoRule {
  enabled?: boolean;
  type?: "percent" | "fixed";
  value?: number | string;
  maxDiscount?: number | string;
  label?: string;
  from?: string | null;
  to?: string | null;
  /** لون البطاقة في التطبيق — نفس المفاتيح في bulek_eats drPromoTheme */
  theme?: PromoTheme;
}

export type PromoTheme = "green" | "red" | "gold" | "purple" | "ramadan";

/** نفس تدرّجات التطبيق (bulek_eats lib/driver_request/dr_ui.dart drPromoTheme) */
export const PROMO_THEMES: { key: PromoTheme; name: string; colors: [string, string, string]; tag: string }[] = [
  { key: "green", name: "أخضر", colors: ["#0F5132", "#1B8A5A", "#2BB673"], tag: "#FFD54F" },
  { key: "red", name: "أحمر Bulek", colors: ["#111111", "#8B0000", "#E53935"], tag: "#FFD54F" },
  { key: "gold", name: "ذهبي", colors: ["#4E342E", "#A1661C", "#E0A526"], tag: "#FFF3C4" },
  { key: "purple", name: "بنفسجي", colors: ["#2A0A4A", "#6A1B9A", "#D81B60"], tag: "#FFD54F" },
  { key: "ramadan", name: "رمضان", colors: ["#0B1A3A", "#1A3A6B", "#C9A227"], tag: "#F5D76E" },
];
const themeOf = (k?: string) => PROMO_THEMES.find((t) => t.key === k) ?? PROMO_THEMES[0];

export const EMPTY_CD: ClientDelivery = {
  enabled: false,
  minPrice: 0,
  driverCommissionType: "fixed",
  driverCommissionValue: 0,
  maxBudget: 20000,
  budgetMarginPct: 0,
  serviceFeeType: "fixed",
  serviceFeeValue: 0,
  startPrice: 0,
  includedKm: 0,
  perKm: 0,
  minPct: 0,
  waveSize: 5,
  offerSeconds: 60,
  counterMaxPct: 100,
  cancelFee: 100,
  cancelMinMeters: 300,
};

/** تاريخ الحملة (ISO من الخادم أو محلي) → YYYY-MM-DD بتوقيت المتصفح */
const dayOf = (v?: string | null) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const inputCls = "w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500";

export default function ClientDeliveryEditor({
  value: cd,
  currency,
  onChange,
}: {
  value: ClientDelivery;
  currency: string;
  onChange: (v: ClientDelivery) => void;
}) {
  const set = <K extends keyof ClientDelivery>(k: K, v: ClientDelivery[K]) => onChange({ ...cd, [k]: v });
  const num = (v: unknown) => Math.max(0, Number(v) || 0);
  // مثال حي: مشتريات 1200 + توصيل 300
  const price = 300;
  const goods = 1200;
  const commission = Math.min(
    price,
    cd.driverCommissionType === "percent" ? Math.round((price * Math.min(100, num(cd.driverCommissionValue))) / 100) : Math.round(num(cd.driverCommissionValue)),
  );
  const fee = Math.round(
    cd.serviceFeeType === "percent" ? (price * Math.min(100, num(cd.serviceFeeValue))) / 100 : num(cd.serviceFeeValue),
  );
  // معاينة سعر المسافة (نفس bulek_backend distanceStart / minPriceFor)
  const distOn = num(cd.startPrice) > 0 || num(cd.perKm) > 0;
  const startAt = (km: number) => Math.ceil((num(cd.startPrice) + Math.max(0, km - num(cd.includedKm)) * num(cd.perKm)) / 10) * 10;
  const minAt = (km: number) =>
    Math.max(num(cd.minPrice), num(cd.minPct) > 0 ? Math.round((startAt(km) * Math.min(100, num(cd.minPct))) / 100 / 10) * 10 : 0);
  // العروض
  const promo = cd.promo ?? {};
  const setRule = (k: "firstOrder" | "campaign", patch: Partial<PromoRule>) =>
    onChange({ ...cd, promo: { ...promo, [k]: { ...(promo[k] ?? {}), ...patch } } });
  const discountOf = (r: PromoRule | undefined, p: number) => {
    if (!r?.enabled) return 0;
    let d = r.type === "fixed" ? Math.round(num(r.value)) : Math.round((p * Math.min(100, num(r.value))) / 100);
    if (num(r.maxDiscount) > 0) d = Math.min(d, num(r.maxDiscount));
    return Math.min(d, p);
  };
  const ruleBox = (k: "firstOrder" | "campaign", title: string, dated: boolean) => {
    const r = promo[k] ?? {};
    const d = discountOf(r, price);
    return (
      <div className="rounded-xl border border-green-200 bg-green-50/50 p-3">
        <label className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <input type="checkbox" checked={r.enabled === true} onChange={(e) => setRule(k, { enabled: e.target.checked })} />
          {title}
        </label>
        {r.enabled && (
          <>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="block">
                <span className="block text-xs font-bold text-gray-600 mb-1">التخفيض</span>
                <div className="flex gap-1">
                  <select className={`${inputCls} w-20`} value={r.type ?? "percent"} onChange={(e) => setRule(k, { type: e.target.value === "fixed" ? "fixed" : "percent" })}>
                    <option value="percent">%</option>
                    <option value="fixed">{currency}</option>
                  </select>
                  <input type="number" min={0} className={inputCls} value={r.value ?? 0} onChange={(e) => setRule(k, { value: e.target.value })} />
                </div>
              </label>
              <label className="block">
                <span className="block text-xs font-bold text-gray-600 mb-1">سقف التخفيض ({currency})</span>
                <input type="number" min={0} className={inputCls} value={r.maxDiscount ?? 0} onChange={(e) => setRule(k, { maxDiscount: e.target.value })} />
                <span className="block text-[11px] text-gray-400 mt-1">0 = بلا سقف</span>
              </label>
              <label className="block">
                <span className="block text-xs font-bold text-gray-600 mb-1">نص الشارة (اختياري)</span>
                <input maxLength={40} className={inputCls} value={r.label ?? ""} placeholder={k === "firstOrder" ? "أول طلب -50%" : "-30% رمضان"} onChange={(e) => setRule(k, { label: e.target.value })} />
              </label>
              {dated && (
                <div className="grid grid-cols-2 gap-1">
                  <label className="block">
                    <span className="block text-xs font-bold text-gray-600 mb-1">من</span>
                    <input type="date" className={inputCls} value={dayOf(r.from)} onChange={(e) => setRule(k, { from: e.target.value ? new Date(`${e.target.value}T00:00:00`).toISOString() : null })} />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-bold text-gray-600 mb-1">إلى</span>
                    <input type="date" className={inputCls} value={dayOf(r.to)} onChange={(e) => setRule(k, { to: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : null })} />
                  </label>
                </div>
              )}
            </div>
            <div className="mt-3 grid sm:grid-cols-2 gap-3 items-center">
              <div>
                <span className="block text-xs font-bold text-gray-600 mb-1">لون البطاقة في التطبيق</span>
                <div className="flex flex-wrap gap-2">
                  {PROMO_THEMES.map((t) => {
                    const on = (r.theme ?? "green") === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        title={t.name}
                        onClick={() => setRule(k, { theme: t.key })}
                        className={`flex items-center gap-1.5 rounded-full ps-1 pe-3 py-1 text-xs font-bold border ${on ? "border-black ring-2 ring-black/20" : "border-gray-200"} bg-white`}
                      >
                        <span className="w-6 h-6 rounded-full" style={{ background: `linear-gradient(135deg, ${t.colors.join(", ")})` }} />
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* معاينة البطاقة كما تظهر للزبون */}
              {(() => {
                const t = themeOf(r.theme);
                const v = num(r.value);
                const amount = r.type === "fixed" ? `${Math.round(v)} ${currency}` : `${v}%`;
                return (
                  <div
                    className="relative overflow-hidden rounded-2xl p-3 text-white shadow-md flex items-center gap-3"
                    style={{ background: `linear-gradient(135deg, ${t.colors.join(", ")})` }}
                  >
                    <span className="absolute -top-8 -end-8 w-24 h-24 rounded-full bg-white/10" />
                    <span className="w-11 h-11 shrink-0 rounded-full bg-white/20 border border-white/40 flex items-center justify-center text-xl">
                      {k === "firstOrder" ? "🎁" : "🔥"}
                    </span>
                    <div className="flex-1 min-w-0">
                      <span className="inline-block rounded-full px-2 text-[10px] font-black text-[#3E2723]" style={{ background: t.tag }}>
                        {k === "firstOrder" ? "هدية الترحيب" : "عرض محدود"}
                      </span>
                      <p className="font-black text-sm truncate">{r.label?.trim() || `تخفيض ${amount} على التوصيل`}</p>
                      <p className="text-[10px] opacity-80">يُطبَّق تلقائياً{num(r.maxDiscount) > 0 ? ` · حتى ${num(r.maxDiscount)} ${currency}` : ""}</p>
                    </div>
                    <div className="text-center">
                      <p className="font-black text-lg leading-none">−{d}</p>
                      <p className="text-[10px] opacity-80">{currency}</p>
                    </div>
                  </div>
                );
              })()}
            </div>
            <p className="mt-2 text-xs text-gray-600">
              مثال: توصيل {price} → الزبون يدفع <b>{price - d}</b>، والمنصة تعوّض السائق <b>{d}</b> {currency} في رصيده عند التسليم.
            </p>
          </>
        )}
      </div>
    );
  };
  const field = (k: keyof ClientDelivery, label: string, def: number, hint?: string) => (
    <label className="block">
      <span className="block text-xs font-bold text-gray-600 mb-1">{label}</span>
      <input type="number" min={0} className={inputCls} value={(cd[k] as number | string | undefined) ?? def} onChange={(e) => set(k, e.target.value as never)} />
      {hint && <span className="block text-[11px] text-gray-400 mt-1">{hint}</span>}
    </label>
  );

  return (
    <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-4" dir="rtl">
      <label className="flex items-center gap-2 font-bold text-sm text-gray-800">
        <input type="checkbox" checked={cd.enabled} onChange={(e) => set("enabled", e.target.checked)} />
        🛍️ طلبات الزبائن — «اطلب سائق» (اشتري لي / أرسل شيئاً) في تطبيق Bulek Eats
      </label>
      {cd.enabled && (
        <>
          <div className="mt-3 grid sm:grid-cols-3 gap-3">
            {field("minPrice", "أدنى سعر توصيل يقترحه الزبون", 0, "0 = الحد الأدنى للطرود أعلاه")}
            <label className="block">
              <span className="block text-xs font-bold text-gray-600 mb-1">عمولة السائق (من سعر التوصيل)</span>
              <div className="flex gap-2">
                <select
                  className={`${inputCls} w-28`}
                  value={cd.driverCommissionType}
                  onChange={(e) => set("driverCommissionType", e.target.value === "percent" ? "percent" : "fixed")}
                >
                  <option value="fixed">{currency}</option>
                  <option value="percent">%</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={cd.driverCommissionType === "percent" ? 100 : undefined}
                  className={inputCls}
                  value={cd.driverCommissionValue}
                  onChange={(e) => set("driverCommissionValue", e.target.value)}
                />
              </div>
              <span className="block text-[11px] text-gray-400 mt-1">تُخصم من رصيد السائق عند التسليم</span>
            </label>
            {field("maxBudget", `أقصى ميزانية مشتريات (${currency})`, 20000, "«اشتري لي»: لا يمكن رفع الميزانية فوقها")}
            {field("budgetMarginPct", "هامش تجاوز الميزانية (%)", 0, "يقبله السائق دون الرجوع للزبون — مثال 15: ميزانية 1000 → حتى 1150 (أقصى 50)")}
          </div>
          <div className="mt-3 grid sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-xs font-bold text-gray-600 mb-1">رسوم الخدمة على الزبون (اختياري)</span>
              <div className="flex gap-2">
                <select
                  className={`${inputCls} w-28`}
                  value={cd.serviceFeeType ?? "fixed"}
                  onChange={(e) => set("serviceFeeType", e.target.value === "percent" ? "percent" : "fixed")}
                >
                  <option value="fixed">{currency}</option>
                  <option value="percent">% من التوصيل</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={cd.serviceFeeType === "percent" ? 100 : undefined}
                  className={inputCls}
                  value={cd.serviceFeeValue ?? 0}
                  onChange={(e) => set("serviceFeeValue", e.target.value)}
                />
              </div>
              <span className="block text-[11px] text-gray-400 mt-1">0 = بلا رسوم. تظهر للزبون، يحصّلها السائق وتُخصم من رصيده مع العمولة</span>
            </label>
          </div>
          <div className="mt-3 rounded-xl border border-gray-200 bg-white p-3">
            <p className="text-sm font-extrabold text-gray-800 mb-2">📏 سعر الابتداء حسب المسافة (اختياري)</p>
            <div className="grid sm:grid-cols-4 gap-3">
              {field("startPrice", `سعر الابتداء (${currency})`, 0, "0 مع 0 للكم = تسعير الطرود")}
              {field("includedKm", "كم مشمولة في الابتداء", 0)}
              {field("perKm", `لكل كم إضافي (${currency})`, 0)}
              {field("minPct", "أدنى سعر للزبون (% من سعر المسافة)", 0, "0 = الحد الأدنى الثابت فقط")}
            </div>
            {distOn && (
              <div className="mt-3 grid grid-cols-5 gap-2 text-center text-xs">
                {[1, 3, 5, 10, 20].map((km) => (
                  <div key={km} className="bg-gray-50 rounded-lg p-2">
                    <p className="text-gray-500">{km} كم</p>
                    <p className="font-black text-gray-900">
                      {startAt(km)} {currency}
                    </p>
                    <p className="text-[10px] text-gray-400">أدنى {minAt(km)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="mt-3 space-y-2">
            <p className="text-sm font-extrabold text-gray-800">🎁 العروض (المنصة تتحمل التخفيض — لا جمع، يُطبَّق الأكبر)</p>
            {ruleBox("firstOrder", "أول طلب للزبون", false)}
            {ruleBox("campaign", "حملة بتاريخ (هذه المدينة)", true)}
          </div>
          <div className="mt-3 grid sm:grid-cols-5 gap-3">
            {field("waveSize", "سائقون في كل موجة", 5)}
            {field("offerSeconds", "مدة العرض (ثانية)", 60)}
            {field("counterMaxPct", "أقصى عرض سائق (% فوق سعر الزبون)", 100)}
            {field("cancelFee", `تعويض إلغاء الزبون (${currency})`, 100)}
            {field("cancelMinMeters", "يُعوَّض إن قطع السائق (متر)", 300)}
          </div>
          <p className="mt-3 text-xs text-gray-600 bg-white rounded-xl px-3 py-2 border border-gray-100">
            مثال «اشتري لي»: مشتريات {goods} + توصيل {price}
            {fee > 0 ? ` + رسوم خدمة ${fee}` : ""} → السائق يدفع للمحل {goods} ويحصّل من الزبون <b>{goods + price + fee}</b>، ويُخصم من رصيده{" "}
            <b>{commission + fee}</b> {currency} ({commission} عمولة{fee > 0 ? ` + ${fee} رسوم خدمة` : ""}) — صافي ربحه <b>{price - commission}</b>.
          </p>
        </>
      )}
    </div>
  );
}

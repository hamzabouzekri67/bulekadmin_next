"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  MapPin,
  Pencil,
  Power,
  Trash2,
  X,
  Search,
  TicketPercent,
} from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { StoreData } from "@/app/types/store";
import type { DeliveryBearer, PromoCodeItem } from "@/app/types/promo";
import { searchandFindStore } from "../featured/api/api_featured";
import {
  addPromoCode,
  deletePromoCode,
  listPromoCodes,
  listRegionCities,
  setPromoStatus,
  updatePromoCode,
} from "./api/promo";

const WEEK_DAYS = [
  { value: 0, label: "أحد" },
  { value: 1, label: "إثن" },
  { value: 2, label: "ثلا" },
  { value: 3, label: "أرب" },
  { value: 4, label: "خمي" },
  { value: 5, label: "جمع" },
  { value: 6, label: "سبت" },
];

const inputClass =
  "w-full p-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[#e91818] bg-white";

function minutesOf(value: string): number {
  if (!value) return 0;
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return Math.min(1440, Math.max(0, hours * 60 + minutes));
}

function timeOf(minutes?: number): string {
  if (!minutes || !Number.isFinite(minutes)) return "";
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function dateInputOf(ms: number): string {
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function promoKey(item: PromoCodeItem): string {
  return item.id || item._id || item.promoCode;
}

function formatDate(value: number | string): string {
  if (typeof value === "string" && value) return value;
  if (!value) return "—";
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("ar-DZ");
}

export default function PromoPage() {
  const { user, loading: authLoading } = useUser();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeOk, setNoticeOk] = useState(true);

  const [promoCode, setPromoCode] = useState("");
  const [content, setContent] = useState("");
  const [expiringDate, setExpiringDate] = useState("");
  const [storePercent, setStorePercent] = useState("0");
  const [defaultPercent, setDefaultPercent] = useState("0");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("0");
  const [deliveryDiscount, setDeliveryDiscount] = useState("0");
  const [isFirstOrderOnly, setIsFirstOrderOnly] = useState(false);
  const [autoApply, setAutoApply] = useState(false);
  // كود راهو يتعدّل (null = إضافة كود جديد)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deliveryBearer, setDeliveryBearer] = useState<DeliveryBearer>("app");
  const [storeShare, setStoreShare] = useState("0");
  const [appShare, setAppShare] = useState("100");
  const [lng, setLng] = useState("");
  const [lat, setLat] = useState("");
  // المدن: قائمة من المناطق المعرّفة (نفس كتابة ville في المطاعم) — فارغة = كل المدن
  const [cities, setCities] = useState<string[]>([]);
  const [regionCities, setRegionCities] = useState<{ ville: string; stores: number }[]>([]);
  const [usageLimitPerUser, setUsageLimitPerUser] = useState("1");
  // نوع المحلات: الكل / المطاعم برك / السوبرماركت برك
  const [storeScope, setStoreScope] = useState<"all" | "food" | "grocery">("all");
  const [fromTime, setFromTime] = useState("");
  const [toTime, setToTime] = useState("");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([]);
  const [restaurantId, setRestaurantId] = useState("");
  const [image, setImage] = useState<File | null>(null);

  const [storeQuery, setStoreQuery] = useState("");
  const [stores, setStores] = useState<StoreData[]>([]);
  const [loadingStores, setLoadingStores] = useState(false);

  const showNotice = (ok: boolean, text: string) => {
    setNoticeOk(ok);
    setNotice(text);
  };

  const loadPromos = async () => {
    setLoadingList(true);
    try {
      const data = await listPromoCodes();
      if (data.status && Array.isArray(data.result)) {
        setPromos(data.result);
      } else {
        showNotice(false, data.message || "تعذر جلب الأكواد");
      }
    } catch {
      showNotice(false, "تعذر الاتصال بالخادم");
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== "super_admin") {
      router.replace("/dashboard");
      return;
    }
    setReady(true);
    void loadPromos();
    void listRegionCities().then(setRegionCities);
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(async () => {
      setLoadingStores(true);
      try {
        const data = await searchandFindStore(storeQuery, router);
        setStores(Array.isArray(data) ? data : []);
      } finally {
        setLoadingStores(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [storeQuery, ready, router]);

  const chooseStore = (store: StoreData) => {
    setRestaurantId(store._id);
    const point = store.location ?? store.postionsEtabliss;
    if (point?.coordinates && point.coordinates.length >= 2) {
      setLng(String(point.coordinates[0]));
      setLat(String(point.coordinates[1]));
    }
    if (store.ville) setCities([store.ville]);
  };

  const toggleDay = (day: number) => {
    setDaysOfWeek((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  };

  const onBearerChange = (value: DeliveryBearer) => {
    setDeliveryBearer(value);
    if (value === "app") {
      setStoreShare("0");
      setAppShare("100");
    } else if (value === "store") {
      setStoreShare("100");
      setAppShare("0");
    } else {
      setStoreShare("50");
      setAppShare("50");
    }
  };

  const submitPromo = async (event: FormEvent) => {
    event.preventDefault();
    const code = promoCode.trim();
    // المركز ما يتستعملش في الحساب (النطاق = مسافة الزبون↔المطعم) → اختياري، افتراضي قسنطينة
    const lngNum = lng.trim() === "" ? NaN : Number(lng);
    const latNum = lat.trim() === "" ? NaN : Number(lat);
    const longitude = Number.isFinite(lngNum) ? lngNum : 6.6147;
    const latitude = Number.isFinite(latNum) ? latNum : 36.365;
    const storePart = Number(storePercent);
    const appPart = Number(defaultPercent);
    const restaurantPart = Number(storeShare);
    const platformPart = Number(appShare);

    if (!code) {
      showNotice(false, "كود البرومو مطلوب");
      return;
    }
    if (!expiringDate) {
      showNotice(false, "تاريخ الانتهاء مطلوب");
      return;
    }
    if (
      storePart < 0 ||
      storePart > 100 ||
      appPart < 0 ||
      appPart > 100 ||
      storePart + appPart > 100
    ) {
      showNotice(false, "نسب الخصم يجب أن تكون بين 0 و 100");
      return;
    }
    if (restaurantPart + platformPart !== 100) {
      showNotice(false, "مجموع تحمل التوصيل يجب أن يساوي 100");
      return;
    }

    const expiring = new Date(`${expiringDate}T23:59:59`).getTime();
    const fields: Record<string, string> = {
      promoCode: code,
      content,
      expiringDate: String(expiring),
      dateFinish: expiringDate,
      storePercent: String(storePart),
      defaultPercent: String(appPart),
      totalPercent: String(storePart + appPart),
      minOrderAmount,
      maxDiscountAmount,
      deliveryDiscount,
      isFirstOrderOnly: String(isFirstOrderOnly),
      autoApply: String(isFirstOrderOnly && autoApply),
      deliveryBearer,
      radius: "0", // 0 = يتبع «مسافة ظهور المحلات» تاع مدينة المطعم
      isActive: "true",
      usageLimitPerUser: usageLimitPerUser || "1",
      cities: JSON.stringify(cities),
      storeScope,
      lng: String(longitude),
      lat: String(latitude),
      center: JSON.stringify({
        type: "Point",
        coordinates: [longitude, latitude],
      }),
      timeSlot: JSON.stringify({
        from: minutesOf(fromTime),
        to: minutesOf(toTime),
        timezone: "Africa/Algiers",
        daysOfWeek,
      }),
      deliveryBearerRatio: JSON.stringify({
        storeShare: restaurantPart,
        appShare: platformPart,
        total: 100,
      }),
    };
    if (restaurantId) fields.restaurantId = restaurantId;

    setSaving(true);
    try {
      const data = editingId
        ? await updatePromoCode(editingId, fields, image)
        : await addPromoCode(fields, image);
      showNotice(Boolean(data.status), data.message || "تعذر حفظ الكود");
      if (data.status) {
        resetForm();
        await loadPromos();
      }
    } catch {
      showNotice(false, "تعذر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setPromoCode("");
    setContent("");
    setImage(null);
  };

  // يعمّر الفورم بمعلومات الكود باش تعدّلو
  const startEdit = (item: PromoCodeItem) => {
    const id = item.id || item._id;
    if (!id) return;
    setEditingId(id);
    setPromoCode(item.promoCode || "");
    setContent(item.content || "");
    setExpiringDate(dateInputOf(item.expiringDate));
    setStorePercent(String(item.storePercent ?? 0));
    setDefaultPercent(String(item.defaultPercent ?? 0));
    setMinOrderAmount(String(item.minOrderAmount ?? 0));
    setMaxDiscountAmount(String(item.maxDiscountAmount ?? 0));
    setDeliveryDiscount(String(item.deliveryDiscount ?? 0));
    setIsFirstOrderOnly(Boolean(item.isFirstOrderOnly));
    setAutoApply(Boolean(item.autoApply));
    setDeliveryBearer(item.deliveryBearer || "app");
    setStoreShare(String(item.deliveryBearerRatio?.storeShare ?? (item.deliveryBearer === "store" ? 100 : item.deliveryBearer === "both" ? 50 : 0)));
    setAppShare(String(item.deliveryBearerRatio?.appShare ?? (item.deliveryBearer === "store" ? 0 : item.deliveryBearer === "both" ? 50 : 100)));
    setUsageLimitPerUser(String(item.usageLimitPerUser ?? 1));
    setCities(Array.isArray(item.cities) ? item.cities : []);
    setStoreScope(item.storeScope === "food" || item.storeScope === "grocery" ? item.storeScope : "all");
    setFromTime(timeOf(item.timeSlot?.from));
    setToTime(timeOf(item.timeSlot?.to));
    setDaysOfWeek(item.timeSlot?.daysOfWeek ?? []);
    setRestaurantId(item.restaurantId ? String(item.restaurantId) : "");
    const c = item.center?.coordinates;
    setLng(c ? String(c[0]) : "");
    setLat(c ? String(c[1]) : "");
    setImage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const removePromo = async (item: PromoCodeItem) => {
    const id = item.id || item._id;
    if (!id) return;
    if (!window.confirm(`حذف الكود ${item.promoCode}؟ إذا تستعمل في طلبيات يتعطّل برك.`)) return;
    setBusyId(id);
    try {
      const data = await deletePromoCode(id);
      showNotice(Boolean(data.status), data.message || "تعذر حذف الكود");
      if (data.status) {
        if (editingId === id) resetForm();
        await loadPromos();
      }
    } catch {
      showNotice(false, "تعذر الاتصال بالخادم");
    } finally {
      setBusyId("");
    }
  };

  const togglePromo = async (item: PromoCodeItem) => {
    const id = item.id || item._id;
    if (!id) return;
    setBusyId(id);
    try {
      const data = await setPromoStatus(id, !item.isActive);
      showNotice(Boolean(data.status), data.message || "تعذر تحديث الكود");
      if (data.status) await loadPromos();
    } catch {
      showNotice(false, "تعذر الاتصال بالخادم");
    } finally {
      setBusyId("");
    }
  };

  if (authLoading || !ready) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-white">
        <div className="w-8 h-8 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto text-right" dir="rtl">
      <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
        <div className="bg-[#e91818]/10 p-2.5 rounded-xl text-[#e91818]">
          <TicketPercent size={28} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-950">Codes promo</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            إضافة أكواد الخصم وتعطيلها. الصفحة متاحة لـ super admin فقط.
          </p>
        </div>
      </div>

      {notice && (
        <p
          className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${
            noticeOk ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
          }`}
        >
          {notice}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form
          onSubmit={submitPromo}
          className="lg:col-span-3 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-gray-800">
              {editingId ? `تعديل الكود ${promoCode}` : "كود جديد"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="flex items-center gap-1 text-xs font-bold text-gray-500 hover:text-[#e91818]"
              >
                <X size={14} />
                إلغاء التعديل
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                الكود
              </span>
              <input
                className={inputClass}
                value={promoCode}
                onChange={(event) => setPromoCode(event.target.value)}
                placeholder="BULEK10"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                تاريخ الانتهاء
              </span>
              <input
                type="date"
                className={inputClass}
                value={expiringDate}
                onChange={(event) => setExpiringDate(event.target.value)}
              />
            </label>
            <label className="block md:col-span-2">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                الوصف
              </span>
              <input
                className={inputClass}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="خصم على الطلب"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                نسبة المتجر %
              </span>
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={storePercent}
                onChange={(event) => setStorePercent(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                نسبة التطبيق %
              </span>
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={defaultPercent}
                onChange={(event) => setDefaultPercent(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                الحد الأدنى للطلب
              </span>
              <input
                type="number"
                min={0}
                className={inputClass}
                value={minOrderAmount}
                onChange={(event) => setMinOrderAmount(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                أقصى خصم
              </span>
              <input
                type="number"
                min={0}
                className={inputClass}
                value={maxDiscountAmount}
                onChange={(event) => setMaxDiscountAmount(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                خصم التوصيل
              </span>
              <input
                type="number"
                min={0}
                className={inputClass}
                value={deliveryDiscount}
                onChange={(event) => setDeliveryDiscount(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                من يتحمل التوصيل
              </span>
              <select
                className={inputClass}
                value={deliveryBearer}
                onChange={(event) =>
                  onBearerChange(event.target.value as DeliveryBearer)
                }
              >
                <option value="app">التطبيق</option>
                <option value="store">المتجر</option>
                <option value="both">الاثنان</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                حصة المتجر من التوصيل %
              </span>
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={storeShare}
                onChange={(event) => setStoreShare(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                حصة التطبيق من التوصيل %
              </span>
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={appShare}
                onChange={(event) => setAppShare(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                الحد لكل مستخدم
              </span>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={usageLimitPerUser}
                onChange={(event) => setUsageLimitPerUser(event.target.value)}
              />
            </label>
            <div className="block md:col-span-2">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                يشمل · S&apos;applique à
              </span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["all", "الكل · Tout"],
                    ["food", "المطاعم فقط · Restaurants"],
                    ["grocery", "السوبرماركت فقط · Supermarchés"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStoreScope(value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                      storeScope === value
                        ? "bg-[#e91818] text-white border-[#e91818]"
                        : "bg-gray-50 text-gray-600 border-gray-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {/* نصف القطر: تنحّى — الكود يبان حسب «مسافة ظهور المحلات» تاع كل مدينة */}
            {/* خط الطول/العرض: تنحّاو (ما يأثّروش على الحساب) — يتعمّرو وحدهم من «ربط بمتجر» ولا افتراضي قسنطينة */}
            <div className="block md:col-span-2">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                المدن {cities.length === 0 ? "(كل المدن)" : `(${cities.length})`}
              </span>
              <div className="flex flex-wrap gap-2">
                {regionCities.length === 0 && (
                  <span className="text-xs text-gray-400">جارٍ تحميل المدن...</span>
                )}
                {regionCities.map((r) => {
                  const selected = cities.includes(r.ville);
                  return (
                    <button
                      key={r.ville}
                      type="button"
                      onClick={() =>
                        setCities((prev) =>
                          prev.includes(r.ville) ? prev.filter((c) => c !== r.ville) : [...prev, r.ville],
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        selected
                          ? "bg-[#e91818] text-white border-[#e91818]"
                          : "bg-gray-50 text-gray-600 border-gray-200"
                      }`}
                    >
                      {r.ville} <span className="opacity-70">· {r.stores}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                من الساعة
              </span>
              <input
                type="time"
                className={inputClass}
                value={fromTime}
                onChange={(event) => setFromTime(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-500 mb-2">
                إلى الساعة
              </span>
              <input
                type="time"
                className={inputClass}
                value={toTime}
                onChange={(event) => setToTime(event.target.value)}
              />
            </label>
          </div>

          <div>
            <p className="text-xs font-semibold text-gray-500 mb-2">أيام الأسبوع</p>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS.map((day) => {
                const selected = daysOfWeek.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold ${
                      selected
                        ? "bg-[#e91818] text-white"
                        : "bg-gray-50 text-gray-600"
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 bg-gray-50 rounded-xl px-4 py-3">
            <span className="text-sm font-medium text-gray-700">
              للطلب الأول فقط
            </span>
            <input
              type="checkbox"
              checked={isFirstOrderOnly}
              onChange={(event) => setIsFirstOrderOnly(event.target.checked)}
            />
          </label>

          {isFirstOrderOnly && (
            <label className="flex items-center justify-between gap-3 bg-gray-50 rounded-xl px-4 py-3">
              <span className="text-sm font-medium text-gray-700">
                يتطبّق تلقائياً للزبون الجديد (بلا ما يكتب الكود)
              </span>
              <input
                type="checkbox"
                checked={autoApply}
                onChange={(event) => setAutoApply(event.target.checked)}
              />
            </label>
          )}

          <label className="block">
            <span className="block text-xs font-semibold text-gray-500 mb-2">
              صورة الكود
            </span>
            <input
              type="file"
              accept="image/*"
              className={inputClass}
              onChange={(event) => setImage(event.target.files?.[0] ?? null)}
            />
          </label>

          <div className="border border-gray-100 rounded-xl p-3">
            <div className="relative mb-3">
              <Search className="absolute right-3 top-2.5 text-gray-400" size={18} />
              <input
                className={`${inputClass} pr-10`}
                value={storeQuery}
                onChange={(event) => setStoreQuery(event.target.value)}
                placeholder="ابحث عن متجر لربط الكود وملء الإحداثيات"
              />
            </div>
            {loadingStores ? (
              <Loader2 className="animate-spin text-gray-400 mx-auto" size={18} />
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1">
                {stores.slice(0, 6).map((store) => (
                  <button
                    key={store._id}
                    type="button"
                    onClick={() => chooseStore(store)}
                    className={`w-full text-right px-3 py-2 rounded-lg text-sm ${
                      restaurantId === store._id
                        ? "bg-[#e91818] text-white"
                        : "bg-gray-50 text-gray-700"
                    }`}
                  >
                    {store.nameEtabliss}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-xl bg-[#e91818] text-white font-bold text-sm disabled:bg-gray-300"
          >
            {saving ? "جارٍ الحفظ..." : editingId ? "حفظ التعديلات" : "إضافة الكود"}
          </button>
        </form>

        <section className="lg:col-span-2 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <h2 className="font-bold text-gray-800 mb-4">الأكواد الحالية</h2>
          {loadingList ? (
            <div className="flex justify-center py-8">
              <Loader2 className="animate-spin text-gray-400" />
            </div>
          ) : promos.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">
              لا توجد أكواد بعد
            </p>
          ) : (
            <div className="space-y-3 max-h-[760px] overflow-y-auto">
              {promos.map((item) => {
                const id = promoKey(item);
                return (
                  <article
                    key={id}
                    className="border border-gray-100 rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-black text-gray-900">{item.promoCode}</p>
                        <p className="text-xs text-gray-500">{item.content || "—"}</p>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2 py-1 rounded-md ${
                          item.isActive
                            ? "bg-green-50 text-green-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {item.isActive ? "مفعّل" : "معطّل"}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <MapPin size={12} />
                      {(item.cities || []).join("، ") || "كل المدن"}
                      {item.storeScope === "food" ? " · المطاعم فقط" : item.storeScope === "grocery" ? " · السوبرماركت فقط" : ""} · ينتهي{" "}
                      {formatDate(item.dateFinish || item.expiringDate)}
                    </p>
                    <p className="text-xs text-gray-500">
                      خصم {item.totalPercent || 0}% · توصيل {item.deliveryBearer}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === (item.id || item._id)}
                        onClick={() => togglePromo(item)}
                        className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold border border-gray-200 hover:border-[#e91818] hover:text-[#e91818] disabled:opacity-50"
                      >
                        <Power size={14} />
                        {item.isActive ? "تعطيل" : "تفعيل"}
                      </button>
                      {!item.isAffiliate && (
                        <button
                          type="button"
                          disabled={busyId === (item.id || item._id)}
                          onClick={() => startEdit(item)}
                          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold border border-gray-200 hover:border-[#e91818] hover:text-[#e91818] disabled:opacity-50"
                        >
                          <Pencil size={14} />
                          تعديل
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === (item.id || item._id)}
                        onClick={() => removePromo(item)}
                        className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold border border-red-100 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                        حذف
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

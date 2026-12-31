"use client";
import StoreStampCard from "./StoreStampCard";
import {
  Filter,
  Search,
  Store,
  MapPin,
  Phone,
  Eye,
  Edit,
  Clock,
  X,
  Plus,
  Trash2,
} from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  acceptedStoreSent,
  GetStoreList,
  handleOnlineStatus,
  type CloseUntil,
  linkStoreCategories,
  updateStoreDetails,
} from "./api/storeHandel";
import { useUser } from "@/app/context/UserContext";
import { dashPost } from "@/lib/dashApi";
import StoreLocationPicker from "./StoreLocationPicker";
import StoreImagePicker from "./StoreImagePicker";
import { StoreData, Workday } from "@/app/types/store";
import { listTagCatalog, type StoreTag, type TagCategory } from "../tags/api/tags";
import { useRouter } from "next/navigation";

type ChosenTag = { id: string; name: string; label: string };

function chosenTags(store: StoreData, catalog: StoreTag[]): ChosenTag[] {
  return (store.tag || []).flatMap((item) => {
    if (typeof item === "string") {
      const found = catalog.find((tag) => tag.name === item);
      return [{ id: found?.id || "", name: item, label: found?.name_ar || item }];
    }
    const found = catalog.find((tag) => tag.id === item.id || tag.name === item.name);
    const id = item.id || found?.id || "";
    const name = item.name || found?.name || "";
    if (!id && !name) return [];
    return [{ id, name, label: found?.name_ar || name }];
  });
}

const tabs = [
  { id: "online", label: "En ligne" },
  { id: "offline", label: "Hors ligne" },
  { id: "sent", label: "En attente" },
  { id: "accepted", label: "Accepté" },
  { id: "disabled", label: "Désactivé" },
];

const daysMapping = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
];

export default function ListStore() {
  const { user } = useUser();
  const [activeTab, setActiveTab] = useState("online");
  const [categoryTab, setCategoryTab] = useState("");
  const [storeData, setStoreData] = useState<StoreData[]>([]);
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  // متاجر بلا موقع / خارج مدينتها (web_backend service/store_location_issues.ts)
  const [locIssues, setLocIssues] = useState<Record<string, { issue: "no_location" | "outside_city"; distanceKm?: number }>>({});
  const [onlyLocIssues, setOnlyLocIssues] = useState(false);
  const [catalog, setCatalog] = useState<TagCategory[]>([]);
  const [tagCatalog, setTagCatalog] = useState<StoreTag[]>([]);
  const [editTags, setEditTags] = useState<ChosenTag[]>([]);
  const [tagsDirty, setTagsDirty] = useState(false);
  const [pickerStore, setPickerStore] = useState<StoreData | null>(null);
  // الغلق: «حتى وقتاش؟» (يتحل وحدو — bulek_backend service/store_reopen.ts)
  const [closeStore, setCloseStore] = useState<StoreData | null>(null);
  const setOpenState = async (v: StoreData, status: boolean, until: CloseUntil = "manual") => {
    const data = await handleOnlineStatus(v, status, until);
    if (data) {
      setStoreData((prev) =>
        prev.map((d) => (d._id === v._id ? { ...d, isOpen: data.isOpen, closedUntil: data.closedUntil } : d)),
      );
    }
    return data;
  };
  const untilLabel = (iso?: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const today = new Date();
    const tomorrow = new Date();
    tomorrow.setDate(today.getDate() + 1);
    const hm = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === today.toDateString()) return `اليوم ${hm}`;
    if (d.toDateString() === tomorrow.toDateString()) return `غدا ${hm}`;
    return `${d.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit" })} ${hm}`;
  };
  const [pickedCatg, setPickedCatg] = useState("");
  const [linking, setLinking] = useState(false);

  // حالات الـ Dialog والتعديل
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedStore, setSelectedStore] = useState<StoreData | null>(null);
  const [editPhone, setEditPhone] = useState("");
  // موقع المحل (postionsEtabliss) — null = لا موقع / لم يُغيَّر
  const [editLoc, setEditLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locDirty, setLocDirty] = useState(false);
  const [editTimeP, setEditTimeP] = useState("");
  const [editOrderMode, setEditOrderMode] = useState<"instant" | "scheduled" | "both">("both");
  const [editWorkdays, setEditWorkdays] = useState<Workday[]>([]);

  // حالة الأرقام الاحتياطية (secondaryPhones)
  const [editSecondaryPhones, setEditSecondaryPhones] = useState<string[]>([]);
  const [newPhoneInput, setNewPhoneInput] = useState("");
  const [editTax, setEditTax] = useState("");
  const [editAds, setEditAds] = useState({ active: false, rank: "0", startAt: "", endAt: "" });
  const [adsOnly, setAdsOnly] = useState(false);

  useEffect(() => {
    if (!user) return;
    GetStoreList(user, activeTab, setStoreData, router);
    dashPost<{ storeId: string; issue: "no_location" | "outside_city"; distanceKm?: number }[]>("/dash/storeLocationIssues").then((r) => {
      if (r?.status && Array.isArray(r.result)) setLocIssues(Object.fromEntries(r.result.map((x) => [x.storeId, x])));
    });
  }, [user, activeTab]);

  const filteredStores = useMemo(() => {
    return storeData.filter((store) => {
      const name = store.nameEtabliss?.toLowerCase() || "";
      const phone = store.phoneNumber?.toString() || "";
      const query = searchQuery.toLowerCase();
      if (onlyLocIssues && !locIssues[store._id]) return false;
      if (adsOnly && !store.sponsored?.active) return false;
      return name.includes(query) || phone.includes(query);
    });
  }, [storeData, searchQuery, onlyLocIssues, locIssues, adsOnly]);
  const locIssueCount = useMemo(() => storeData.filter((s) => locIssues[s._id]).length, [storeData, locIssues]);

  const storeGroups = useMemo(() => {
    const groups = new Map<
      string,
      { id: string; label: string; color: string; stores: StoreData[] }
    >();
    filteredStores.forEach((store) => {
      const id = store.category?.id || store.catgId || "none";
      const fromCatalog = catalog.find((item) => item.id === id);
      const label =
        store.category?.name_ar ||
        store.category?.name ||
        fromCatalog?.name_ar ||
        fromCatalog?.name ||
        "غير مربوط";
      const color = store.category?.color || fromCatalog?.color || "#94a3b8";
      const group = groups.get(id) || { id, label, color, stores: [] };
      group.stores.push(store);
      groups.set(id, group);
    });
    const ordered = catalog
      .map((item) => groups.get(item.id))
      .filter((group): group is NonNullable<typeof group> => Boolean(group));
    const rest = [...groups.values()].filter(
      (group) => !catalog.some((item) => item.id === group.id),
    );
    return [...ordered, ...rest];
  }, [filteredStores, catalog]);

  useEffect(() => {
    if (storeGroups.length === 0) return;
    if (!storeGroups.some((group) => group.id === categoryTab)) {
      setCategoryTab(storeGroups[0].id);
    }
  }, [storeGroups, categoryTab]);

  const visibleStores = useMemo(() => {
    return storeGroups.find((group) => group.id === categoryTab)?.stores || [];
  }, [storeGroups, categoryTab]);

  useEffect(() => {
    if (!user || (user.role !== "admin" && user.role !== "super_admin")) return;
    void listTagCatalog().then((data) => {
      if (data.status && data.result) {
        if (Array.isArray(data.result.categories)) setCatalog(data.result.categories);
        if (Array.isArray(data.result.tags)) setTagCatalog(data.result.tags);
      }
    });
  }, [user]);

  const PROFILE_REQUIRED_MESSAGE =
    "يجب على الشريك إكمال الـ profile أولاً قبل التمكّن من التصنيف";

  // الشريك (مطعم أو course) بحالة accepted لم يُكمل الـ profile بعد
  const isProfileIncomplete = (store: StoreData) =>
    store.status === "accepted";

  const openCategoryPicker = (store: StoreData) => {
    if (isProfileIncomplete(store)) {
      alert(PROFILE_REQUIRED_MESSAGE);
      return;
    }
    setPickerStore(store);
    setPickedCatg(store.category?.id || store.catgId || "");
  };

  const saveStoreCategory = async () => {
    if (!pickerStore || !pickedCatg) return;
    if (isProfileIncomplete(pickerStore)) {
      alert(PROFILE_REQUIRED_MESSAGE);
      return;
    }
    setLinking(true);
    try {
      const data = await linkStoreCategories(pickerStore._id, pickedCatg);
      const category = data.result?.category;
      if (data.status && category) {
        setStoreData((prev) =>
          prev.map((store) =>
            store._id === pickerStore._id
              ? { ...store, catgId: category.id, category }
              : store,
          ),
        );
        setPickerStore(null);
      } else {
        alert(data.message || "تعذر ربط التصنيف");
      }
    } catch {
      alert("تعذر الاتصال بالخادم");
    } finally {
      setLinking(false);
    }
  };

  const handleOpenEditDialog = (store: StoreData) => {
    // التحقق من الصلاحية قبل فتح الـ Dialog
    if (user?.role !== "admin" && user?.role !== "super_admin") {
      alert("Accès refusé. Seuls les administrateurs peuvent modifier les magasins.");
      return;
    }

    setSelectedStore(store);
    setEditPhone(store.phoneNumber || "");
    {
      const c = store.postionsEtabliss?.coordinates;
      const ok = Array.isArray(c) && c.length >= 2 && !(Number(c[0]) === 0 && Number(c[1]) === 0);
      setEditLoc(ok ? { lat: Number(c![1]), lng: Number(c![0]) } : null);
      setLocDirty(false);
    }
    setEditTimeP(store.timeP || "");
    setEditOrderMode(store.orderMode ?? "both");

    // أوقات العمل
    const initialWorkdays =
      store.workdays && store.workdays.length > 0
        ? JSON.parse(JSON.stringify(store.workdays))
        : Array.from({ length: 7 }, (_, index) => ({
            day: index,
            time: "11:00",
            totime: "23:00",
          }));
    setEditWorkdays(initialWorkdays);

    setEditTags(chosenTags(store, tagCatalog));
    setTagsDirty(false);
    const secPhones = store.secondaryPhones;
    setEditSecondaryPhones(secPhones && Array.isArray(secPhones) ? [...secPhones] : []);
    setEditTax(store.taxPercent == null ? "" : String(store.taxPercent));
    setEditAds({
      active: store.sponsored?.active === true,
      rank: String(store.sponsored?.rank ?? 0),
      startAt: store.sponsored?.startAt ? String(store.sponsored.startAt).slice(0, 10) : "",
      endAt: store.sponsored?.endAt ? String(store.sponsored.endAt).slice(0, 10) : "",
    });
    setNewPhoneInput("");

    setIsDialogOpen(true);
  };

  const handleAddSecondaryPhone = () => {
    const trimmedInput = newPhoneInput.trim();
    if (!trimmedInput) return;

    const phoneRegex = /^[0-9]{8,15}$/;
    if (!phoneRegex.test(trimmedInput)) {
      alert("Ce numéro secondaire est invalide. Il doit contenir uniquement des chiffres (8 à 15 chiffres).");
      return;
    }

    setEditSecondaryPhones([...editSecondaryPhones, trimmedInput]);
    setNewPhoneInput("");
  };

  const handleRemoveSecondaryPhone = (indexToRemove: number) => {
    setEditSecondaryPhones(
      editSecondaryPhones.filter((_, index) => index !== indexToRemove),
    );
  };

  const handleSaveStoreUpdates = async () => {
    // فحص أمني إضافي أثناء الحفظ
    if (user?.role !== "admin" && user?.role !== "super_admin") {
      alert("Action non autorisée.");
      return;
    }

    if (!selectedStore) return;

    // 1. التحقق من صحة رقم الهاتف الأساسي
    const trimmedPhone = editPhone.trim();
    if (!trimmedPhone) {
      alert("Le numéro de téléphone principal ne peut pas être vide !");
      return;
    }

    const phoneRegex = /^[0-9]{8,15}$/;
    if (!phoneRegex.test(trimmedPhone)) {
      alert("Format de numéro de téléphone principal invalide. Veuillez entrer uniquement des chiffres.");
      return;
    }

    // 2. التحقق من صحة الأرقام الفرعية
    for (let i = 0; i < editSecondaryPhones.length; i++) {
      const secPhone = editSecondaryPhones[i].trim();
      if (!phoneRegex.test(secPhone)) {
        alert(`Le numéro secondaire #${i + 1} ("${secPhone}") est invalide.`);
        return;
      }
    }

    if (tagsDirty && editTags.some((item) => !item.id)) {
      alert("أحد الوسوم غير مربوط. أزله ثم اختره من جديد، أو أزل كل الوسوم.");
      return;
    }

    const isSuperAdmin = user?.role === "super_admin";
    let taxPercent: number | null | undefined;
    if (isSuperAdmin) {
      const rawTax = editTax.trim();
      if (rawTax === "") {
        taxPercent = null;
      } else {
        const value = Number(rawTax);
        if (!Number.isFinite(value) || value < 0 || value > 100) {
          alert("نسبة الضريبة يجب أن تكون بين 0 و 100");
          return;
        }
        taxPercent = value;
      }
    }

    const sponsored = isSuperAdmin
      ? {
          active: editAds.active,
          rank: Math.max(0, Math.round(Number(editAds.rank) || 0)),
          startAt: editAds.startAt || null,
          endAt: editAds.endAt ? `${editAds.endAt}T23:59:59` : null,
        }
      : undefined;

    const result = await updateStoreDetails(selectedStore._id, {
      phoneNumber: trimmedPhone,
      timeP: editTimeP,
      orderMode: editOrderMode,
      workdays: editWorkdays,
      secondaryPhones: editSecondaryPhones,
      ...(tagsDirty ? { tag: editTags.map((item) => item.id) } : {}),
      ...(isSuperAdmin ? { taxPercent, sponsored } : {}),
      ...(locDirty && editLoc ? { lat: editLoc.lat, lng: editLoc.lng } : {}),
    });

    if (!result || result.status === false) {
      if (result?.message) alert(result.message);
      return;
    }

    setStoreData((prev) =>
      prev.map((s) =>
        s._id === selectedStore._id
          ? ({
              ...s,
              phoneNumber: trimmedPhone,
              timeP: editTimeP,
              orderMode: editOrderMode,
              workdays: editWorkdays,
              secondaryPhones: editSecondaryPhones,
              ...(isSuperAdmin ? { taxPercent: taxPercent ?? null, sponsored } : {}),
              ...(locDirty && editLoc
                ? { postionsEtabliss: { ...(s.postionsEtabliss ?? {}), type: "Point", coordinates: [editLoc.lng, editLoc.lat] } }
                : {}),
              ...(tagsDirty
                ? {
                    tag: editTags
                      .filter((item) => item.id && item.name)
                      .map((item) => ({ id: item.id, name: item.name })),
                  }
                : {}),
            } as StoreData)
          : s,
      ),
    );

    setIsDialogOpen(false);
    alert("Modifications enregistrées avec succès !");
  };

  return (
    <div
      className="p-4 md:p-10 bg-[#F6F6F6] min-h-screen font-sans text-black"
      dir="ltr"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4 border-b border-gray-200 pb-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-black uppercase">
            Magasin
          </h1>
          <p className="text-gray-500 text-sm mt-1 font-medium">
            Gestion de la plateforme logistique
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-8 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setSearchQuery("");
            }}
            className={`px-8 py-4 whitespace-nowrap text-xs font-bold uppercase tracking-widest transition-all duration-200 ${
              activeTab === tab.id
                ? "border-b-4 border-red-600 text-black"
                : "text-gray-400 hover:text-black"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="bg-white p-2 rounded-none shadow-sm mb-6 border border-gray-100">
        <div className="flex flex-col lg:flex-row gap-0 items-center justify-between">
          <div className="relative w-full lg:max-w-xl">
            <Search
              className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
              size={20}
            />
            <input
              type="text"
              placeholder="Rechercher par nom ou numéro..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-transparent outline-none text-sm font-medium"
            />
          </div>
          <div className="flex w-full lg:w-auto border-t lg:border-t-0 lg:border-l border-gray-100">
            <button
              onClick={() => setAdsOnly(!adsOnly)}
              className={`flex items-center gap-2 px-5 py-4 text-sm font-bold transition-colors ${
                adsOnly ? "bg-amber-500 text-white" : "text-amber-700 hover:bg-amber-50"
              }`}
            >
              ⭐ ADS ({storeData.filter((x) => x.sponsored?.active).length})
            </button>
            {locIssueCount > 0 && (
              <button
                onClick={() => setOnlyLocIssues(!onlyLocIssues)}
                className={`flex items-center gap-2 px-5 py-4 text-sm font-bold transition-colors ${
                  onlyLocIssues ? "bg-red-600 text-white" : "text-red-600 hover:bg-red-50"
                }`}
              >
                📍 مواقع خاطئة ({locIssueCount})
              </button>
            )}
            <button className="flex items-center gap-3 px-8 py-4 text-sm font-bold hover:bg-gray-50 transition-colors text-black">
              <Filter size={18} className="text-red-600" />
              <span className="uppercase tracking-widest">Filtres</span>
            </button>
          </div>
        </div>
      </div>

      {storeGroups.length > 0 && (
        <div className="flex border-b border-gray-200 mb-6 overflow-x-auto no-scrollbar">
          {storeGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setCategoryTab(group.id)}
              className={`px-6 py-3 whitespace-nowrap text-xs font-bold uppercase tracking-widest transition-all duration-200 flex items-center gap-2 text-red-600 ${
                categoryTab === group.id ? "border-b-4 border-red-600" : "hover:bg-red-50"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-red-600" />
              {group.label}
              <span className="text-[10px] font-black opacity-70">{group.stores.length}</span>
            </button>
          ))}
        </div>
      )}

      {/* Table Container */}
      <div className="bg-white rounded-none shadow-xl border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white text-black text-[13px] uppercase tracking-[0.2em] font-bold">
                <th className="px-6 py-5">Établissement</th>
                <th className="px-6 py-5 text-center">Disponibilité</th>
                <th className="px-6 py-5">Contact</th>
                <th className="px-6 py-5">Catégorie</th>
                <th className="px-6 py-5">Statut</th>
                <th className="px-6 py-5 text-right">Localisation</th>
                <th className="px-6 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleStores.length > 0 ? (
                visibleStores.map((v, i) => (
                  <tr
                    key={v._id || i}
                    className="hover:bg-gray-50 transition-colors group"
                  >
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-4">
                        <div className="bg-gray-100 p-3 rounded-none group-hover:bg-red-50 transition-colors">
                          <Store
                            size={20}
                            className="text-black group-hover:text-red-600"
                          />
                        </div>
                        <div>
                          <div className="font-bold text-base text-black">
                            {v.nameEtabliss}
                          </div>
                          {locIssues[v._id] && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditDialog(v)}
                              title="عدّل الموقع من نافذة التعديل"
                              className={`mt-1 text-[11px] font-black px-2 py-0.5 ${
                                locIssues[v._id].issue === "no_location" ? "bg-red-600 text-white" : "bg-orange-500 text-white"
                              }`}
                            >
                              {locIssues[v._id].issue === "no_location"
                                ? "🔴 بلا موقع — حدّده"
                                : `🟠 خارج مدينته (${locIssues[v._id].distanceKm} كم) — صحّحه`}
                            </button>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {user?.role === "admin" || user?.role === "super_admin" ? (
                              <button
                                type="button"
                                onClick={() => openCategoryPicker(v)}
                                title={
                                  isProfileIncomplete(v)
                                    ? PROFILE_REQUIRED_MESSAGE
                                    : undefined
                                }
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-600 ${
                                  isProfileIncomplete(v)
                                    ? "opacity-40 cursor-not-allowed"
                                    : ""
                                }`}
                              >
                                {v.category?.name_ar || v.category?.name || "ربط التصنيف"}
                              </button>
                            ) : (
                              <span className="text-[10px] font-bold text-red-600">
                                {v.category?.name_ar || v.category?.name || "غير مربوط"}
                              </span>
                            )}
                            {chosenTags(v, tagCatalog).map((item) => (
                              <span
                                key={`${v._id}-${item.id || item.name}`}
                                className="text-[10px] font-bold text-gray-500 bg-gray-50 px-2 py-0.5 rounded-full"
                              >
                                {item.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-5">
                      {v.status === "completed" ? (
                        <div className="flex items-center justify-center">
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={v.isOpen || false}
                              onChange={async () => {
                                // الغلق ← نسقسيو «حتى وقتاش؟». الفتح ← مباشرة (ويلغي الغلق المؤقت)
                                if (v.isOpen) setCloseStore(v);
                                else await setOpenState(v, true);
                              }}
                            />
                            <div className="w-12 h-6 bg-gray-400 rounded-none peer peer-checked:after:translate-x-6 after:content-[''] after:absolute after:top-1 after:left-1 after:bg-white after:h-4 after:w-4 after:transition-all peer-checked:bg-red-600"></div>
                            <span className="ms-3 text-[10px] font-black uppercase tracking-widest text-gray-800">
                              {v.isOpen ? "Actif" : "Inactif"}
                            </span>
                          </label>
                          {!v.isOpen && v.closedUntil && (
                            <span className="ms-2 text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                              يتحل {untilLabel(v.closedUntil)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-center text-[10px] font-bold text-gray-400 uppercase">
                          Hors ligne
                        </div>
                      )}
                    </td>

                    <td className="px-6 py-5">
                      <a
                        href={`tel:+${v.phoneNumber}`}
                        className="flex items-center gap-2 text-sm font-bold text-black hover:text-red-600 transition-colors"
                      >
                        <Phone size={14} className="text-red-600" />+
                        {v.phoneNumber}
                      </a>
                      {/* بريد دخول بوابة الويب للمحل (/shop) */}
                      {(v as StoreData & { email?: string | null; emailVerified?: boolean }).emailVerified && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-gray-500">
                          <span title="بريد بوابة الويب">✉️ {(v as StoreData & { email?: string }).email}</span>
                          {user?.role === "super_admin" && (
                            <button
                              className="text-red-600 font-bold hover:underline"
                              onClick={async () => {
                                if (!confirm("مسح بريد دخول بوابة الويب لهذا المحل؟")) return;
                                const r = await dashPost("/dash/clearStoreEmail", { storeId: v._id });
                                if (r?.status) alert("تم المسح");
                                else alert("فشل");
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-6 py-5">
                      <div className="text-[11px] font-black uppercase tracking-wide text-red-600">
                        {v.category?.name_ar || v.category?.name || "غير مربوط"}
                      </div>
                      {v.typeEtabliss ? (
                        <div className="text-[10px] font-bold uppercase text-black mt-1">
                          {v.typeEtabliss}
                        </div>
                      ) : null}
                      {user?.role === "super_admin" ? (
                        <div className="text-[10px] font-bold text-black mt-1">
                          ضريبة {v.taxPercent == null ? "الولاية" : `${v.taxPercent}%`}
                        </div>
                      ) : null}
                      {v.sponsored?.active ? (
                        <div className="inline-block mt-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black">
                          ⭐ ADS #{v.sponsored.rank ?? 0}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-6 py-5">
                      {user?.role === "admin" ||
                      user?.role === "super_admin" ? (
                        <button
                          onClick={async () => {
                            if (v.status === "accepted") return;
                            const status =
                              v.status === "sent"
                                ? "accepted"
                                : v.status === "disabled"
                                ? "completed"
                                : "disabled";
                            if (window.confirm("Changer le statut ?")) {
                              const data = await acceptedStoreSent(v, status);
                              if (data != null)
                                setStoreData((prev) =>
                                  prev.map((d) =>
                                    d._id === v._id
                                      ? { ...d, status: data }
                                      : d,
                                  ),
                                );
                            }
                          }}
                          className="text-[10px] font-black uppercase border-b-2 border-black hover:text-blue-600 transition-colors"
                        >
                          {v.status}
                        </button>
                      ) : (
                        <span className="text-[10px] font-black uppercase text-slate-500">
                          {v.status}
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-5 text-right">
                      <div className="flex flex-col items-end">
                        <div className="flex items-center gap-1 text-sm font-bold">
                          <MapPin size={14} className="text-red-600" />
                          {v.pays}
                        </div>
                        <div className="text-[10px] font-bold text-gray-400 uppercase">
                          {v.ville}
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-5 text-right">
                      <div className="flex items-center justify-end gap-3">
                        {/* إظهار زر التعديل حصرياً للأدمن والسوبر أدمن */}
                        {(user?.role === "admin" || user?.role === "super_admin") && (
                          <button
                            onClick={() => handleOpenEditDialog(v)}
                            title="Modifier les horaires, numéros..."
                            className="text-black hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <Edit size={18} />
                          </button>
                        )}

                        {v.status === "sent" ? (
                          <div
                            title="لا يمكن الدخول"
                            className="text-gray-400 opacity-40 cursor-not-allowed"
                          >
                            <Eye size={20} />
                          </div>
                        ) : (
                          <Link
                            href={
                              v.course && v.status !== "accepted"
                                ? {
                                    pathname: "/dashboard/storelist/add",
                                    query: {
                                      id: v._id,
                                      course: "1",
                                      name: v.nameEtabliss,
                                    },
                                  }
                                : {
                                    pathname: "/store/details",
                                    query: { id: v._id, menu: true },
                                  }
                            }
                            className="text-red-600 hover:scale-110 transition-transform cursor-pointer"
                          >
                            <Eye size={20} />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-20 text-center text-gray-400 font-bold uppercase tracking-widest"
                  >
                    Aucun établissement trouvé
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* --- DIALOG --- */}
      {isDialogOpen && selectedStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200 p-6 relative">
            <div className="flex items-center justify-between border-b pb-4 mb-6">
              <div className="flex items-center gap-2">
                <Clock className="text-red-600" size={24} />
                <h2 className="text-lg font-black uppercase tracking-wider">
                  Modifier: {selectedStore.nameEtabliss}
                </h2>
              </div>
              <button
                onClick={() => setIsDialogOpen(false)}
                className="text-gray-400 hover:text-black"
              >
                <X size={24} />
              </button>
            </div>

            <div className="space-y-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">
                  Numéro de téléphone principal
                </label>
                <div className="flex items-center border border-gray-300 px-3 py-2 bg-gray-50">
                  <span className="text-gray-500 font-bold mr-1">+</span>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full bg-transparent outline-none text-sm font-medium"
                  />
                </div>
              </div>

              {selectedStore && (
                <StoreImagePicker
                  storeId={selectedStore._id}
                  image={selectedStore.image}
                  onChanged={(url) => {
                    setSelectedStore((cur) => (cur ? ({ ...cur, image: url } as StoreData) : cur));
                    setStoreData((prev) => prev.map((s) => (s._id === selectedStore._id ? ({ ...s, image: url } as StoreData) : s)));
                  }}
                />
              )}

              {selectedStore && user?.role === "super_admin" && <StoreStampCard storeId={selectedStore._id} />}

              <StoreLocationPicker
                value={editLoc}
                onChange={(v) => {
                  setEditLoc(v);
                  setLocDirty(true);
                }}
              />

              {user?.role === "super_admin" && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">
                    نسبة الضريبة الخاصة بهذا المحل %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={editTax}
                    onChange={(e) => setEditTax(e.target.value)}
                    placeholder="فارغ = نسبة الولاية"
                    className="w-full border border-gray-300 px-3 py-2 text-sm font-medium outline-none"
                  />
                </div>
              )}

              {user?.role === "super_admin" && (
                <div dir="rtl" className="border border-amber-300 bg-amber-50 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-sm font-black text-amber-900">
                    <input
                      type="checkbox"
                      checked={editAds.active}
                      onChange={(e) => setEditAds({ ...editAds, active: e.target.checked })}
                    />
                    ⭐ ADS — محل مميز (أولاً في العروض + قسم «محلات مميزة»)
                  </label>
                  {editAds.active && (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">الترتيب (0 = الأول)</label>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          value={editAds.rank}
                          onChange={(e) => setEditAds({ ...editAds, rank: e.target.value })}
                          className="w-full border border-gray-300 px-2 py-1.5 text-sm outline-none bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">من (اختياري)</label>
                        <input
                          type="date"
                          value={editAds.startAt}
                          onChange={(e) => setEditAds({ ...editAds, startAt: e.target.value })}
                          className="w-full border border-gray-300 px-2 py-1.5 text-sm outline-none bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">إلى (اختياري)</label>
                        <input
                          type="date"
                          value={editAds.endAt}
                          onChange={(e) => setEditAds({ ...editAds, endAt: e.target.value })}
                          className="w-full border border-gray-300 px-2 py-1.5 text-sm outline-none bg-white"
                        />
                      </div>
                    </div>
                  )}
                  <p className="text-[11px] text-gray-600">
                    العمولة الحالية: {editTax.trim() === "" ? "نسبة الولاية" : `${editTax}%`}
                  </p>
                </div>
              )}

              <div dir="rtl">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-xs font-bold text-gray-700">
                    وسوم هذا المطعم ({editTags.length} من 3)
                  </label>
                  {editTags.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditTags([]);
                        setTagsDirty(true);
                      }}
                      className="text-[11px] font-black text-red-700"
                    >
                      إزالة كل الوسوم
                    </button>
                  )}
                </div>
                {editTags.length > 0 ? (
                  <div className="flex flex-wrap gap-2 mb-3">
                    {editTags.map((item, index) => (
                      <button
                        key={`${item.id || item.name}-${index}`}
                        type="button"
                        onClick={() => {
                          setEditTags((prev) => prev.filter((_, i) => i !== index));
                          setTagsDirty(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-red-600 text-white"
                      >
                        {item.label}
                        <X size={12} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-bold text-gray-400 mb-3">لا توجد وسوم على هذا المطعم.</p>
                )}
                {selectedStore.category || selectedStore.catgId ? (
                  <div className="flex flex-wrap gap-2">
                    {tagCatalog
                      .filter(
                        (item) =>
                          item.catgId ===
                          (selectedStore.category?.id || selectedStore.catgId),
                      )
                      .map((item) => {
                        const selected = editTags.some((tag) => tag.id === item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setTagsDirty(true);
                              setEditTags((prev) =>
                                prev.some((tag) => tag.id === item.id)
                                  ? prev.filter((tag) => tag.id !== item.id)
                                  : prev.length < 3
                                    ? [
                                        ...prev,
                                        {
                                          id: item.id,
                                          name: item.name,
                                          label: item.name_ar || item.name,
                                        },
                                      ]
                                    : prev,
                              );
                            }}
                            className={`px-3 py-2 text-xs font-bold border ${
                              selected
                                ? "bg-red-600 border-red-600 text-white"
                                : "bg-white border-gray-200 text-gray-700"
                            }`}
                          >
                            {item.name_ar || item.name}
                          </button>
                        );
                      })}
                  </div>
                ) : (
                  <p className="text-xs font-bold text-amber-700">
                    اربط تصنيف المحل قبل اختيار وسوم جديدة. يمكن إزالة الوسوم الحالية.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">
                  Numéros de téléphone secondaires ( الاحتياطية )
                </label>

                <div className="space-y-2 mb-3">
                  {editSecondaryPhones.map((secPhone, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between bg-gray-50 border border-gray-200 px-3 py-2"
                    >
                      <span className="text-sm font-medium">+{secPhone}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSecondaryPhone(idx)}
                        className="text-red-500 hover:text-red-700 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <div className="flex items-center border border-gray-300 px-3 py-2 bg-gray-50 flex-1">
                    <span className="text-gray-500 font-bold mr-1">+</span>
                    <input
                      type="text"
                      value={newPhoneInput}
                      onChange={(e) => setNewPhoneInput(e.target.value)}
                      placeholder="Ajouter un numéro..."
                      className="w-full bg-transparent outline-none text-sm font-medium"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSecondaryPhone}
                    className="bg-black text-white px-4 py-2 flex items-center gap-1 text-xs font-bold uppercase hover:bg-gray-800 transition-colors"
                  >
                    <Plus size={16} /> Ajouter
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">
                  Temps de préparation (ex: 10-15)
                </label>
                <input
                  type="text"
                  value={editTimeP}
                  onChange={(e) => setEditTimeP(e.target.value)}
                  className="w-full border border-gray-300 px-3 py-2 bg-gray-50 outline-none text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">
                  Type de commande
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["instant", "Immédiate", "Commande pour maintenant"],
                      ["scheduled", "Programmée", "Sur commande (ex : cuisine maison)"],
                      ["both", "Les deux", "Maintenant ou programmée"],
                    ] as const
                  ).map(([v, l, h]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setEditOrderMode(v)}
                      className={`border px-2 py-2 text-left ${
                        editOrderMode === v ? "border-black bg-black text-white" : "border-gray-300 bg-gray-50 text-black"
                      }`}
                    >
                      <div className="text-sm font-bold">{l}</div>
                      <div className={`text-[11px] ${editOrderMode === v ? "text-gray-300" : "text-gray-500"}`}>{h}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-gray-700 mb-3">
                  Horaires de travail (Workdays)
                </h3>
                <div className="space-y-3">
                  {editWorkdays.map((item, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 bg-gray-50 p-3 border border-gray-200"
                    >
                      <span className="w-24 text-xs font-bold uppercase text-gray-800">
                        {daysMapping[item.day] !== undefined
                          ? daysMapping[item.day]
                          : `Jour ${item.day}`}
                      </span>
                      <div className="flex items-center gap-2 flex-1">
                        <span className="text-[10px] text-gray-500 uppercase font-bold">
                          De:
                        </span>
                        <input
                          type="time"
                          value={item.time || "11:00"}
                          onChange={(e) => {
                            const updated = [...editWorkdays];
                            updated[index].time = e.target.value;
                            setEditWorkdays(updated);
                          }}
                          className="border border-gray-300 px-2 py-1 text-xs bg-white outline-none"
                        />
                        <span className="text-[10px] text-gray-500 uppercase font-bold">
                          À:
                        </span>
                        <input
                          type="time"
                          value={item.totime || "23:00"}
                          onChange={(e) => {
                            const updated = [...editWorkdays];
                            updated[index].totime = e.target.value;
                            setEditWorkdays(updated);
                          }}
                          className="border border-gray-300 px-2 py-1 text-xs bg-white outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        title="Supprimer ce jour (fermé)"
                        onClick={() =>
                          setEditWorkdays(editWorkdays.filter((_, i) => i !== index))
                        }
                        className="px-2 py-1 text-xs font-bold text-red-600 border border-red-200 bg-white hover:bg-red-50"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {editWorkdays.length === 0 && (
                    <p className="text-xs text-red-600 font-bold">
                      Aucun jour : le magasin sera toujours fermé.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <select
                      value=""
                      onChange={(e) => {
                        const day = Number(e.target.value);
                        if (Number.isNaN(day) || e.target.value === "") return;
                        setEditWorkdays(
                          [...editWorkdays, { day, time: "11:00", totime: "23:00" } as (typeof editWorkdays)[number]].sort(
                            (a, b) => a.day - b.day || String(a.time).localeCompare(String(b.time)),
                          ),
                        );
                      }}
                      className="border border-gray-300 px-2 py-2 text-xs bg-white outline-none font-bold"
                    >
                      <option value="">+ Ajouter un jour / une période</option>
                      {daysMapping.map((name, d) => (
                        <option key={d} value={d}>
                          {name}
                          {editWorkdays.some((w) => w.day === d) ? " (2e période)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-4 border-t pt-4 mt-6">
              <button
                onClick={() => setIsDialogOpen(false)}
                className="px-6 py-2 border border-gray-300 text-xs font-bold uppercase tracking-widest text-gray-600 hover:bg-gray-100"
              >
                Annuler
              </button>
              <button
                onClick={handleSaveStoreUpdates}
                className="px-6 py-2 bg-red-600 text-white text-xs font-bold uppercase tracking-widest hover:bg-red-700"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {closeStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white w-full max-w-sm p-6" dir="rtl">
            <h3 className="font-black text-lg text-black">
              غلق {closeStore.nameEtabliss}
            </h3>
            <p className="text-xs text-gray-500 mt-1 mb-4">
              حتى وقتاش؟ المحل يتحل وحدو في الوقت.
            </p>
            <div className="grid gap-2">
              {(
                [
                  ["next_open", "حتى وقت الفتح الجاي (أوقات العمل)"],
                  ["1h", "ساعة"],
                  ["2h", "ساعتين"],
                  ["4h", "4 ساعات"],
                  ["manual", "حتى نحلّو بيدي"],
                ] as const
              ).map(([until, label]) => (
                <button
                  key={until}
                  type="button"
                  onClick={async () => {
                    const s = closeStore;
                    const data = await setOpenState(s, false, until);
                    if (data) setCloseStore(null);
                  }}
                  className={`w-full text-right px-4 py-3 text-sm font-bold border ${
                    until === "next_open"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-gray-700 border-gray-200 hover:border-red-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={() => setCloseStore(null)}
                className="px-4 py-2 text-xs font-bold text-gray-600"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
      {pickerStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white w-full max-w-md p-6" dir="rtl">
            <h3 className="font-black text-lg text-black">
              تصنيف {pickerStore.nameEtabliss}
            </h3>
            <p className="text-xs text-gray-500 mt-1 mb-4">
              تصنيف واحد فقط، مثل مطعم أو بقالة.
            </p>
            <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto">
              {catalog.map((category) => {
                const selected = pickedCatg === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setPickedCatg(category.id)}
                    className={`px-3 py-2 text-xs font-bold border ${
                      selected
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-white border-gray-200 text-gray-700"
                    }`}
                  >
                    {category.name_ar || category.name}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setPickerStore(null)}
                className="px-4 py-2 text-xs font-bold text-gray-600"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!pickedCatg || linking}
                onClick={() => void saveStoreCategory()}
                className="px-4 py-2 bg-red-600 text-white text-xs font-bold disabled:opacity-40"
              >
                {linking ? "..." : "حفظ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
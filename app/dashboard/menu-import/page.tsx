"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Search, Upload, Utensils } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { searchandFindStore } from "../featured/api/api_featured";
import { StoreData } from "@/app/types/store";
import { dashPost } from "@/lib/dashApi";
import { MenuRow, parseCsv, rowsToMenu, toCsv } from "@/lib/csv";

/*
 * استيراد منيو كامل من ملف CSV (web_backend service/menu_import.ts → /dash/importMenu).
 * 1) تحميل القالب  2) ملؤه في Excel وحفظه CSV UTF-8  3) معاينة الأخطاء  4) استيراد.
 * المنتجات تُستورد بلا صور — تُضاف صورها لاحقاً من صفحة المنيو.
 */

type RowResult =
  | { line: number; status: "ok"; row: { category: string; title: string; price: number }; newCategory: boolean }
  | { line: number; status: "duplicate"; title: string; reason: "IN_FILE" | "EXISTS" }
  | { line: number; status: "error"; errors: string[] };
interface Summary {
  total: number;
  ok: number;
  errors: number;
  duplicates: number;
  newCategories: string[];
  imported?: number;
}

const ERR: Record<string, string> = {
  CATEGORY_REQUIRED: "التصنيف مطلوب",
  TITLE_REQUIRED: "اسم المنتج مطلوب",
  INVALID_PRICE: "سعر غير صالح",
  INVALID_MAX_COUNT: "الحد الأقصى غير صالح",
  INVALID_STORE: "محل غير صالح",
  STORE_NOT_FOUND: "المحل غير موجود",
  EMPTY_FILE: "الملف فارغ",
  TOO_MANY_ROWS: "500 سطر كحد أقصى في الملف الواحد",
  NOTHING_TO_IMPORT: "لا يوجد منتج صالح للاستيراد",
  REGION_FORBIDDEN: "ليست لديك صلاحية على منطقة هذا المحل",
  FORBIDDEN: "غير مسموح",
};

const TEMPLATE: (string | number)[][] = [
  ["category", "title", "price", "description", "maxCount", "offer"],
  ["Pizzas", "Pizza Margherita", 800, "Tomate, mozzarella", "", ""],
  ["Pizzas", "Pizza 4 fromages", 1100, "", "", ""],
  ["Menus", "Menu duo (2 pizzas + boisson)", 2000, "Offre spéciale", 5, "oui"],
];

export default function MenuImportPage() {
  const router = useRouter();
  const { user } = useUser();
  const [query, setQuery] = useState("");
  const [stores, setStores] = useState<StoreData[]>([]);
  const [store, setStore] = useState<StoreData | null>(null);
  const [fileName, setFileName] = useState("");
  const [items, setItems] = useState<MenuRow[]>([]);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ summary: Summary; rows: RowResult[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Summary | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(async () => {
      const data = await searchandFindStore(query, router);
      setStores(Array.isArray(data) ? data : []);
    }, 400);
    return () => clearTimeout(t);
  }, [query, user, router]);

  function downloadTemplate() {
    const blob = new Blob([toCsv(TEMPLATE)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bulek-menu-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function runPreview(rows: MenuRow[], s: StoreData | null = store) {
    if (!s || !rows.length) return;
    setBusy(true);
    setDone(null);
    const r = await dashPost<{ summary: Summary; rows: RowResult[] }>("/dash/importMenu", {
      storeId: s._id,
      dryRun: true,
      rows,
    });
    setBusy(false);
    if (r?.status && r.result) setPreview(r.result);
    else {
      setPreview(null);
      setFileErr((r?.code && ERR[r.code]) || "فشل الاتصال بالخادم");
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setFileErr(null);
    setPreview(null);
    setDone(null);
    setFileName(f.name);
    if (!/\.csv$/i.test(f.name)) {
      setItems([]);
      setFileErr("احفظ الملف من Excel بصيغة «CSV UTF-8» ثم أعد رفعه");
      return;
    }
    const { items: parsed, missing, unknown } = rowsToMenu(parseCsv(await f.text()));
    if (missing.length) {
      setItems([]);
      setFileErr(`أعمدة ناقصة: ${missing.join("، ")} — استعمل القالب`);
      return;
    }
    if (unknown.length) setFileErr(`أعمدة تم تجاهلها: ${unknown.join("، ")}`);
    setItems(parsed);
    await runPreview(parsed);
  }

  async function doImport() {
    if (!store || !preview?.summary.ok) return;
    if (!confirm(`استيراد ${preview.summary.ok} منتج إلى ${store.nameEtabliss}؟`)) return;
    setBusy(true);
    const r = await dashPost<{ summary: Summary; rows: RowResult[] }>("/dash/importMenu", {
      storeId: store._id,
      dryRun: false,
      rows: items,
    });
    setBusy(false);
    if (r?.status && r.result) {
      setDone(r.result.summary);
      setPreview(null);
      setItems([]);
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
    } else setFileErr((r?.code && ERR[r.code]) || "فشل الاستيراد");
  }

  const s = preview?.summary;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <FileSpreadsheet className="text-[#e91818]" /> استيراد المنيو · Import du menu
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          أدخل كل منتجات المحل دفعة واحدة من ملف Excel (CSV). التصنيفات تُنشأ تلقائياً، والمنتجات الموجودة لا تتكرر.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {/* 1. المحل */}
        <div className="h-fit space-y-3 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-bold text-gray-800">
            <Utensils size={18} className="text-gray-400" /> 1. اختيار المحل
          </h2>
          <div className="relative">
            <Search className="absolute right-3 top-2.5 text-gray-400" size={18} />
            <input
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-3 pr-10 text-sm focus:border-[#e91818] focus:outline-none"
              placeholder="ابحث عن محل..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {stores.map((st) => (
              <button
                key={st._id}
                onClick={() => {
                  setStore(st);
                  setDone(null);
                  if (items.length) runPreview(items, st);
                }}
                className={`w-full rounded-xl px-4 py-2.5 text-right text-sm ${
                  store?._id === st._id ? "bg-[#e91818] font-bold text-white" : "bg-gray-50 text-gray-700 hover:bg-gray-100"
                }`}
              >
                {st.nameEtabliss}
                {st.status && st.status !== "completed" && (
                  <span className="mr-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                    غير مفعّل
                  </span>
                )}
              </button>
            ))}
            {!stores.length && <p className="py-4 text-center text-xs text-gray-400">لا توجد نتائج</p>}
          </div>
        </div>

        <div className="space-y-5 md:col-span-2">
          {/* 2. الملف */}
          <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-gray-800">2. الملف</h2>
            <ol className="list-inside list-decimal space-y-1 text-sm text-gray-600">
              <li>حمّل القالب وافتحه في Excel.</li>
              <li>
                سطر لكل منتج: <b>category</b> (التصنيف)، <b>title</b> (الاسم)، <b>price</b> (السعر)، وبشكل اختياري{" "}
                <b>description</b>، <b>maxCount</b> (أقصى كمية)، <b>offer</b> (اكتب «oui» إن كان التصنيف قسم عروض).
              </li>
              <li>
                احفظ بـ «Enregistrer sous → <b>CSV UTF-8</b>» ثم ارفعه هنا.
              </li>
            </ol>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={downloadTemplate}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                <Download size={16} /> تحميل القالب
              </button>
              <label
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white ${
                  store ? "bg-gray-900 hover:bg-black" : "pointer-events-none bg-gray-300"
                }`}
              >
                <Upload size={16} /> {fileName || "رفع ملف CSV"}
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </label>
              {!store && <span className="self-center text-xs text-gray-400">اختر المحل أولاً</span>}
            </div>
            {fileErr && <p className="text-sm text-amber-700">{fileErr}</p>}
            <p className="text-xs text-gray-400">
              الصور غير مطلوبة: المنتجات تُستورد بلا صور، وتُضاف صورها لاحقاً من صفحة المنيو.
            </p>
          </div>

          {done && (
            <div className="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-800">
              <CheckCircle2 className="shrink-0" />
              <div>
                <b>تم استيراد {done.imported} منتج</b> إلى {store?.nameEtabliss}.
                {done.newCategories.length > 0 && <> تصنيفات جديدة: {done.newCategories.join("، ")}.</>}
                {done.duplicates + done.errors > 0 && <> تم تجاهل {done.duplicates + done.errors} سطر.</>}
              </div>
            </div>
          )}

          {/* 3. المعاينة */}
          {busy && !preview && (
            <p className="flex items-center gap-2 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> جارٍ الفحص…
            </p>
          )}
          {preview && s && (
            <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <h2 className="font-bold text-gray-800">3. المعاينة</h2>
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-green-50 px-3 py-1 text-green-700">✓ {s.ok} جاهز</span>
                <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">✗ {s.errors} خطأ</span>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-600">= {s.duplicates} مكرر</span>
                {s.newCategories.length > 0 && (
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700">
                    + تصنيفات جديدة: {s.newCategories.join("، ")}
                  </span>
                )}
              </div>
              <div className="max-h-[420px] overflow-auto rounded-xl border border-gray-100">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="p-2 text-right">السطر</th>
                      <th className="p-2 text-right">التصنيف</th>
                      <th className="p-2 text-right">المنتج</th>
                      <th className="p-2 text-right">السعر</th>
                      <th className="p-2 text-right">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => {
                      const src = items[r.line - 2] ?? {};
                      return (
                        <tr key={r.line} className="border-t border-gray-50">
                          <td className="p-2 text-gray-400">{r.line}</td>
                          <td className="p-2">{src.category}</td>
                          <td className="p-2 font-medium">{src.title}</td>
                          <td className="p-2">{src.price}</td>
                          <td className="p-2 text-xs">
                            {r.status === "ok" && (
                              <span className="text-green-700">✓ جاهز{r.newCategory ? " (تصنيف جديد)" : ""}</span>
                            )}
                            {r.status === "duplicate" && (
                              <span className="text-gray-500">
                                = {r.reason === "EXISTS" ? "موجود في المنيو" : "مكرر في الملف"}
                              </span>
                            )}
                            {r.status === "error" && (
                              <span className="text-red-600">✗ {r.errors.map((e) => ERR[e] ?? e).join("، ")}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <button
                onClick={doImport}
                disabled={busy || !s.ok}
                className="inline-flex items-center gap-2 rounded-xl bg-[#e91818] px-6 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                استيراد {s.ok} منتج
                {s.errors + s.duplicates > 0 ? ` (تجاهل ${s.errors + s.duplicates})` : ""}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

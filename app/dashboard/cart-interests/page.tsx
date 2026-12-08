"use client";

import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";

/**
 * «المنتجات الأكثر رغبة»: ما يضيفه الزبائن للسلة ولا يطلبونه (cart_interests)
 * + إشعار لهم مباشرة (web_backend service/cart_interests.ts).
 */

interface StoreRow {
  storeId: string;
  name: string;
  products: number;
  wanted: number;
  ordered: number;
  clients: number;
}
interface ProductRow {
  productId: string;
  title: string;
  price: number;
  wanted: number;
  ordered: number;
  adds: number;
  last: string;
}
interface StoresRes {
  days: number;
  stores: StoreRow[];
}
interface ProductsRes {
  days: number;
  store: { id: string; name: string };
  products: ProductRow[];
}

const ERR: Record<string, string> = {
  ALREADY_SENT_24H: "تم إرسال إشعار لهذا المنتج خلال آخر 24 ساعة",
  NO_TARGETS: "لا يوجد زبائن يمكن إرسال الإشعار لهم",
  EMPTY_TEXT: "اكتب العنوان والرسالة",
  BAD_PRODUCT: "منتج غير صالح",
};

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");
const date = (v: string) => (v ? new Date(v).toLocaleDateString("ar-DZ") : "—");

export default function CartInterestsPage() {
  const [days, setDays] = useState(30);
  const [stores, setStores] = useState<StoreRow[] | null>(null);
  const [store, setStore] = useState<{ id: string; name: string } | null>(null);
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const [error, setError] = useState("");
  const [push, setPush] = useState<ProductRow | null>(null);

  const loadStores = useCallback(async () => {
    setStores(null);
    const r = await dashPost<StoresRes>("/dash/cartInterestStats", { days });
    if (r?.status && r.result) {
      setStores(r.result.stores);
      setError("");
    } else setError("فشل التحميل");
  }, [days]);

  const loadProducts = useCallback(async () => {
    if (!store) return;
    setProducts(null);
    const r = await dashPost<ProductsRes>("/dash/cartInterestStats", { days, storeId: store.id });
    if (r?.status && r.result) {
      setProducts(r.result.products);
      setError("");
    } else setError("فشل التحميل");
  }, [days, store]);

  useEffect(() => {
    if (store) loadProducts();
    else loadStores();
  }, [store, loadStores, loadProducts]);

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        {store && (
          <button onClick={() => setStore(null)} className="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-sm font-bold">
            → كل المحلات
          </button>
        )}
        <h1 className="text-xl font-black text-gray-900">🛒 المنتجات الأكثر رغبة{store ? ` · ${store.name}` : ""}</h1>
        <div className="ms-auto flex bg-white border border-gray-200 rounded-full p-1">
          {[7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`px-3 py-1.5 rounded-full text-sm font-bold ${days === d ? "bg-black text-white" : "text-gray-600"}`}>
              {d} يوماً
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-gray-500 mb-5">منتجات أضافها الزبائن للسلة ولم يطلبوها — مناسبة لتخفيض أو إشعار.</p>
      {error && <p className="text-red-600 font-bold text-sm mb-3">{error}</p>}

      {!store ? (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="text-start p-3">المحل</th>
                <th className="p-3">منتجات</th>
                <th className="p-3">زبائن</th>
                <th className="p-3">🛒 أضافوا ولم يطلبوا</th>
                <th className="p-3">✅ طلبوا</th>
              </tr>
            </thead>
            <tbody>
              {!stores && (
                <tr>
                  <td colSpan={5} className="p-4 text-gray-400">…</td>
                </tr>
              )}
              {stores?.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-4 text-gray-400">لا توجد بيانات بعد</td>
                </tr>
              )}
              {stores?.map((s) => (
                <tr key={s.storeId} onClick={() => setStore({ id: s.storeId, name: s.name })} className="border-t border-gray-50 hover:bg-red-50/40 cursor-pointer">
                  <td className="p-3 font-bold">{s.name || s.storeId}</td>
                  <td className="p-3 text-center">{s.products}</td>
                  <td className="p-3 text-center">{s.clients}</td>
                  <td className="p-3 text-center font-black text-red-600">{s.wanted}</td>
                  <td className="p-3 text-center">{s.ordered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="text-start p-3">المنتج</th>
                <th className="p-3">السعر</th>
                <th className="p-3">🛒 أضافوا ولم يطلبوا</th>
                <th className="p-3">✅ طلبوا</th>
                <th className="p-3">التحويل</th>
                <th className="p-3">آخر إضافة</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {!products && (
                <tr>
                  <td colSpan={7} className="p-4 text-gray-400">…</td>
                </tr>
              )}
              {products?.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-4 text-gray-400">لا توجد بيانات</td>
                </tr>
              )}
              {products?.map((p) => (
                <tr key={p.productId} className="border-t border-gray-50">
                  <td className="p-3 font-bold">{p.title}</td>
                  <td className="p-3 text-center">{p.price} DA</td>
                  <td className="p-3 text-center font-black text-red-600">{p.wanted}</td>
                  <td className="p-3 text-center">{p.ordered}</td>
                  <td className="p-3 text-center">{pct(p.ordered, p.ordered + p.wanted)}</td>
                  <td className="p-3 text-center text-gray-500">{date(p.last)}</td>
                  <td className="p-3 text-center">
                    <button
                      disabled={p.wanted === 0}
                      onClick={() => setPush(p)}
                      className="px-3 py-1.5 rounded-full bg-red-600 text-white text-xs font-bold disabled:bg-gray-200 disabled:text-gray-400"
                    >
                      🔔 أرسل إشعار
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {push && store && <PushModal product={push} storeName={store.name} onClose={() => setPush(null)} />}
    </div>
  );
}

function PushModal({ product, storeName, onClose }: { product: ProductRow; storeName: string; onClose: () => void }) {
  const [title, setTitle] = useState(`🔥 ${product.title} راهو يستنّاك!`);
  const [content, setContent] = useState(`كمّل طلبك من ${storeName} ضرك · Commandez maintenant`);
  const [targets, setTargets] = useState<number | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    dashPost<{ targets: number; lastSent?: string | null }>("/dash/cartInterestPush", { productId: product.productId, dryRun: true }).then((r) => {
      if (r?.status && r.result) {
        setTargets(r.result.targets);
        setLastSent(r.result.lastSent ?? null);
      } else setMsg("فشل حساب العدد");
    });
  }, [product.productId]);

  const send = async () => {
    setBusy(true);
    setMsg("");
    const r = await dashPost<{ targets: number; sent: number; failed: number }>("/dash/cartInterestPush", {
      productId: product.productId,
      title,
      content,
    });
    setBusy(false);
    if (r?.status && r.result) setMsg(`✅ تم الإرسال إلى ${r.result.sent} زبون${r.result.failed ? ` · فشل ${r.result.failed}` : ""}`);
    else setMsg(`❌ ${ERR[r?.code ?? ""] ?? "فشل الإرسال"}`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-5" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-black text-lg mb-1">🔔 إشعار: {product.title}</h2>
        <p className="text-sm text-gray-500 mb-4">
          {targets === null ? "…" : `سيصل إلى ${targets} زبون أضافوا المنتج ولم يطلبوه`}
          {lastSent && <span className="block text-amber-600">آخر إرسال: {new Date(lastSent).toLocaleString("ar-DZ")}</span>}
        </p>
        <label className="text-sm font-bold">العنوان</label>
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className="w-full border border-gray-300 rounded-xl p-2.5 mb-3 mt-1" />
        <label className="text-sm font-bold">الرسالة (اذكر التخفيض إن وُجد)</label>
        <textarea value={content} maxLength={200} rows={3} onChange={(e) => setContent(e.target.value)} className="w-full border border-gray-300 rounded-xl p-2.5 mb-2 mt-1" />
        <p className="text-xs text-gray-400 mb-4">عند الضغط على الإشعار يُفتح المحل في التطبيق. مرة واحدة كل 24 ساعة لكل منتج.</p>
        {msg && <p className="text-sm font-bold mb-3">{msg}</p>}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-full font-bold text-gray-700">إغلاق</button>
          <button
            onClick={send}
            disabled={busy || !targets || !title.trim() || !content.trim() || msg.startsWith("✅")}
            className="px-5 py-2 rounded-full bg-red-600 text-white font-bold disabled:bg-gray-200 disabled:text-gray-400"
          >
            {busy ? "…" : "إرسال"}
          </button>
        </div>
      </div>
    </div>
  );
}

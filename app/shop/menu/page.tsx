"use client";

import { curLabel } from "../i18n";
import { useCallback, useEffect, useState } from "react";
import { compressImage, shopPost, shopUpload } from "@/lib/shopApi";
import { useShop } from "../ShopContext";

/** القائمة: الفئات (إنشاء، تسمية، ترتيب، إظهار/إخفاء) والمنتجات (إظهار/إخفاء، تعديل، إضافة — بموافقة الإدارة) */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- شكل بيانات الخادم (تطبيق المحل) مرن
type Any = Record<string, any>;

function Switch({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative w-11 h-6 rounded-full transition disabled:opacity-40 ${on ? "bg-[#1E8E3E]" : "bg-[#C9CCD1]"}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? "start-[22px]" : "start-0.5"}`} />
    </button>
  );
}

export default function ShopMenu() {
  const { t, err } = useShop();
  const [cats, setCats] = useState<Any[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [items, setItems] = useState<Any[] | null>(null);
  const [edit, setEdit] = useState<Any | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };

  const loadCats = useCallback(async () => {
    const r = await shopPost<Any[]>("storeWebCategories");
    const list = r.result ?? [];
    setCats(list);
    setSel((s) => s ?? (list[0] ? String(list[0]._id) : null));
  }, []);

  const loadItems = useCallback(async (id: string) => {
    setItems(null);
    const r = await shopPost<Any[]>("storeWebProducts", { categoryId: id });
    setItems(r.result ?? []);
  }, []);

  useEffect(() => {
    loadCats();
  }, [loadCats]);
  useEffect(() => {
    if (sel) loadItems(sel);
  }, [sel, loadItems]);

  const toggle = async (p: Any, v: boolean) => {
    setItems((xs) => xs?.map((x) => (x._id === p._id ? { ...x, status: v ? "public" : "pause" } : x)) ?? null);
    const r = await shopPost("storeWebProductToggle", { productId: p._id, available: v });
    if (!r.status) {
      flash(err(r.code));
      if (sel) loadItems(sel);
    }
  };

  const toggleCat = async (c: Any, v: boolean) => {
    setCats((xs) => xs.map((x) => (x._id === c._id ? { ...x, status: v ? "public" : "pause" } : x)));
    const r = await shopPost("storeWebCategoryToggle", { categoryId: c._id, available: v });
    if (!r.status) {
      flash(err(r.code));
      loadCats();
    }
  };

  const addCat = async () => {
    const name = prompt(t("add_category"))?.trim();
    if (!name) return;
    const r = await shopPost<{ categoryId: string }>("storeWebCategoryCreate", { name });
    if (!r.status) return flash(err(r.code));
    await loadCats();
    if (r.result) setSel(r.result.categoryId);
  };

  const renameCat = async (c: Any) => {
    const name = prompt(t("rename"), c.category)?.trim();
    if (!name || name === c.category) return;
    const r = await shopPost("storeWebCategoryRename", { categoryId: c._id, name });
    if (!r.status) return flash(err(r.code));
    loadCats();
  };

  const move = async (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= cats.length) return;
    const next = [...cats];
    [next[i], next[j]] = [next[j], next[i]];
    setCats(next);
    const r = await shopPost("storeWebCategoryReorder", { order: next.map((c) => c._id) });
    if (!r.status) {
      flash(err(r.code));
      loadCats();
    }
  };

  const current = cats.find((c) => String(c._id) === sel);

  return (
    <div className="grid md:grid-cols-[280px_1fr] gap-5">
      <aside className="bg-white rounded-2xl border border-[#E6E7EA] p-3 h-fit md:sticky md:top-24">
        <div className="flex items-center mb-2 px-1">
          <h2 className="font-extrabold">{t("menu_categories")}</h2>
          <button onClick={addCat} className="ms-auto text-xs font-extrabold px-3 py-1.5 rounded-full bg-[#191a1d] text-white">
            + {t("add_category")}
          </button>
        </div>
        <div className="space-y-1">
          {cats.map((c, i) => (
            <div
              key={String(c._id)}
              className={`group flex items-center gap-2 rounded-xl px-2 py-2 cursor-pointer ${String(c._id) === sel ? "bg-[#F1F2F4]" : "hover:bg-[#F6F7F8]"}`}
              onClick={() => setSel(String(c._id))}
            >
              <div className="flex flex-col opacity-0 group-hover:opacity-100">
                <button onClick={(e) => (e.stopPropagation(), move(i, -1))} title={t("move_up")} className="text-[10px] leading-none">
                  ▲
                </button>
                <button onClick={(e) => (e.stopPropagation(), move(i, 1))} title={t("move_down")} className="text-[10px] leading-none">
                  ▼
                </button>
              </div>
              <span className="flex-1 font-bold truncate">{c.category}</span>
              <span onClick={(e) => e.stopPropagation()}>
                <Switch on={c.status !== "pause"} onChange={(v) => toggleCat(c, v)} />
              </span>
            </div>
          ))}
        </div>
      </aside>

      <section>
        {current && (
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <h1 className="text-xl font-black">{current.category}</h1>
            <button onClick={() => renameCat(current)} className="text-xs font-bold px-3 py-1 rounded-full border border-[#E6E7EA] bg-white">
              {t("rename")}
            </button>
            <button
              onClick={() => setEdit({ categoryId: current._id })}
              className="ms-auto px-4 py-2 rounded-full bg-[#FF0000] text-white text-sm font-extrabold"
            >
              + {t("add_product")}
            </button>
          </div>
        )}
        <p className="text-xs text-[#8A8F98] mb-3">ℹ️ {t("review_note")}</p>
        {items === null ? (
          <p className="text-[#8A8F98]">{t("loading")}</p>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E6E7EA] py-14 text-center text-[#8A8F98]">{t("empty_category")}</div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {items.map((p) => {
              const review = p.status === "revision" || p.approvalStatus === "pending_creation";
              const pendingUpd = p.approvalStatus === "pending_update";
              return (
                <div key={String(p._id)} className="bg-white rounded-2xl border border-[#E6E7EA] overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#F1F2F4]">
                    {p.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image} alt="" className="w-full h-full object-cover" loading="lazy" />
                    )}
                  </div>
                  <div className="p-3 flex-1 flex flex-col">
                    <p className="font-bold line-clamp-2">{p.title}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {review && <span className="text-[11px] font-bold bg-[#FFF4E5] text-[#B45309] rounded-full px-2 py-0.5">{t("in_review")}</span>}
                      {pendingUpd && (
                        <span className="text-[11px] font-bold bg-[#FFF4E5] text-[#B45309] rounded-full px-2 py-0.5">{t("pending_update")}</span>
                      )}
                    </div>
                    <div className="mt-auto pt-3 flex items-center gap-2">
                      <span className="text-sm font-extrabold bg-[#E7F5EA] text-[#1E6B33] rounded-lg px-2 py-0.5">
                        {p.price} {curLabel(p.currency)}
                      </span>
                      <button onClick={() => setEdit(p)} className="ms-auto text-xs font-bold px-3 py-1.5 rounded-full border border-[#191a1d]">
                        {t("edit")}
                      </button>
                      <Switch on={p.status === "public"} disabled={review} onChange={(v) => toggle(p, v)} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {edit && (
        <ProductModal
          product={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            flash(t("saved"));
            if (sel) loadItems(sel);
          }}
        />
      )}
      {toast && (
        <div className="fixed bottom-6 inset-x-0 flex justify-center z-50">
          <div className="bg-[#191a1d] text-white px-5 py-3 rounded-full text-sm font-bold shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  );
}

function ProductModal({ product, onClose, onSaved }: { product: Any; onClose: () => void; onSaved: () => void }) {
  const { t, err } = useShop();
  const isNew = !product._id;
  const pending = product.pendingData ?? {};
  const [title, setTitle] = useState<string>(pending.title ?? product.title ?? "");
  const [price, setPrice] = useState<string>(String(pending.price ?? product.price ?? "").replace(/[^\d]/g, ""));
  const [desc, setDesc] = useState<string>(pending.productDetailes ?? product.productDetailes ?? "");
  const [image, setImage] = useState<string>(pending.image ?? product.image ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    const url = await shopUpload(await compressImage(f));
    setBusy(false);
    if (url) setImage(url);
    else setMsg(t("error"));
  };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const r = await shopPost("storeWebProductSave", {
      ...(isNew ? { categoryId: product.categoryId } : { productId: product._id }),
      title,
      price,
      description: desc,
      image,
    });
    setBusy(false);
    if (!r.status) return setMsg(err(r.code));
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-4" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="w-full max-w-lg bg-white rounded-[26px] p-6 shadow-xl"
      >
        <h3 className="text-xl font-black mb-4">{isNew ? t("add_product") : t("edit")}</h3>
        <div className="flex gap-4">
          <label className="w-32 h-32 shrink-0 rounded-2xl bg-[#F1F2F4] overflow-hidden cursor-pointer grid place-items-center text-xs text-[#8A8F98] text-center">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="w-full h-full object-cover" />
            ) : (
              <span>📷 {t("choose_image")}</span>
            )}
            <input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <div className="flex-1 space-y-3">
            <div>
              <label className="text-xs font-bold text-[#8A8F98]">{t("name")}</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full bg-[#F1F2F4] rounded-xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#191a1d]" />
            </div>
            <div>
              <label className="text-xs font-bold text-[#8A8F98]">{t("price")}</label>
              <input
                value={price}
                onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                required
                className="w-full bg-[#F1F2F4] rounded-xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#191a1d]"
              />
            </div>
          </div>
        </div>
        <label className="block mt-3 text-xs font-bold text-[#8A8F98]">{t("description")}</label>
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} className="w-full bg-[#F1F2F4] rounded-xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#191a1d]" />
        <p className="text-xs text-[#8A8F98] mt-2">ℹ️ {t("review_note")}</p>
        {msg && <p className="text-sm font-bold text-[#FF0000] mt-2">{msg}</p>}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="px-5 py-3 rounded-full font-bold text-[#8A8F98]">
            {t("cancel")}
          </button>
          <button disabled={busy} className="flex-1 py-3 rounded-full bg-[#FF0000] text-white font-extrabold disabled:opacity-40">
            {busy ? "…" : t("save")}
          </button>
        </div>
      </form>
    </div>
  );
}

"use client";
/**
 * مولّد أغلفة الإعلانات: نختار محلاً → صوره ومنتجاته → 3 مقاسات جاهزة للتحميل
 * (Home 2:1، فيسبوك 1:1، ستوري/تيكتوك 9:16). الرسم كله في المتصفح (Canvas).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Search, Upload, Star } from "lucide-react";
import { searchandFindStore, findProductsFauterd } from "../featured/api/api_featured";
import { StoreData } from "@/app/types/store";
import { CoverData, CoverSize, SIZES, Template, drawCover, loadImage } from "./render";

const THEMES = [
  { name: "Bulek", bg: "#120c0a", cta: "#ff0000", accent: "#ffc828" },
  { name: "Fire", bg: "#1a0505", cta: "#ff5a00", accent: "#ffd54a" },
  { name: "Night", bg: "#0b1020", cta: "#ff2d55", accent: "#5ac8fa" },
  { name: "Fresh", bg: "#062a1a", cta: "#22c55e", accent: "#fde047" },
  { name: "Royal", bg: "#1b0b2e", cta: "#a855f7", accent: "#fbbf24" },
  { name: "Light", bg: "#3a2a1e", cta: "#111111", accent: "#ffffff" },
];

type Pic = { key: string; src: string; title: string };

const TEXTS = {
  fr: { headline: "Le goût qui\nfait la loi !", sub: "Livré chaud chez vous avec Bulek Eats", cta: "COMMANDER →" },
  ar: { headline: "الذوق اللي\nيحكم!", sub: "يوصلك سخون لدارك مع Bulek Eats", cta: "اطلب ضرك ←" },
};

export default function AdCoversPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [stores, setStores] = useState<StoreData[]>([]);
  const [store, setStore] = useState<StoreData | null>(null);
  const [pics, setPics] = useState<Pic[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [heroKey, setHeroKey] = useState<string>("");
  const [lang, setLang] = useState<"fr" | "ar">("fr");
  const [tpl, setTpl] = useState<Template>("cards");
  const [headline, setHeadline] = useState(TEXTS.fr.headline);
  const [sub, setSub] = useState(TEXTS.fr.sub);
  const [cta, setCta] = useState(TEXTS.fr.cta);
  const [tagline, setTagline] = useState("PIZZA • BURGER • TACOS");
  const [badgeTxt, setBadgeTxt] = useState("");
  const [imgs, setImgs] = useState<Record<string, HTMLImageElement>>({});
  const [err, setErr] = useState("");
  const [colors, setColors] = useState({ bg: THEMES[0].bg, cta: THEMES[0].cta, accent: THEMES[0].accent });
  const canvases = useRef<Record<string, HTMLCanvasElement | null>>({});

  // بحث المحلات
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      const r = await searchandFindStore(q.trim(), router);
      if (r) setStores(r);
    }, 350);
    return () => clearTimeout(t);
  }, [q, router]);

  const pickStore = async (s: StoreData) => {
    setStore(s); setStores([]); setQ(s.nameEtabliss ?? "");
    setChosen([]); setHeroKey(""); setErr("");
    const r: { _id?: string; image?: string; title?: string }[] = (await findProductsFauterd(s.clientId)) ?? [];
    const list = r.filter((p) => p?.image).map((p) => ({ key: String(p._id), src: String(p.image), title: String(p.title ?? "") }));
    setPics(list);
    setChosen(list.slice(0, 2).map((p) => p.key));
    setHeroKey(list[0]?.key ?? "");
  };

  const onUpload = (files: FileList | null) => {
    if (!files) return;
    const add = Array.from(files).map((f, i) => ({ key: `up_${Date.now()}_${i}`, src: URL.createObjectURL(f), title: f.name }));
    setPics((p) => [...add, ...p]);
    setChosen((c) => [...add.map((a) => a.key), ...c].slice(0, 3));
    if (add[0]) setHeroKey(add[0].key);
  };

  const toggle = (k: string) =>
    setChosen((c) => (c.includes(k) ? c.filter((x) => x !== k) : c.length >= 3 ? c : [...c, k]));

  const switchLang = (l: "fr" | "ar") => {
    setLang(l); setHeadline(TEXTS[l].headline); setSub(TEXTS[l].sub); setCta(TEXTS[l].cta);
  };

  // تحميل الصور المطلوبة (crossOrigin حتى يمكن تصدير الـ canvas)
  const needed = useMemo(() => {
    const m: Record<string, string> = {};
    for (const p of pics) if (chosen.includes(p.key)) m[p.key] = p.src;
    if (store?.image) m.__logo = store.image;
    return m;
  }, [pics, chosen, store]);

  useEffect(() => {
    let dead = false;
    (async () => {
      const out: Record<string, HTMLImageElement> = {};
      const failed: string[] = [];
      await Promise.all(
        Object.entries(needed).map(async ([k, src]) => {
          try { out[k] = imgs[k]?.src === src ? imgs[k] : await loadImage(src); } catch { failed.push(k); }
        }),
      );
      if (dead) return;
      setImgs(out);
      setErr(failed.length ? "بعض الصور ما تحمّلتش (CORS). ارفعها من جهازك بزر «رفع صور»." : "");
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needed]);

  const data: CoverData = useMemo(() => {
    const photos = chosen.map((k) => imgs[k]).filter(Boolean);
    return {
      hero: imgs[heroKey] ?? photos[0] ?? null,
      photos,
      logo: imgs.__logo ?? null,
      storeName: store?.nameEtabliss ?? "",
      tagline, headline, sub, badge: badgeTxt, cta,
      rtl: lang === "ar",
      colors,
    };
  }, [imgs, chosen, heroKey, store, tagline, headline, sub, badgeTxt, cta, lang, colors]);

  useEffect(() => {
    document.fonts?.ready.then(() => {
      for (const s of SIZES) {
        const c = canvases.current[s.key];
        if (c) drawCover(c, s, tpl, data);
      }
    });
  }, [data, tpl]);

  const download = (s: CoverSize) => {
    const c = canvases.current[s.key];
    if (!c) return;
    try {
      c.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${(store?.nameEtabliss ?? "cover").replace(/\s+/g, "_")}_${s.w}x${s.h}.jpg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }, "image/jpeg", 0.92);
    } catch {
      setErr("ما نقدرش نصدّر الصورة: صورة من السيرفر بلا CORS. ارفعها من جهازك.");
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-5">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@700;800;900&display=swap" />
      <h1 className="text-2xl font-black">Ad covers</h1>

      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        {/* الإعدادات */}
        <div className="space-y-4 rounded-2xl border bg-white p-4">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-3 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search store…" className="w-full rounded-xl border py-2 pl-9 pr-3" />
            {stores.length > 0 && (
              <div className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-xl border bg-white shadow">
                {stores.map((s) => (
                  <button key={s._id} onClick={() => pickStore(s)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-gray-50">
                    {s.image && <img src={s.image} alt="" className="h-8 w-8 rounded-lg object-cover" />}
                    <span>{s.nameEtabliss}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Photos ({chosen.length}/3)</span>
            <label className="flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-sm">
              <Upload size={14} /> رفع صور
              <input type="file" accept="image/*" multiple hidden onChange={(e) => onUpload(e.target.files)} />
            </label>
          </div>
          <div className="grid max-h-72 grid-cols-4 gap-2 overflow-auto">
            {pics.map((p) => {
              const on = chosen.includes(p.key);
              return (
                <div key={p.key} className={`relative cursor-pointer overflow-hidden rounded-xl border-2 ${on ? "border-red-500" : "border-transparent"}`} onClick={() => toggle(p.key)} title={p.title}>
                  <img src={p.src} alt="" className="aspect-square w-full object-cover" />
                  {on && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setHeroKey(p.key); }}
                      className={`absolute right-1 top-1 rounded-full p-1 ${heroKey === p.key ? "bg-yellow-400" : "bg-white/80"}`}
                      title="Main photo"
                    >
                      <Star size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex gap-2">
            {(["cards", "hero", "grid"] as Template[]).map((t) => (
              <button key={t} onClick={() => setTpl(t)} className={`flex-1 rounded-xl border py-2 text-sm font-bold ${tpl === t ? "bg-black text-white" : ""}`}>{t}</button>
            ))}
          </div>
          <div className="flex gap-2">
            {(["fr", "ar"] as const).map((l) => (
              <button key={l} onClick={() => switchLang(l)} className={`flex-1 rounded-xl border py-2 text-sm font-bold ${lang === l ? "bg-black text-white" : ""}`}>{l.toUpperCase()}</button>
            ))}
          </div>

          <div>
            <span className="text-sm font-bold">Colors</span>
            <div className="mt-1 flex flex-wrap gap-2">
              {THEMES.map((t) => (
                <button key={t.name} onClick={() => setColors({ bg: t.bg, cta: t.cta, accent: t.accent })} title={t.name}
                  className={`flex overflow-hidden rounded-lg border-2 ${colors.bg === t.bg && colors.cta === t.cta ? "border-black" : "border-transparent"}`}>
                  {[t.bg, t.cta, t.accent].map((c) => <span key={c} className="h-6 w-5" style={{ background: c }} />)}
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              {(["bg", "cta", "accent"] as const).map((k) => (
                <label key={k} className="flex items-center gap-1">
                  <input type="color" value={colors[k]} onChange={(e) => setColors((c) => ({ ...c, [k]: e.target.value }))} className="h-7 w-9 cursor-pointer rounded border" />
                  {k === "bg" ? "Fond" : k === "cta" ? "Bouton" : "Accent"}
                </label>
              ))}
            </div>
          </div>
          <label className="block text-sm font-bold">Tagline<input value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 font-normal" /></label>
          <label className="block text-sm font-bold">Headline<textarea value={headline} onChange={(e) => setHeadline(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border px-3 py-2 font-normal" /></label>
          <label className="block text-sm font-bold">Sub<input value={sub} onChange={(e) => setSub(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 font-normal" /></label>
          <label className="block text-sm font-bold">Badge (-20%, Livraison gratuite…)<input value={badgeTxt} onChange={(e) => setBadgeTxt(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 font-normal" /></label>
          <label className="block text-sm font-bold">CTA<input value={cta} onChange={(e) => setCta(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 font-normal" /></label>
          {err && <p className="rounded-xl bg-amber-50 p-2 text-sm text-amber-800">{err}</p>}
        </div>

        {/* المعاينة */}
        <div className="space-y-5">
          {SIZES.map((s) => (
            <div key={s.key} className="rounded-2xl border bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold">{s.label} <span className="text-gray-400">{s.w}×{s.h}</span></span>
                <button onClick={() => download(s)} className="flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-sm font-bold text-white">
                  <Download size={14} /> JPG
                </button>
              </div>
              <canvas
                ref={(el) => { canvases.current[s.key] = el; }}
                className="rounded-xl"
                style={{ width: "100%", maxWidth: s.w > s.h ? 720 : s.w === s.h ? 420 : 300, height: "auto" }}
              />
            </div>
          ))}
          <button onClick={() => SIZES.forEach((s, i) => setTimeout(() => download(s), i * 400))} className="w-full rounded-xl bg-black py-3 font-bold text-white">
            Download all
          </button>
        </div>
      </div>
    </div>
  );
}

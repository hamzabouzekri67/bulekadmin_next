"use client";

import { useEffect, useRef, useState } from "react";
import { useShop } from "../ShopContext";
import { MAX_SOUND_BYTES, readSoundFile, sounds, type SoundKind } from "../shopSounds";

/** حساب المحل في البوابة: البيانات الأساسية، أصوات التنبيه (لهذا الجهاز)، وتسجيل الخروج */
export default function ShopAccount() {
  const { me, t, logout, lang } = useShop();
  if (!me) return <p className="text-[#8A8F98]">{t("loading")}</p>;
  const rows: [string, string][] = [
    [t("name"), me.name],
    [t("email"), me.email ?? "—"],
    [lang === "ar" ? "الهاتف" : "Téléphone", me.phone],
    [lang === "ar" ? "المدينة" : "Ville", me.ville],
  ];
  return (
    <div className="max-w-lg mx-auto space-y-5">
      <div className="bg-white rounded-[26px] border border-[#E6E7EA] p-6">
        <div className="flex items-center gap-3 mb-5">
          {me.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={me.image} alt="" className="w-14 h-14 rounded-full object-cover" />
          ) : (
            <div className="w-14 h-14 rounded-full bg-[#191a1d] text-white grid place-items-center text-xl font-black">B</div>
          )}
          <div>
            <h1 className="text-xl font-black">{t("account")}</h1>
            <p className="text-xs text-[#8A8F98]">{t("session_note")}</p>
          </div>
        </div>
        <div className="divide-y divide-[#F1F2F4]">
          {rows.map(([k, v]) => (
            <div key={k} className="py-3 flex justify-between gap-4">
              <span className="text-[#8A8F98] text-sm">{k}</span>
              <span className="font-bold text-sm" dir="auto">
                {v}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[26px] border border-[#E6E7EA] p-6">
        <h2 className="text-lg font-black">🔔 {lang === "ar" ? "أصوات التنبيه" : "Sons d'alerte"}</h2>
        <p className="text-xs text-[#8A8F98] mt-1 mb-4">
          {lang === "ar"
            ? "ارفع ملفاً صوتياً (mp3، wav، ogg…) بدل النغمة الافتراضية. يُحفظ في هذا المتصفح فقط."
            : "Importez un fichier audio (mp3, wav, ogg…) à la place du son par défaut. Enregistré dans ce navigateur uniquement."}
        </p>
        <SoundRow
          kind="order"
          title={lang === "ar" ? "طلبية جديدة" : "Nouvelle commande"}
          hint={lang === "ar" ? "يتكرر حتى تفتح الطلبية" : "Se répète jusqu'à l'ouverture"}
          lang={lang}
        />
        <div className="h-px bg-[#F1F2F4] my-4" />
        <SoundRow
          kind="sd"
          title={lang === "ar" ? "طلب السائق" : "Demande de livreur"}
          hint={lang === "ar" ? "عرض سعر، قبول، وصول، تسليم… (مرة واحدة)" : "Offre, acceptation, arrivée… (une fois)"}
          lang={lang}
        />
      </div>

      <button onClick={logout} className="w-full py-3 rounded-full bg-[#FF0000] text-white font-extrabold">
        {t("logout")}
      </button>
    </div>
  );
}

function SoundRow({ kind, title, hint, lang }: { kind: SoundKind; title: string; hint: string; lang: "ar" | "fr" }) {
  const [cur, setCur] = useState<{ url: string; name: string } | null>(null);
  const [vol, setVol] = useState(1);
  const [msg, setMsg] = useState<string | null>(null);
  const playing = useRef<HTMLAudioElement | null>(null);
  const file = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCur(sounds.get(kind));
    setVol(sounds.volume(kind));
    return () => playing.current?.pause();
  }, [kind]);

  const ar = lang === "ar";
  const pick = async (f?: File) => {
    if (!f) return;
    setMsg(null);
    try {
      const url = await readSoundFile(f);
      if (!sounds.set(kind, url, f.name)) return setMsg(ar ? "لا مساحة كافية في المتصفح — اختر ملفاً أصغر" : "Espace insuffisant — fichier plus petit");
      setCur({ url, name: f.name });
      setMsg(ar ? "تم الحفظ ✅" : "Enregistré ✅");
    } catch (e) {
      const code = (e as Error).message;
      setMsg(
        code === "TOO_BIG"
          ? ar
            ? `الملف كبير (الحد ${Math.round(MAX_SOUND_BYTES / 1e6 * 10) / 10} ميغابايت)`
            : `Fichier trop lourd (max ${Math.round(MAX_SOUND_BYTES / 1e6 * 10) / 10} Mo)`
          : ar
            ? "اختر ملفاً صوتياً"
            : "Choisissez un fichier audio",
      );
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  const test = () => {
    playing.current?.pause();
    if (!cur) return;
    const a = new Audio(cur.url);
    a.volume = vol;
    playing.current = a;
    void a.play();
  };

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-bold">{title}</p>
          <p className="text-xs text-[#8A8F98]">{hint}</p>
        </div>
        <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${cur ? "bg-[#E7F5EA] text-[#1E6B33]" : "bg-[#F1F2F4] text-[#8A8F98]"}`}>
          {cur ? (ar ? "مخصّص" : "Personnalisé") : ar ? "افتراضي" : "Par défaut"}
        </span>
      </div>
      {cur && (
        <p className="text-xs mt-2 truncate" dir="ltr">
          🎵 {cur.name}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => file.current?.click()} className="px-4 py-2 rounded-full bg-[#191a1d] text-white text-sm font-bold">
          {cur ? (ar ? "تغيير الصوت" : "Changer") : ar ? "رفع ملف صوتي" : "Importer un son"}
        </button>
        {cur && (
          <>
            <button type="button" onClick={test} className="px-4 py-2 rounded-full border border-[#191a1d] text-sm font-bold">
              ▶ {ar ? "تجربة" : "Tester"}
            </button>
            <button
              type="button"
              onClick={() => {
                playing.current?.pause();
                sounds.clear(kind);
                setCur(null);
                setMsg(ar ? "عاد الصوت الافتراضي" : "Son par défaut rétabli");
              }}
              className="px-4 py-2 rounded-full text-sm font-bold text-[#FF0000]"
            >
              {ar ? "حذف" : "Supprimer"}
            </button>
          </>
        )}
        <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {cur && (
        <label className="mt-3 flex items-center gap-3 text-xs text-[#8A8F98]">
          🔊
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={vol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVol(v);
              sounds.setVolume(kind, v);
              if (playing.current) playing.current.volume = v;
            }}
            className="flex-1 accent-[#FF0000]"
          />
          {Math.round(vol * 100)}%
        </label>
      )}
      {msg && <p className="mt-2 text-xs font-bold">{msg}</p>}
    </div>
  );
}

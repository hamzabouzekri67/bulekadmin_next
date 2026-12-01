"use client";

import { useShop } from "../ShopContext";

/** حساب المحل في البوابة: البيانات الأساسية وتسجيل الخروج */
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
    <div className="max-w-lg mx-auto bg-white rounded-[26px] border border-[#E6E7EA] p-6">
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
      <button onClick={logout} className="mt-6 w-full py-3 rounded-full bg-[#FF0000] text-white font-extrabold">
        {t("logout")}
      </button>
    </div>
  );
}

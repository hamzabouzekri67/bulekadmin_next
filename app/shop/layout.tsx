"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shopHref, shopPath, shopPost, shopToken } from "@/lib/shopApi";
import { ShopProvider, useShop } from "./ShopContext";
import { ShopAlerts } from "./ShopAlerts";

/**
 * بوابة المحل على الويب (/shop): نسخة ويب من تطبيق Bulek Store — الطلبات، القائمة، طلب سائق.
 * مستقلة عن لوحة الأدمين (توكن المحل، دخول بالبريد). الهوية: أسود + أحمر، Nunito Sans.
 */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  // على store.bulekeats.com يكون مسار المتصفح «/menu» → نوحّده إلى «/shop/menu»
  const pathname = shopPath(usePathname() || "");
  const router = useRouter();
  const isLogin = pathname.startsWith("/shop/login");
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const ok = !!shopToken.get();
    setAuthed(ok);
    if (!ok && !isLogin) router.replace(shopHref("/shop/login"));
  }, [isLogin, router]);

  // العنوان (مع عدّاد الطلبيات الجديدة) يديره ShopAlerts؛ صفحة الدخول هنا
  useEffect(() => {
    if (isLogin) document.title = "Bulek Store";
  }, [isLogin]);

  return (
    <ShopProvider authed={!!authed && !isLogin}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
      <div className="shop-root min-h-screen bg-[#F6F7F8] text-[#191a1d]" style={{ fontFamily: "'Nunito Sans', system-ui, sans-serif" }}>
        {isLogin ? (
          children
        ) : authed ? (
          <ShopAlerts>
            <Chrome>{children}</Chrome>
          </ShopAlerts>
        ) : null}
      </div>
    </ShopProvider>
  );
}

const TABS = [
  { href: "/shop", key: "tab_orders" },
  { href: "/shop/menu", key: "tab_menu" },
  { href: "/shop/delivery", key: "tab_delivery" },
  { href: "/shop/account", key: "tab_account" },
] as const;

function Chrome({ children }: { children: React.ReactNode }) {
  const { me, setMe, t, lang, setLang } = useShop();
  const pathname = shopPath(usePathname() || "");
  const [busy, setBusy] = useState(false);
  // الروابط بعد التركيب (نفس الرسم الأول في الخادم والمتصفح)
  const [href, setHref] = useState<(p: string) => string>(() => (p: string) => p);
  useEffect(() => setHref(() => (p: string) => shopHref(p)), []);

  const toggleOpen = async () => {
    if (!me || busy) return;
    setBusy(true);
    const r = await shopPost<{ isOpen: boolean }>("storeWebOpen", { open: !me.isOpen });
    setBusy(false);
    if (r.result && typeof r.result.isOpen === "boolean") setMe({ ...me, isOpen: r.result.isOpen });
    if (!r.status && r.message) alert(r.message);
  };

  const active = (href: string) => (href === "/shop" ? pathname === "/shop" : pathname.startsWith(href));

  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="sticky top-0 z-30 bg-white border-b border-[#E6E7EA]">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {me?.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={me.image} alt="" className="w-9 h-9 rounded-full object-cover border border-[#E6E7EA]" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#191a1d] text-white grid place-items-center font-black">B</div>
            )}
            <div className="min-w-0">
              <p className="font-extrabold leading-tight truncate">{me?.name ?? "…"}</p>
              <p className="text-[11px] text-[#8A8F98] leading-tight">{t("brand")}</p>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-1 mx-auto">
            {TABS.map((x) => (
              <Link
                key={x.href}
                href={href(x.href)}
                className={`px-4 py-2 rounded-full text-sm font-bold transition ${
                  active(x.href) ? "bg-[#191a1d] text-white" : "text-[#191a1d] hover:bg-[#F1F2F4]"
                }`}
              >
                {t(x.key)}
              </Link>
            ))}
          </nav>
          <div className="ms-auto md:ms-0 flex items-center gap-2">
            <button
              onClick={() => setLang(lang === "ar" ? "fr" : "ar")}
              className="text-xs font-bold px-2.5 py-1.5 rounded-full border border-[#E6E7EA] hover:bg-[#F1F2F4]"
            >
              {lang === "ar" ? "FR" : "ع"}
            </button>
            {me && (
              <button
                onClick={toggleOpen}
                disabled={busy}
                className={`flex items-center gap-2 text-sm font-extrabold px-3 py-1.5 rounded-full transition disabled:opacity-50 ${
                  me.isOpen ? "bg-[#E7F5EA] text-[#1E6B33]" : "bg-[#F1F2F4] text-[#8A8F98]"
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${me.isOpen ? "bg-[#1E8E3E]" : "bg-[#C9CCD1]"}`} />
                {me.isOpen ? t("open") : t("closed")}
              </button>
            )}
          </div>
        </div>
        {/* تبويبات الهاتف */}
        <nav className="md:hidden flex overflow-x-auto gap-1 px-3 pb-2">
          {TABS.map((x) => (
            <Link
              key={x.href}
              href={href(x.href)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold ${active(x.href) ? "bg-[#191a1d] text-white" : "bg-[#F1F2F4]"}`}
            >
              {t(x.key)}
            </Link>
          ))}
        </nav>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-5">{children}</main>
    </div>
  );
}

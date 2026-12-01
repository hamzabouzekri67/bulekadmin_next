"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { SHOP_SOCKET, shopHref, shopPost, shopToken } from "@/lib/shopApi";
import { DICT, ERR, type Lang, type TKey } from "./i18n";

/** بيانات المحل + اللغة + الـ socket المشترك لكل صفحات البوابة */
export interface ShopMe {
  id: string;
  name: string;
  image: string;
  ville: string;
  phone: string;
  isOpen: boolean;
  status: string;
  email: string | null;
  location: number[] | null;
}

interface Ctx {
  me: ShopMe | null;
  setMe: (m: ShopMe) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: TKey) => string;
  err: (code?: string) => string;
  socket: Socket | null;
  logout: () => void;
}

const ShopCtx = createContext<Ctx | null>(null);
export const useShop = () => {
  const c = useContext(ShopCtx);
  if (!c) throw new Error("useShop outside ShopProvider");
  return c;
};

export function ShopProvider({ children, authed }: { children: React.ReactNode; authed: boolean }) {
  const [me, setMe] = useState<ShopMe | null>(null);
  const [lang, setLangState] = useState<Lang>("ar");
  const [socket, setSocket] = useState<Socket | null>(null);
  const started = useRef(false);

  useEffect(() => {
    try {
      const l = localStorage.getItem("shopLang");
      if (l === "fr" || l === "ar") setLangState(l);
    } catch {
      /* لا شيء */
    }
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("shopLang", l);
    } catch {
      /* لا شيء */
    }
  }, []);

  useEffect(() => {
    if (!authed || started.current) return;
    started.current = true;
    shopPost<ShopMe>("storeWebMe").then((r) => {
      if (!r.status || !r.result) return;
      setMe(r.result);
      // الوقت الحقيقي: نفس خادم Socket.IO؛ connectedUser يضم هذا الاتصال لغرفة المحل (user:<id>)
      const s = io(SHOP_SOCKET, {
        transports: ["websocket"],
        auth: { token: shopToken.get() ?? "", app: "store_web" },
      });
      const register = () => s.emit("connectedUser", { userId: r.result!.id });
      s.on("connect", register);
      setSocket(s);
    });
  }, [authed]);

  useEffect(() => () => void socket?.disconnect(), [socket]);

  const logout = useCallback(() => {
    shopToken.clear();
    socket?.disconnect();
    window.location.href = shopHref("/shop/login");
  }, [socket]);

  const value = useMemo<Ctx>(
    () => ({
      me,
      setMe,
      lang,
      setLang,
      t: (k) => DICT[lang][k] ?? k,
      err: (code) => (code && ERR[lang][code]) || DICT[lang].error,
      socket,
      logout,
    }),
    [me, lang, setLang, socket, logout],
  );

  return <ShopCtx.Provider value={value}>{children}</ShopCtx.Provider>;
}

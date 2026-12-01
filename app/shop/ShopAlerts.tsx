"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { shopHref, shopPath, shopPost } from "@/lib/shopApi";
import { useShop } from "./ShopContext";
import { sounds } from "./shopSounds";

/**
 * تنبيهات البوابة في كل الصفحات (ليس صفحة الطلبات فقط):
 *  - طلبية جديدة: رنين متكرر حتى تُفتح + إشعار متصفح + عدّاد في عنوان التبويب
 *  - طلب السائق (storeDeliveryUpdate): عرض / قبول / وصول / استلام / تسليم / لا سائق → نغمة قصيرة + إشعار + شريط
 * الطلبيات الجارية تُجلب كل 10 ث + أحداث المحل الفورية (غرفة user:<storeId>).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- شكل طلبيات الخادم مرن
type Any = Record<string, any>;
const n = (v: unknown) => Number(v) || 0;

interface AlertsCtx {
  orders: Any[];
  loading: boolean;
  reload: () => void;
  fresh: Set<string>;
  markSeen: (id: string) => void;
  unlocked: boolean;
  unlock: () => void;
}
const Ctx = createContext<AlertsCtx | null>(null);
export const useAlerts = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAlerts outside ShopAlerts");
  return c;
};

const SD_TEXT: Record<string, { ar: string; fr: string; icon: string; urgent?: boolean }> = {
  offer: { ar: "عرض سعر جديد من سائق — اختر السائق", fr: "Nouvelle offre d'un livreur", icon: "💬", urgent: true },
  accepted: { ar: "قَبِل سائق طلبك وهو في الطريق إليك", fr: "Un livreur a accepté, il arrive", icon: "🛵" },
  at_store: { ar: "السائق وصل إلى محلك", fr: "Le livreur est au magasin", icon: "📍", urgent: true },
  picked_up: { ar: "استلم السائق الطلبية", fr: "Commande récupérée", icon: "📦" },
  at_customer: { ar: "السائق عند الزبون", fr: "Le livreur est chez le client", icon: "🏠" },
  delivered: { ar: "تم تسليم الطلبية ✅", fr: "Commande livrée ✅", icon: "✅" },
  no_driver: { ar: "لم يُعثر على سائق — ارفع السعر", fr: "Aucun livreur — augmentez le prix", icon: "⚠️", urgent: true },
};

export function ShopAlerts({ children }: { children: React.ReactNode }) {
  const { me, socket, lang, t } = useShop();
  const [orders, setOrders] = useState<Any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [unlocked, setUnlocked] = useState(false);
  const [banner, setBanner] = useState<{ icon: string; text: string; href?: string } | null>(null);
  const known = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── الصوت (WebAudio، بلا ملفات) ──
  const tone = useCallback((notes: number[], gap = 0.2, vol = 0.35) => {
    const c = audio.current;
    if (!c) return;
    notes.forEach((f, i) => {
      const at = c.currentTime + i * gap;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + gap - 0.01);
      o.connect(g).connect(c.destination);
      o.start(at);
      o.stop(at + gap);
    });
  }, []);

  const unlock = useCallback(() => {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      setUnlocked(true);
      try {
        sessionStorage.setItem("shopAlerts", "1");
      } catch {
        /* لا شيء */
      }
      if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
      tone([880], 0.15, 0.2);
    } catch {
      /* لا صوت */
    }
  }, [tone]);

  // المتصفح يمنع الصوت قبل أول تفاعل: أول نقرة في الصفحة تفعّله إن سبق تفعيله في هذه الجلسة
  useEffect(() => {
    let was = false;
    try {
      was = sessionStorage.getItem("shopAlerts") === "1";
    } catch {
      /* لا شيء */
    }
    if (!was) return;
    const once = () => unlock();
    window.addEventListener("pointerdown", once, { once: true });
    window.addEventListener("keydown", once, { once: true });
    return () => {
      window.removeEventListener("pointerdown", once);
      window.removeEventListener("keydown", once);
    };
  }, [unlock]);

  const notify = useCallback(
    (title: string, body: string, href?: string) => {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      if (!document.hidden) return; // في الواجهة: الشريط والصوت يكفيان
      try {
        const x = new Notification(title, { body, icon: me?.image || undefined, tag: href ?? title });
        x.onclick = () => {
          window.focus();
          if (href) window.location.href = shopHref(href);
          x.close();
        };
      } catch {
        /* لا شيء */
      }
    },
    [me?.image],
  );

  const showBanner = useCallback((icon: string, text: string, href?: string) => {
    setBanner({ icon, text, href });
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 7000);
  }, []);

  // ── الطلبيات ──
  const reload = useCallback(async () => {
    const r = await shopPost<Any[]>("storeWebOrders");
    setLoading(false);
    if (!r.status || !Array.isArray(r.result)) return;
    const list = [...r.result].sort((a, b) => n(b.timeOrder ?? Date.parse(b.createdAt)) - n(a.timeOrder ?? Date.parse(a.createdAt)));
    const ids = new Set(list.map((o) => String(o._id)));
    if (known.current) {
      const added = list.filter((o) => !known.current!.has(String(o._id)));
      if (added.length) {
        setFresh((f) => new Set([...f, ...added.map((o) => String(o._id))]));
        const first = added[0];
        const text = `${t("new_order_alert")} #${first.TrackingId ?? ""}`;
        showBanner("🔔", text, "/shop");
        notify(text, (first.listOrder ?? []).map((it: Any) => `${n(it.qentity)}× ${it.title}`).join(" · "));
      }
    }
    known.current = ids;
    setFresh((f) => new Set([...f].filter((id) => ids.has(id))));
    setOrders(list);
  }, [t, notify, showBanner]);

  useEffect(() => {
    if (!me) return;
    reload();
    const id = setInterval(reload, 10_000);
    return () => clearInterval(id);
  }, [me, reload]);

  // ── أحداث فورية ──
  useEffect(() => {
    if (!socket) return;
    const onOrder = () => reload();
    const orderEvents = ["RouterStoreNotfiy", "completed", "driverconfirmation", "returnCompleted", "acceptedOrder"];
    orderEvents.forEach((e) => socket.on(e, onOrder));
    const onSd = (d: Any) => {
      const x = SD_TEXT[String(d?.event)];
      if (!x) return;
      const text = x[lang];
      const custom = sounds.get("sd");
      if (custom) {
        // صوت المحل المخصّص (مرة واحدة)
        const a = new Audio(custom.url);
        a.volume = sounds.volume("sd");
        void a.play().catch(() => tone([784, 1047], 0.16));
      } else tone(x.urgent ? [988, 1319, 988] : [784, 1047], 0.16);
      showBanner(x.icon, text, "/shop/delivery");
      notify(lang === "ar" ? "طلب سائق" : "Livreur", text, "/shop/delivery");
    };
    socket.on("storeDeliveryUpdate", onSd);
    return () => {
      orderEvents.forEach((e) => socket.off(e, onOrder));
      socket.off("storeDeliveryUpdate", onSd);
    };
  }, [socket, reload, lang, tone, showBanner, notify]);

  // ── رنين متكرر ما دامت هناك طلبيات جديدة لم تُفتح ──
  const custom = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const stop = () => {
      if (loop.current) clearInterval(loop.current);
      loop.current = null;
      custom.current?.pause();
      custom.current = null;
    };
    if (fresh.size && unlocked) {
      if (loop.current || custom.current) return;
      const mine = sounds.get("order");
      if (mine) {
        // صوت المحل المخصّص: يتكرر حتى تُفتح الطلبية
        const a = new Audio(mine.url);
        a.loop = true;
        a.volume = sounds.volume("order");
        custom.current = a;
        void a.play().catch(() => {
          custom.current = null;
          tone([880, 1175]);
          loop.current = setInterval(() => tone([880, 1175]), 1600);
        });
      } else {
        tone([880, 1175]);
        loop.current = setInterval(() => tone([880, 1175]), 1600);
      }
    } else stop();
  }, [fresh, unlocked, tone]);
  useEffect(
    () => () => {
      if (loop.current) clearInterval(loop.current);
      custom.current?.pause();
    },
    [],
  );

  // عدّاد في عنوان التبويب
  useEffect(() => {
    document.title = fresh.size ? `(${fresh.size}) 🔔 Bulek Store` : "Bulek Store";
  }, [fresh]);

  const markSeen = useCallback((id: string) => {
    setFresh((f) => {
      if (!f.has(id)) return f;
      const x = new Set(f);
      x.delete(id);
      return x;
    });
  }, []);

  const value = useMemo(() => ({ orders, loading, reload, fresh, markSeen, unlocked, unlock }), [orders, loading, reload, fresh, markSeen, unlocked, unlock]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {!unlocked && me && (
        <button
          onClick={unlock}
          className="fixed bottom-5 end-5 z-[70] px-4 py-3 rounded-full bg-[#FF0000] text-white text-sm font-extrabold shadow-lg animate-pulse"
        >
          🔔 {t("enable_alerts")}
        </button>
      )}
      {banner && (
        <div className="fixed top-20 inset-x-0 z-[70] flex justify-center px-4 pointer-events-none">
          <button
            onClick={() => {
              setBanner(null);
              if (banner.href && shopPath(window.location.pathname) !== banner.href) window.location.href = shopHref(banner.href);
            }}
            className="pointer-events-auto flex items-center gap-3 bg-[#191a1d] text-white rounded-2xl px-5 py-3 shadow-2xl max-w-md animate-[shopPop_.35s_cubic-bezier(.2,1.4,.4,1)]"
          >
            <span className="text-2xl">{banner.icon}</span>
            <span className="font-bold text-sm text-start">{banner.text}</span>
          </button>
        </div>
      )}
      <style>{`@keyframes shopPop{0%{transform:translateY(-16px) scale(.92);opacity:0}100%{transform:none;opacity:1}}`}</style>
    </Ctx.Provider>
  );
}

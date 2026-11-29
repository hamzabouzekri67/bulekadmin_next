"use client";
import {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
} from "react";
import { getFcmToken } from "../components/providers";
import { useRouter } from "next/navigation";
import {
  isMobile,
  isAndroid,
  isIOS,
  isDesktop,
  isTablet,
} from "react-device-detect";
import { Preferences } from "@capacitor/preferences";

export type User = {
  id: string;
  userName: string;
  role: string;
  status: string;
  country: string;
  ville: string;
  notificationsToken: string;
  balance: number;
  currency: string;
  autoAccepted:boolean
  email?: string | null;
  emailVerified?: boolean;
  /** إعدادات الإشعارات (حسابي) */
  notificationPrefs?: Record<string, boolean>;
  /** لغة اللوحة */
  uiLang?: "ar" | "fr";
  /** المناطق الفعّالة (الأساسية + الإضافية/المؤقتة غير المنتهية) — web_backend service/admin_scope.ts */
  regions?: AdminRegion[];
  /** كل المناطق (سوبر أدمين أو صلاحية «كل المناطق») */
  allRegions?: boolean;
  /** أسماء كل المناطق (لمن allRegions) */
  allVilles?: string[];
};

export type AdminRegion = {
  ville: string;
  country: string;
  primary: boolean;
  /** ISO؛ null = دائمة */
  expiresAt: string | null;
};

/** "" = كل المناطق (لمن allRegions فقط) */
export const ALL_REGIONS = "";
const REGION_KEY = "bulek_admin_ville";

// للدوال خارج React (ملفات api/*): المنطقة المختارة حالياً
let currentVilleRef = "";
/** المنطقة المختارة ("" = كل المناطق). يرسلها كل طلب يحتاج منطقة؛ الخادم يتحقق أنها مسموحة */
export const getCurrentVille = () => currentVilleRef;

/** المناطق التي يستطيع الأدمين اختيارها في المحوّل */
export function selectableVilles(u: User | null): string[] {
  if (!u) return [];
  if (u.allRegions) {
    const list = u.allVilles?.length ? u.allVilles : (u.regions ?? []).map((r) => r.ville);
    return [...new Set([u.ville, ...list].filter(Boolean))];
  }
  const list = (u.regions ?? []).map((r) => r.ville);
  return list.length ? list : u.ville ? [u.ville] : [];
}

/** المنطقة المختارة صالحة؟ وإلا: كل المناطق لمن allRegions، أو المنطقة الأساسية */
function validVille(u: User | null, wanted: string | null): string {
  if (!u) return "";
  const list = selectableVilles(u);
  if (wanted === ALL_REGIONS && u.allRegions) return ALL_REGIONS;
  const hit = list.find((v) => v.toLowerCase() === String(wanted ?? "").toLowerCase());
  if (hit) return hit;
  return u.allRegions ? ALL_REGIONS : u.ville;
}

type UserContextType = {
  user: User | null;
  setUser: (user: User | null) => void;
  loading: boolean;
  refreshUser: (silent?: boolean) => Promise<void>;
  logout: () => Promise<void>; // إضافة دالة logout للنوع
  /** المنطقة التي تعمل عليها اللوحة الآن ("" = كل المناطق) — يرسلها كل طلب، والخادم يتحقق منها */
  currentVille: string;
  setCurrentVille: (ville: string) => void;
};

const UserContext = createContext<UserContextType | undefined>(undefined);

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const LOGIN_CHECK = process.env.NEXT_PUBLIC_LOGIN_CHECK;
const LOGOUT_API = "/auth/logout"; 

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentVille, setVilleState] = useState<string>("");
  const router = useRouter();

  // عند كل تحديث للحساب (كل دقيقتين): المنطقة المختارة ما زالت مسموحة؟ (منطقة مؤقتة انتهت → الأساسية)
  useEffect(() => {
    if (!user) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(REGION_KEY);
    } catch {}
    setVilleState((cur) => {
      const v = validVille(user, saved ?? cur ?? null);
      currentVilleRef = v;
      return v;
    });
  }, [user]);

  const setCurrentVille = (ville: string) => {
    const v = validVille(user, ville);
    try {
      localStorage.setItem(REGION_KEY, v);
    } catch {}
    currentVilleRef = v;
    setVilleState(v);
  };

  /** silent: فحص دوري في الخلفية (بلا شاشة تحميل، ولا يمسح المستخدم عند انقطاع الشبكة) */
  const refreshUser = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const url = `${API_URL}${LOGIN_CHECK}`;
      const { value: token } = await Preferences.get({ key: "token" });
      const tokenFcm = await getFcmToken();

      let deviceType = "web"; 

      if (isMobile || isTablet) {
        if (isAndroid) {
          deviceType = "android";
        } else if (isIOS) {
          deviceType = "ios";
        }
      } else if (isDesktop) {
        deviceType = "web"; 
      }

     
      

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
       // credentials: "include",
        body: JSON.stringify({ tokenFcm: tokenFcm, deviceType: deviceType }),
      });

       console.log("test",res);

      if (res.ok) {
        const data = await res.json();

        console.log(data);
        if (!data.status) {
          // حساب موقوف أو توكن ملغى (تغيير كلمة السر / الإيقاف) → خروج فوري
          if (data.code === "ACCOUNT_SUSPENDED" || data.message === "Invalid Token" || data.message === "Unauthorized") {
            await Preferences.remove({ key: "token" });
            window.location.href = "/login";
          }
          setUser(null);

          return;
        }
        // المنطقة جاهزة قبل أول طلب للصفحات (تأثيرات الأبناء تعمل قبل تأثير هذا المزوّد)
        try {
          currentVilleRef = validVille(data.result, localStorage.getItem(REGION_KEY));
        } catch {
          currentVilleRef = validVille(data.result, null);
        }
        setUser(data.result);
      } else {
        if (!silent) setUser(null);
       // localStorage.removeItem("token");
       // router.replace("/login");
        //  window.location.href = "/login";
      }
    } catch (err) {
      console.log(err);

      if (!silent) setUser(null);
    } finally {
      setLoading(false);
    }
  };

  // --- دالة تسجيل الخروج الجديدة ---
  const logout = async () => {
    try {
      // 1. طلب الـ API لمسح الكوكيز من السيرفر
      await fetch(`${API_URL}${LOGOUT_API}`, {
        method: "POST",
        credentials: "include",
      });
    } catch (error) {
      console.error("Logout request failed", error);
    } finally {
      // 2. مسح بيانات المستخدم من الـ State محلياً مهما كانت النتيجة
      setUser(null);
      // 3. توجيه المستخدم لصفحة تسجيل الدخول
      router.push("/login");
    }
  };

  useEffect(() => {
    refreshUser();
    // إعادة الفحص كل دقيقتين: الأدمين الموقوف يُطرد حتى لو بقيت الصفحة مفتوحة
    const t = setInterval(async () => {
      const { value } = await Preferences.get({ key: "token" });
      if (value) refreshUser(true);
    }, 120_000);
    return () => clearInterval(t);
  }, []);

  return (
    <UserContext.Provider
      value={{ user, setUser, loading, refreshUser, logout, currentVille, setCurrentVille }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) throw new Error("useUser must be used within UserProvider");
  return context;
};

/** المنطقة الحالية + المحوّل */
export const useRegion = () => {
  const { user, currentVille, setCurrentVille } = useUser();
  return {
    currentVille,
    setCurrentVille,
    villes: selectableVilles(user),
    regions: user?.regions ?? [],
    allRegions: !!user?.allRegions,
  };
};

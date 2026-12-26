"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useUser } from "../../context/UserContext";
import RegionSwitcher from "./RegionSwitcher";
import { useI18n } from "../../context/I18nContext";
import { useRouter } from "next/navigation";
import { usePathname } from "next/navigation";
import { Preferences } from "@capacitor/preferences";
import {
  Stamp,
  Menu,
  List,
  Users,
  Home,
  Bell,
  LogOut,
  ShieldCheck,
  X,
  CreditCard,
  Sparkles,
  Percent,
  History,
  Phone,
  TicketPercent,
  Tag,
  GraduationCap,
  ShoppingBasket,
  Wallet,
  Megaphone,
  ImagePlus,
  Banknote,
  HandCoins,
  Landmark,
  Gift,
  Zap,
  Trophy,
  Radar,
  Smartphone,
  FileSpreadsheet,
  SlidersHorizontal,
  Package,
  ShieldAlert,
  UserCircle2,
  UserX,
  TrendingUp,
  MessageSquareWarning,
  Bot,
} from "lucide-react";

export default function AppBar() {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { user } = useUser();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  // الحصول على عنوان الصفحة الحالية للـ App Bar
  const getPageTitle = () => {
    if (!pathname) return "Dashboard";
    const parts = pathname.split("/");
    const lastPart = parts[parts.length - 1];
    return lastPart.charAt(0).toUpperCase() + lastPart.slice(1);
  };

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { value: token } = await Preferences.get({ key: "token" });
        if (!token) {
          await handleLogout();
        }
      } catch (error) {
        console.error("Error checking auth:", error);
        await handleLogout();
      }
    };

    checkAuth();
    setMounted(true);

    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) setOpen(true);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [pathname, router]);

  const handleLogout = async () => {
    try {
      await Preferences.remove({ key: "token" });
      localStorage.clear();
      router.replace("/login");
      window.location.reload();
    } catch (error) {
      console.error("Error during logout:", error);
    }
  };

  if (!mounted) return null;

  type NavLink = {
    href: string;
    label: string;
    icon: React.ReactNode;
    roles: string[];
  };

  const ALL_LINKS: NavLink[] = [
    {
      href: "/dashboard/account",
      label: t("nav.account"),
      icon: <UserCircle2 size={20} />,
      roles: ["admin", "super_admin", "store_owner"],
    },
    {
      href: "/dashboard/admin-accounts",
      label: t("nav.adminAccounts"),
      icon: <ShieldCheck size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/user-suspension",
      label: t("nav.userSuspension"),
      icon: <UserX size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/orders",
      label: t("nav.orders"),
      icon: <List size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/orders/history",
      label: t("nav.history"),
      icon: <History size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/held-orders",
      label: t("nav.heldOrders"),
      icon: <ShieldAlert size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/drivers",
      label: t("nav.drivers"),
      icon: <Users size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/storelist",
      label: t("nav.stores"),
      icon: <Home size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/menu-import",
      label: t("nav.menuImport"),
      icon: <FileSpreadsheet size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/offers",
      label: t("nav.offers"),
      icon: <Percent size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/contacts",
      label: t("nav.contacts"),
      icon: <Phone size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/featured",
      label: t("nav.featured"),
      icon: <Sparkles size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/notifications",
      label: t("nav.notifications"),
      icon: <Bell size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/admins",
      label: t("nav.admins"),
      icon: <ShieldCheck size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/promo",
      label: t("nav.promo"),
      icon: <TicketPercent size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/tags",
      label: t("nav.tags"),
      icon: <Tag size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/courses",
      label: t("nav.courses"),
      icon: <GraduationCap size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/grocery-collections",
      label: t("nav.grocery"),
      icon: <ShoppingBasket size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/banners",
      label: t("nav.banners"),
      icon: <ShoppingBasket size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/flash-deals",
      label: t("nav.flashDeals"),
      icon: <Zap size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/home-ads",
      label: t("nav.homeAds"),
      icon: <Megaphone size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/ad-covers",
      label: t("nav.adCovers"),
      icon: <ImagePlus size={20} />,
      roles: ["super_admin", "admin"],
    },
    {
      href: "/dashboard/cashback",
      label: t("nav.cashback"),
      icon: <HandCoins size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/app-offers",
      label: t("nav.appOffers"),
      icon: <Gift size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/stamp-cards",
      label: t("nav.stampCards"),
      icon: <Stamp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/store-owners",
      label: t("nav.storeOwners"),
      icon: <Landmark size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/referral",
      label: t("nav.referral"),
      icon: <Gift size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/page-bot",
      label: t("nav.pageBot"),
      icon: <Bot size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/driver-bonus",
      label: t("nav.driverBonus"),
      icon: <Zap size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/driver-rewards",
      label: t("nav.driverRewards"),
      icon: <Trophy size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/app-versions",
      label: t("nav.appVersions"),
      icon: <Smartphone size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/region-settings",
      label: t("nav.regionSettings"),
      icon: <SlidersHorizontal size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/colis-regions",
      label: t("nav.colisRegions"),
      icon: <Package size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/influencers",
      label: t("nav.influencers"),
      icon: <TrendingUp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/cart-interests",
      label: t("nav.cartInterests"),
      icon: <TrendingUp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/ad-report",
      label: t("nav.adReport"),
      icon: <TrendingUp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/driver-request-stats",
      label: t("nav.driverRequestStats"),
      icon: <Package size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/pnl",
      label: t("nav.pnl"),
      icon: <TrendingUp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/business-report",
      label: t("nav.businessReport"),
      icon: <TrendingUp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/goals",
      label: t("nav.goals"),
      icon: <TrendingUp size={20} />,
      roles: ["super_admin"],
    },
    {
      href: "/dashboard/store-deliveries",
      label: t("nav.storeDeliveries"),
      icon: <Package size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/complaints",
      label: t("nav.complaints"),
      icon: <MessageSquareWarning size={20} />,
      roles: ["admin", "super_admin"],
    },
    {
      href: "/dashboard/store-radius",
      label: t("nav.storeRadius"),
      icon: <Radar size={20} />,
      roles: ["super_admin"],
    },

    // ===== صاحب المتجر (store_owner) =====
    {
      href: "/dashboard/store-owner/recharge",
      label: t("nav.recharge"),
      icon: <Wallet size={20} />,
      roles: ["store_owner"],
    },
    {
      href: "/dashboard/store-owner/cashout",
      label: t("nav.cashout"),
      icon: <Banknote size={20} />,
      roles: ["store_owner"],
    },
    {
      href: "/dashboard/store-owner/history",
      label: t("nav.myHistory"),
      icon: <History size={20} />,
      roles: ["store_owner"],
    },
    // {
    //   href: "/dashboard/store-owner/offers",
    //   label: "Mes offres",
    //   icon: <Percent size={20} />,
    //   roles: ["store_owner"],
    // },
  ];

  const links = ALL_LINKS.filter(
    (link) => user?.role && link.roles.includes(user.role),
  );

  return (
    <>
      {/* 1. الشريط العلوي (AppBar) */}
      <header className="ios-header bg-white border-b border-gray-100 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          {/* زر فتح القائمة على الموبايل */}
          <button
            onClick={() => setOpen(true)}
            className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-all active:scale-95 md:hidden"
          >
            <Menu size={20} />
          </button>

          <h1 className="text-base md:text-lg font-black text-gray-800 tracking-wide">
            {getPageTitle()}
          </h1>
        </div>
      </header>

      {/* 2. القائمة الجانبية (Drawer Code مدمج هنا) */}
      <aside
        className={`
          fixed top-0 left-0 h-screen w-64 z-50
          bg-[#e91818] text-white
          transition-transform duration-300 ease-in-out flex flex-col shadow-2xl
          ${open ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Header */}
        <div className="p-6 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center shadow-sm">
              <span className="text-[#e91818] font-black text-xl italic">
                B
              </span>
            </div>
            <span className="text-xl font-bold tracking-tight">BULEK EATS</span>
          </div>
          {isMobile && (
            <button
              onClick={() => setOpen(false)}
              className="text-red-100 hover:text-white"
            >
              <X size={24} />
            </button>
          )}
        </div>

        {/* User Card */}
        <div className="px-4 py-6">
          <div className="bg-white/10 rounded-2xl p-4 border border-white/10">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-white flex items-center justify-center text-[#e91818] font-black text-xl">
                {user?.userName?.charAt(0).toUpperCase() || "U"}
              </div>
              <div className="overflow-hidden">
                <p className="text-sm font-bold truncate">
                  {user?.userName?.split("@")[0] || "User"}
                </p>
                <p className="text-[10px] text-red-200 font-medium uppercase tracking-wider">
                  {user?.role?.replace("_", " ") || "Role"}
                </p>
              </div>
            </div>

            {/* Solde Card */}
            {(user?.role === "admin" ||
              user?.role === "super_admin" ||
              user?.role === "store_owner") && (
              <div className="bg-black/10 rounded-xl p-3 flex items-center justify-between border border-white/5">
                <div className="flex items-center gap-2">
                  <CreditCard size={14} className="text-red-200" />
                  <span className="text-[11px] font-medium text-red-100">
                    {t("nav.balance")}
                  </span>
                </div>
                <div className="text-right">
                  {user?.role === "super_admin" ? (
                    <span className="text-[12px] font-black text-white uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-md">
                      Unlimited
                    </span>
                  ) : (
                    <span className="text-sm font-black text-white">
                      {user?.balance || "0.00"}{" "}
                      <span className="text-[10px] font-normal text-red-100">
                        DZD
                      </span>
                    </span>
                  )}
                </div>
              </div>
            )}
            {/* المنطقة المختارة (لمن له أكثر من منطقة) */}
            <RegionSwitcher />
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 mt-2 space-y-1 overflow-y-auto">
          <p className="px-4 text-[10px] font-bold text-red-200/50 uppercase tracking-[0.2em] mb-3">
            {t("nav.menu")}
          </p>
          {links.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => isMobile && setOpen(false)}
                className={`
                  flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group
                  ${
                    isActive
                      ? "bg-white text-[#e91818] font-bold shadow-lg"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }
                `}
              >
                <span
                  className={`${
                    isActive
                      ? "text-[#e91818]"
                      : "text-red-200 group-hover:scale-110 transition-transform"
                  }`}
                >
                  {link.icon}
                </span>
                <span className="text-sm font-medium">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Logout Button */}
        <div className="p-4 border-t border-white/5">
          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-3 w-full px-4 py-3 text-white/70 hover:text-white hover:bg-white/5 rounded-xl transition-all font-bold text-sm active:scale-95"
          >
            <LogOut size={18} />
            <span>{t("nav.logout")}</span>
          </button>
        </div>
      </aside>

      {/* Backdrop خلفية مظلمة عند فتح القائمة على الموبايل */}
      {isMobile && open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40"
        />
      )}
    </>
  );
}
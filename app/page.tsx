"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Preferences } from '@capacitor/preferences';
import StoreHostSwitch from "./shop/StoreHostSwitch";
import ShopOrders from "./shop/page";

function Home() {
  const router = useRouter();

  useEffect(() => {
    const checkAuth = async () => {
      // الحصول على التوكن من Capacitor Preferences
      const { value: token } = await Preferences.get({ key: 'token' });

      if (token) {
        router.replace("/dashboard");
      } else { 
        router.replace("/login");
      }
    };

    checkAuth();
  }, [router]);

  return null; // أو شاشة تحميل
}

// store.bulekeats.com/ → طلبات البوابة؛ غير ذلك → توجيه الأدمين كما كان
export default function Page() {
  return (
    <StoreHostSwitch shop={<ShopOrders />}>
      <Home />
    </StoreHostSwitch>
  );
}

"use client";

import { useEffect, useState } from "react";
import { isStoreHost } from "@/lib/shopApi";
import ShopLayout from "./layout";

/**
 * على store.bulekeats.com: «/» و«/login» ملفات موجودة للوحة الأدمين (index.html / login.html)،
 * وVercel يقدّم الملف قبل قواعد rewrites في vercel.json — فتعرض هاتان الصفحتان البوابة بنفسيهما.
 * لا شيء يُرسم قبل معرفة النطاق (لا وميض لصفحة الأدمين ولا تحويل الأدمين).
 */
export default function StoreHostSwitch({ shop, children }: { shop: React.ReactNode; children: React.ReactNode }) {
  const [store, setStore] = useState<boolean | null>(null);
  useEffect(() => setStore(isStoreHost()), []);
  if (store === null) return null;
  return store ? <ShopLayout>{shop}</ShopLayout> : <>{children}</>;
}

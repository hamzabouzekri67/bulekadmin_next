import { CartItem } from "@/app/context/CategoryContext";
import { Order } from "@/app/types/Orders";
import { Preferences } from "@capacitor/preferences";
import { useRouter } from "next/navigation";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const UPDATE_ORDER = process.env.NEXT_PUBLIC_UPDATE_ORDER;
const UPLOAD_PRODUCTS = process.env.NEXT_PUBLIC_UPLOAD_PRODUCTS;
const UPDATE_STATUS_PRODUCTS = process.env.NEXT_PUBLIC_UPDATE_STATUS_PRODUCTS;
/** رسائل السيرفر (web_backend updateOrder) */
export const UPDATE_ORDER_ERRORS: Record<string, string> = {
  order_completed_use_correction: "الطلبية مكمّلة: ما تتبدّلش هنا. صحّحها بـ «تصحيح الطلبية» (order_correction).",
  order_not_editable: "الطلبية ملغية ولا ما تتبدّلش.",
  order_changed_retry: "الطلبية تبدّلت في نفس الوقت (سائق ولا أدمن آخر). عاود حلّها وجرّب.",
  APP_OFFER_MIN: "المجموع الجديد تحت الحد الأدنى تاع عرض التطبيق.",
  STAMP_MORE_THAN_FOOD: "جائزة الطوابع أكبر من الماكلة الجديدة.",
  WALLET_MORE_THAN_TOTAL: "الزبون خلّص من المحفظة أكثر من المجموع الجديد.",
  not_food_order: "هذي ماشي طلبية ماكلة.",
  empty_list: "القائمة فارغة.",
  preview_not_supported: "السيرفر ما يعرفش المعاينة: حدّث web_backend قبل.",
};

export type EditMoney = {
  totalOrderPrice: number;
  grandTotal: number;
  cashToCollect: number;
  restaurantNetAmount: number;
  totalFeePlatform: number;
  appOfferDiscount: number;
  stampDiscount: number;
  referralDeliveryDiscount: number;
  walletUsed: number;
  diffPromoCode: number;
  discountAmount: number;
  diffDiscounted: number;
};
export type AppOfferChoice = "keep" | "drop";
export type EditPreview = {
  ok: boolean;
  code?: string;
  message?: string;
  before?: EditMoney;
  after?: EditMoney;
  warnings?: string[];
  /** APP_OFFER_MIN: المبلغ تاع كل خيار */
  choices?: Record<AppOfferChoice, { after: EditMoney; conflict: string | null }>;
};

/** تنبيهات المعاينة */
export const UPDATE_ORDER_WARNINGS: Record<string, string> = {
  PROMO_BELOW_MIN: "⚠️ الماكلة طاحت تحت الحد تاع الكود: الكود ما يعطي حتى تخفيض.",
  REFERRAL_CAPPED: "⚠️ كوبون الدعوة نقص (التوصيل ولى أقل).",
  APP_OFFER_KEPT_BELOW_MIN: "العرض بقى بالحساب الجديد (تحت الحد تاعو).",
  APP_OFFER_DROPPED: "العرض تنحّى.",
  APP_OFFER_MISSING_KEPT: "⚠️ العرض تمسح: خلّينا نفس المبلغ القديم.",
};

async function postUpdate(orderId: unknown, cartItems: CartItem[], preview: boolean, appOfferChoice?: AppOfferChoice | null) {
  const { value: token } = await Preferences.get({ key: "token" });
  // المعاينة في مسار وحدو: سيرفر قديم يرجع 404 وما يبدّل والو
  const res = await fetch(`${API_URL}${UPDATE_ORDER}${preview ? "/preview" : ""}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    credentials: "include",
    // العمولة، الرسوم، التوصيل والبرومو يقراهم السيرفر من الطلبية نفسها
    body: JSON.stringify({ orderId, listorder: cartItems, appOfferChoice: appOfferChoice ?? null }),
  });
  if (res.status === 404) return { status: false, message: "preview_not_supported" };
  return res.ok ? res.json() : null;
}

/** يحسب السيرفر القديم والجديد بلا ما يسجّل */
export async function previewUpdateOrder(
  order: Order | null,
  cartItems: CartItem[],
  appOfferChoice?: AppOfferChoice | null,
): Promise<EditPreview> {
  try {
    const data = await postUpdate(order?._id, cartItems, true, appOfferChoice);
    if (!data) return { ok: false, message: "ما وصلناش للسيرفر" };
    const r = data.result ?? {};
    // سيرفر قديم بلا preview كان يسجّل التبديل: نوقفو إذا ما رجعش preview
    if (data.status !== false && r.preview !== true)
      return { ok: false, message: "السيرفر ما يعرفش المعاينة: حدّث web_backend قبل." };
    if (data.status === false)
      return {
        ok: false,
        code: data.message,
        message: UPDATE_ORDER_ERRORS[data.message] ?? data.message,
        before: r.before,
        after: r.after,
        warnings: r.warnings,
        choices: r.choices,
      };
    return { ok: true, before: r.before, after: r.after, warnings: r.warnings };
  } catch {
    return { ok: false, message: "ما وصلناش للسيرفر" };
  }
}

interface UpdateOrderProps {
  order: Order | null;
  cartItems: CartItem[];
  router: ReturnType<typeof useRouter>;
  appOfferChoice?: AppOfferChoice | null;
}
export async function UpdateOrder({
  order,
  cartItems,
  router,
  appOfferChoice,
}: UpdateOrderProps) {
  try {
    const data = await postUpdate(order?._id, cartItems, false, appOfferChoice);
    if (data) {
      if (data?.status === false) {
        alert(UPDATE_ORDER_ERRORS[data.message] ?? (data.message || "ما تبدّلتش الطلبية"));
        return;
      }
      {
        if (order?.status == "prepare") {
          router.replace(`/dashboard/orders/details?id=${order._id}`);
        } else {
          router.replace("/dashboard/orders/handlerOrders");
        }
      }
    }
  } catch (error) {
    //console.log(error);
  }
}

export async function updateProducts(formData: FormData) {
  try {
    const url = `${API_URL}${UPLOAD_PRODUCTS}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      // credentials: "include",
      body: formData,
    });

    if (res.ok) {
      const data = await res.json();

      return data;
    }
  } catch (error) {
    console.log(error);
  }
}

export async function updateStatusProducts(_id: string, nextStatus: string) {
  try {
    const url = `${API_URL}${UPDATE_STATUS_PRODUCTS}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
      body: JSON.stringify({
        productId: _id,
        nextStatus: nextStatus,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return data;
    }
  } catch (error) {
    console.log(error);
  }
}

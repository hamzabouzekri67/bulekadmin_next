import { Preferences } from "@capacitor/preferences";
import { useRouter } from "next/navigation";

const GET_STORE_DOC = process.env.NEXT_PUBLIC_GET_STORE_DOC;
const API_URL = process.env.NEXT_PUBLIC_API_URL;
const SAVE_STORE_DOC = process.env.NEXT_PUBLIC_SAVE_STORE_DOC;

export async function getDocStore(selectedRestaurantId: string) {
  const url = `${API_URL}${GET_STORE_DOC}/${selectedRestaurantId}`;
  const { value: token } = await Preferences.get({ key: "token" });

  const res = await fetch(url, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    credentials: "include",
  });
  if (res.ok) {
    const detailes = await res.json();

  //  console.log(detailes);

    if (detailes.status) {
      return detailes.result;
    } else {
      alert("verify connections");
    }
  }
}

export async function saveDocStore(
  selectedRestaurantId: string,

  payload: {
    deliverySettings: {
      hasFreeDeliveryThreshold: boolean;
      freeDeliveryMinAmount: number;
      maxFreeDeliveryDistance: number;
      sponsoredBy: { restaurantShare: number; platformShare: number };
      offersCountTowardFreeDelivery?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
    };
    discountSettings: {
      hasOrderDiscount: boolean;
      minAmountForDiscount: number;
      discountType: string;
      discountValue: number;
      sponsoredBy: { restaurantShare: number; platformShare: number };
      offersCountTowardDiscount?: boolean;
      maxDiscountAmount?: number;
      startsAt?: string | null;
      endsAt?: string | null;
    };
  },
) {
  const url = `${API_URL}${SAVE_STORE_DOC}/${selectedRestaurantId}/offers`;
  const { value: token } = await Preferences.get({ key: "token" });

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    //  credentials: "include",
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    const detailes = await res.json();

    if (detailes.status) {
      return detailes.result;
    } else if (detailes.message === "INVALID_OFFER_DATES") {
      alert("تواريخ العرض غير صالحة: النهاية في المستقبل (سنة كحد أقصى) والبداية قبلها");
    } else {
      alert("verify connections");
    }
  }
}

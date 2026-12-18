import { Category, Order } from "@/app/types/Orders";
import { Preferences } from "@capacitor/preferences";
import { ParamValue } from "next/dist/server/request/params";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const FETCH_MENU_STORE = process.env.NEXT_PUBLIC_FETCH_MENU_STORE;
const ADD_CATG = process.env.NEXT_PUBLIC_ADD_CATG;
const UPDATE_CATG = process.env.NEXT_PUBLIC_UPDATE_CATG;
const DELETED_CATG = process.env.NEXT_PUBLIC_DELETED_CATG;
const CHECK_STATUS_STORE = process.env.NEXT_PUBLIC_CHECK_STATUS_STORE;
const COMPELETED_STORE_PROFILE =
  process.env.NEXT_PUBLIC_COMPELETED_STORE_PROFILE;

const GET_TAGS = process.env.NEXT_PUBLIC_GET_TAGS;

const SORTY_CATG = process.env.NEXT_PUBLIC_SORTY_CATG;
const SORT_STORE_PRODUCTS =
  process.env.NEXT_PUBLIC_SORT_STORE_PRODUCTS || "/dash/sortStoreProducts";

const MOVE_PRODUCT_CATG =
  process.env.NEXT_PUBLIC_MOVE_PRODUCT_CATG;

export async function checkStatusStore(id: string | string[]) {
  try {
    const url = `${API_URL}${CHECK_STATUS_STORE}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
      body: JSON.stringify({
        id: id,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function compeletedProfileStore(dataToSend: FormData) {
  try {
    console.log(dataToSend);

    const url = `${API_URL}${COMPELETED_STORE_PROFILE}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      // headers: { "Content-Type": "application/json" },
      //credentials: "include",
      body: dataToSend,
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function GetProducts(
  storeId: string,
  setCategory: (val: Category[]) => void,
  orderId: string | null,
  setOrder: (val: Order | null) => void,
) {
  try {
    const url = `${API_URL}${FETCH_MENU_STORE}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      // credentials: "include",
      body: JSON.stringify({ storeId: storeId, orderId: orderId }),
    });

    if (res.ok) {
      const data = await res.json();

      if (data.result.products.category) {
        setCategory(data.result.products.category);
      }
      if (data.result.order) {
        setOrder(data.result.order);
      }

      return !!data.result;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function addCatg(
  id: ParamValue,
  newCategoryName: string,
  isOffer: boolean,
) {
  try {
    const url = `${API_URL}${ADD_CATG}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
      body: JSON.stringify({
        id: id,
        newCategoryName: newCategoryName,
        isOffer: isOffer,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function updateCatg(
  id: ParamValue,
  editingCategoryId: string,
  isActive: boolean,
  newCategoryName: string,
  isOffer: boolean,
) {
  try {
    const url = `${API_URL}${UPDATE_CATG}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
      body: JSON.stringify({
        id: id,
        ctgId: editingCategoryId,
        status: isActive ? "public" : "pause",
        newCategoryName: newCategoryName,
        isOffer: isOffer,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function deleteCatg(editingCategoryId: string) {
  try {
    const url = `${API_URL}${DELETED_CATG}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
      body: JSON.stringify({
        ctgId: editingCategoryId,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function getTags() {
  try {
    const url = `${API_URL}${GET_TAGS}`;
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
      const data = await res.json();
      return data;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function sortStoreProducts(
  storeId: string,
  categoryId: string,
  ids: string[],
) {
  const url = `${API_URL}${SORT_STORE_PRODUCTS}`;
  const { value: token } = await Preferences.get({ key: "token" });
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ storeId, categoryId, ids }),
  });
  return (await response.json()) as { status?: boolean; message?: string };
}

export async function moveProductToCategory(
  storeId: string,
  productId: string,
  fromCategoryId: string,
  toCategoryId: string,
) {
  try {
    const url = `${API_URL}${MOVE_PRODUCT_CATG}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        storeId,
        productId,
        fromCategoryId,
        toCategoryId,
      }),
    });

    return (await res.json()) as { status?: boolean; message?: string };
  } catch (error) {
    console.error("Error moving product:", error);
    return { status: false, message: "تعذر الاتصال بالخادم" };
  }
}

// مثال داخل ملف GetProducts.ts
export async function updateCategoriesOrder(
  storeId: string,
  categoryIds: string[],
) {
  try {
    const url = `${API_URL}${SORTY_CATG}`;
    const { value: token } = await Preferences.get({ key: "token" });

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ categoryIds, storeId }),
    });

    if (!response.ok) throw new Error("فشل تحديث الترتيب");
    return await response.json();
  } catch (error) {
    console.error("Error updating categories order:", error);
    throw error;
  }
}

const SET_CATEGORY_DAYS =
  process.env.NEXT_PUBLIC_SET_CATEGORY_DAYS || "/dash/setCategoryDays";

/** أيام البيع لفئة كاملة (محلات «Programmée»). */
export async function setCategoryDays(storeId: string, categoryId: string, days: number[], from = "", to = "") {
  try {
    const { value: token } = await Preferences.get({ key: "token" });
    const res = await fetch(`${API_URL}${SET_CATEGORY_DAYS}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ storeId, categoryId, days, from, to }),
    });
    return (await res.json()) as { status?: boolean; message?: string; result?: { count: number } };
  } catch {
    return { status: false, message: "تعذر الاتصال بالخادم" };
  }
}

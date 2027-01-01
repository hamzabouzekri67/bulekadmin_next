import { CartItem, useCategories } from "@/app/context/CategoryContext";
import {
  Category,
  Order,
  Product,
  SuplementChoice,
  Supplement,
  SupplementItem,
} from "@/app/types/Orders";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  UpdateOrder,
  previewUpdateOrder,
  EditPreview,
  EditMoney,
  AppOfferChoice,
  UPDATE_ORDER_WARNINGS,
} from "./api/UpdateOrder";
import { useRouter } from "next/navigation";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

interface QuantitySelectorProps {
  order: Order | null;
  product: Product;
  cartItems: CartItem[];
  openedProductId: string | null;
  setOpenedProductId: (id: string | null) => void;
  category: Category;
}

export function QuantitySelector({
  order,
  product,
  cartItems,
  setOpenedProductId,
  openedProductId,
  category,
}: QuantitySelectorProps) {
  const { updateCart } = useCategories();

  const listProducts = cartItems?.find(
    (item) => item.idproducts === product._id,
  );
  const initialQuantity = listProducts ? listProducts.qentity || 0 : 0;

  const menuRef = useRef<HTMLDivElement>(null);
  const isOpen = openedProductId === product._id;

  const [supplementQty, setSupplementQty] = useState<Record<string, number>>(
    {},
  );
  const hasInitRef = useRef<Record<string, boolean>>({});
  const [isRequis, setIsRequis] = useState(false);
  const [defaultSupplementQty, setDefaultSupplementQty] = useState<
    Record<string, number>
  >({});
  const [defaultQuantity, setDefaultQuantity] = useState(0);
  const [defaultChooseList, setDefaultChooseList] = useState<SuplementChoice[]>(
    [],
  );
  const [chooseList, setChooseList] = useState<SuplementChoice[]>([]);
  const [showTotal, setshowTotal] = useState<number>(0);
  const [quantity, setQuantity] = useState(0);

  // 1. قفل التمرير الخلفي لمنع تداخل القوائم على الهاتف
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // 2. تحديث الحالات الأساسية عند مزامنة السلة أو فتح الـ Bottom Sheet
  useEffect(() => {
    setQuantity(initialQuantity);

    let currentChooseList: SuplementChoice[] = [];
    if (listProducts?.listSuplement) {
      currentChooseList = JSON.parse(
        JSON.stringify(listProducts.listSuplement),
      );
    }
    setChooseList(currentChooseList);

    const supplementsPrice = currentChooseList.reduce(
      (sum, sup) => sum + Number(sup.price) * (sup.qty || 0),
      0,
    );
    setshowTotal(product.total * initialQuantity + supplementsPrice);
  }, [initialQuantity, listProducts, product.total]);

  // 3. معالجة فتح القائمة وحفظ النسخة الاحتياطية (Backup)
  useEffect(() => {
    if (isOpen) {
      console.log("supplementQty", supplementQty);

      setDefaultSupplementQty({ ...supplementQty });
      setDefaultQuantity(quantity);
      setDefaultChooseList(JSON.parse(JSON.stringify(chooseList)));

      const hasRequis = product.supplements.some(
        (element) => element.chose === "requis",
      );
      if (!hasRequis && quantity > 0) {
        setIsRequis(true);
      } else {
        const totalRequisQty = chooseList
          .filter((s) => s.status === "requis")
          .reduce((sum, s) => sum + (s.qty || 0), 0);
        setIsRequis(totalRequisQty === quantity && quantity > 0);
      }
    }
  }, [isOpen]);

  // 4. جلب الإضافات من الطلب الأصلي القديم (مرة واحدة فقط عند التأسيس)

  // دالة واحدة شاملة لفتح القائمة وجلب البيانات (سواء من السلة أو من الطلب القديم)
  useEffect(() => {
    if (isOpen) {
      const currentQty = initialQuantity;
      setQuantity(currentQty);

      let currentChooseList: SuplementChoice[] = [];

      // 1. محاولة الجلب من السلة أولاً
      if (
        listProducts?.listSuplement &&
        listProducts.listSuplement.length > 0
      ) {
        currentChooseList = JSON.parse(
          JSON.stringify(listProducts.listSuplement),
        );
      }
      // 2. إذا لمط تكن في السلة، نحاول جلبها من الطلب القديم (order) حصراً لهذا المنتج
      else if (order && order.listOrder && Array.isArray(order.listOrder)) {
        for (const orderItem of order.listOrder) {
          if (orderItem.idproducts === product._id && orderItem.listSuplement) {
            currentChooseList = JSON.parse(
              JSON.stringify(orderItem.listSuplement),
            );
            break;
          }
        }
      }

      setChooseList(currentChooseList);

      // بناء خريطة الكميات الخاصة بهذا المنتج فقط دون سواه
      const qtyInit: Record<string, number> = {};
      product.supplements.forEach((sup) => {
        sup.data.forEach((item: SupplementItem) => {
          let foundQty = 0;
          const matched = currentChooseList.find(
            (c) =>
              String(c._id) === String(item._id) ||
              String(c.id) === String(item.id),
          );
          if (matched) {
            foundQty = matched.qty || 0;
          }
          // ربط الكمية حصراً بمعرف المنتج الحالي ومعرف الإضافة
          qtyInit[`${product._id}_${item._id}`] =
            currentQty === 0 ? 0 : foundQty;
        });
      });

      setSupplementQty(qtyInit);
      setDefaultSupplementQty(qtyInit);
      setDefaultQuantity(currentQty);
      setDefaultChooseList(JSON.parse(JSON.stringify(currentChooseList)));

      const supplementsPrice = currentChooseList.reduce(
        (sum, sup) => sum + Number(sup.price) * (sup.qty || 0),
        0,
      );
      setshowTotal(product.total * currentQty + supplementsPrice);

      const hasRequis = product.supplements.some(
        (element) => element.chose === "requis",
      );
      if (!hasRequis && currentQty > 0) {
        setIsRequis(true);
      } else {
        const totalRequisQty = currentChooseList
          .filter((s) => s.status === "requis")
          .reduce((sum, s) => sum + (s.qty || 0), 0);
        setIsRequis(totalRequisQty === currentQty && currentQty > 0);
      }
    }
  }, [isOpen, product._id]);

  // 5. إغلاق القائمة عند الضغط خارجها
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        if (isOpen) {
          handleCloseBottomSheet();
        }
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, defaultSupplementQty, defaultQuantity, defaultChooseList]);

  const handleOuterClick = (isMinus: boolean) => {
    if (isMinus) {
      if (quantity <= 1) {
        handleUpdate(0, true);
      } else {
        setOpenedProductId(product._id);
      }
    } else {
      setOpenedProductId(product._id);
    }
  };

  const handleUpdate = (newQty: number, isdec: boolean) => {
    if (newQty < 0) return;
    const limit = Number(product.maxCount) || 0;
    if (!isdec && limit > 0 && newQty > limit) {
      alert(`الحد الأقصى لهذا المنتج هو ${limit}`);
      return;
    }

    const hasRequis = product.supplements.some(
      (element) => element.chose === "requis",
    );

    if (newQty === 0) {
      const resetSupplements: Record<string, number> = {};
      product.supplements.forEach((sup) => {
        sup.data.forEach((item) => {
          resetSupplements[`${product._id}_${item._id}`] = 0;
        });
      });

      setIsRequis(false);
      updateCart(product._id, 0, product, [], category);
      setSupplementQty(resetSupplements);
      setOpenedProductId(null);
      return;
    }

    let updatedChooseList = [...chooseList];

    if (isdec) {
      const qtyInit = { ...supplementQty };
      updatedChooseList = chooseList.map((element) => {
        if (element.status === "requis") {
          return element;
        }
        if ((element.qty || 0) > newQty) {
          qtyInit[`${product._id}_${element._id}`] = newQty;
          return { ...element, qty: newQty };
        }
        return element;
      });
      setSupplementQty(qtyInit);
      setChooseList(updatedChooseList);
    }

    if (!hasRequis) {
      setIsRequis(true);
    } else {
      const totalRequisQty = updatedChooseList
        .filter((s) => s.status === "requis")
        .reduce((sum, s) => sum + (s.qty || 0), 0);
      setIsRequis(totalRequisQty === newQty);
    }

    const supplementsPrice = updatedChooseList.reduce(
      (sum, sup) => sum + Number(sup.price) * (sup.qty || 0),
      0,
    );
    setshowTotal(product.total * newQty + supplementsPrice);
    setQuantity(newQty);
  };

  const increaseSupplement = (item: SupplementItem, chose: string) => {
    if (quantity === 0) return;
    const compositeKey = `${product._id}_${item._id}`;
    if ((supplementQty[compositeKey] || 0) >= quantity) return;

    const listrequis = chooseList?.filter((sup) => sup.status === "requis");
    const totalQty = listrequis?.reduce((sum, sup) => sum + (sup.qty || 0), 0);

    if (chose === "requis" && totalQty >= quantity) return;

    // البحث بالمُعرف الأصلي للإضافة بدلاً من المفتاح المركب
    const index = chooseList.findIndex(
      (e) => String(e._id) === String(item._id),
    );
    const newList = [...chooseList];

    if (index !== -1) {
      newList[index] = {
        ...newList[index],
        qty: (newList[index].qty || 0) + 1,
      };
    } else {
      newList.push({
        id: item.id,
        price: item.plusPrice,
        title: item.name,
        _id: item._id,
        qty: 1,
        status: chose,
      });
    }

    setChooseList(newList);
    setSupplementQty((prev) => ({
      ...prev,
      [compositeKey]: (prev[compositeKey] || 0) + 1,
    }));

    const supplementsPrice = newList.reduce(
      (sum, sup) => sum + Number(sup.price) * (sup.qty || 0),
      0,
    );
    setshowTotal(product.total * quantity + supplementsPrice);

    if (chose === "requis") {
      const totalRequisQty = newList
        .filter((s) => s.status === "requis")
        .reduce((sum, s) => sum + (s.qty || 0), 0);
      setIsRequis(totalRequisQty === quantity);
    }
  };

  const decreaseSupplement = (item: SupplementItem, chose: string) => {
    const compositeKey = `${product._id}_${item._id}`;
    if ((supplementQty[compositeKey] || 0) <= 0) return;

    const newList = chooseList.map((s) => ({ ...s }));
    // البحث بالمُعرف الأصلي للإضافة
    const index = newList.findIndex((e) => String(e._id) === String(item._id));
    if (index === -1) return;

    newList[index].qty = (newList[index].qty || 0) - 1;
    if (newList[index].qty === 0) {
      newList.splice(index, 1);
    }

    setChooseList(newList);
    setSupplementQty((prev) => ({
      ...prev,
      [compositeKey]: Math.max((prev[compositeKey] || 1) - 1, 0),
    }));

    const supplementsPrice = newList.reduce(
      (sum, sup) => sum + Number(sup.price) * (sup.qty || 0),
      0,
    );
    setshowTotal(product.total * quantity + supplementsPrice);

    if (chose === "requis") {
      const totalRequisQty = newList
        .filter((s) => s.status === "requis")
        .reduce((sum, s) => sum + (s.qty || 0), 0);
      setIsRequis(totalRequisQty === quantity);
    }
  };

  const handleCloseBottomSheet = () => {
    setSupplementQty(defaultSupplementQty);
    setQuantity(defaultQuantity);
    setChooseList(JSON.parse(JSON.stringify(defaultChooseList)));

    const supplementsPrice = defaultChooseList.reduce(
      (sum, sup) => sum + Number(sup.price) * (sup.qty || 0),
      0,
    );
    setshowTotal(product.total * defaultQuantity + supplementsPrice);
    setOpenedProductId(null);
  };

  return (
    <div className="flex items-center gap-1.5 bg-gray-200 rounded-full p-1 w-[105px] justify-between shadow-inner shrink-0">
      <button
        onClick={() => handleOuterClick(false)}
        className={`p-1 rounded-full transition-all active:scale-95 ${
          quantity > 0
            ? "bg-white text-red-600 shadow-sm"
            : "text-gray-400 cursor-not-allowed"
        }`}
        disabled={quantity === 0}
      >
        <Minus size={15} strokeWidth={3} />
      </button>

      <span className="font-black text-sm w-5 text-center select-none text-gray-800">
        {quantity}
      </span>

      <button
        onClick={() => handleOuterClick(false)}
        className="p-1 rounded-full bg-red-500 text-white shadow-sm hover:bg-red-600 transition-all active:scale-90"
      >
        <Plus size={15} strokeWidth={3} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-[100] backdrop-blur-sm"
            onClick={handleCloseBottomSheet}
          />

          <div
            ref={menuRef}
            className="fixed bottom-0 left-0 right-0 max-h-[82vh] bg-white z-[101]
               shadow-2xl rounded-t-3xl transform transition-transform duration-300
               flex flex-col overflow-hidden pb-safe"
          >
            <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mt-2.5 mb-1 shrink-0" />

            <div className="flex items-center justify-between px-5 py-3 border-b shrink-0">
              <h2 className="text-base font-black text-gray-800">
                اختر الإضافات
              </h2>
              <button
                onClick={handleCloseBottomSheet}
                className="p-1 hover:bg-gray-100 rounded-full"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-3 border-b bg-gray-50 shrink-0">
              <div className="text-right flex-1 min-w-0">
                <h2 className="text-sm font-black text-gray-800 line-clamp-1 break-all">
                  {category.category} / {product.title}
                </h2>
                <h2 className="text-sm font-bold text-red-600 mt-0.5">
                  {product.price} {product.currency}
                </h2>
              </div>

              <div className="flex items-center gap-2 bg-gray-200 rounded-full p-1 min-w-[105px] justify-between shadow-inner shrink-0">
                <button
                  onClick={() => handleUpdate(quantity - 1, true)}
                  className={`p-1.5 rounded-full transition-all ${
                    quantity > 0
                      ? "bg-white text-red-600 shadow-sm"
                      : "text-gray-400 cursor-not-allowed"
                  }`}
                >
                  <Minus size={15} strokeWidth={3} />
                </button>

                <span className="font-black text-sm w-5 text-center select-none text-gray-800">
                  {quantity}
                </span>

                <button
                  onClick={() => handleUpdate(quantity + 1, false)}
                  className="p-1.5 rounded-full bg-red-500 text-white shadow-md hover:bg-red-600 transition-all active:scale-90"
                >
                  <Plus size={15} strokeWidth={3} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-4 touch-pan-y bg-gray-50">
              {product.supplements && product.supplements.length > 0 ? (
                product.supplements.map((sup: Supplement, i: number) => (
                  <div
                    key={i}
                    className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm space-y-3"
                  >
                    <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                      <p className="font-black text-sm text-gray-800">
                        {sup.title}
                      </p>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          sup.chose === "requis"
                            ? "bg-red-50 text-red-500"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {sup.chose === "requis" ? "إجباري" : "اختياري"}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {sup.data?.map((item: SupplementItem) => (
                        <div
                          key={item._id}
                          className="flex items-center justify-between gap-3 p-2.5 border rounded-xl bg-gray-50 hover:bg-gray-100/70 transition-colors"
                        >
                          <div className="text-right flex-1 min-w-0">
                            <p className="font-bold text-sm text-gray-800 line-clamp-1">
                              {item.name}
                            </p>
                            <span className="text-xs font-bold text-red-600">
                              {Number(item.plusPrice) > 0
                                ? `+${item.plusPrice} ${product.currency}`
                                : "مجاني"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 bg-white rounded-full px-2 py-1 shadow-sm border shrink-0">
                            <button
                              onClick={() =>
                                decreaseSupplement(item, sup.chose)
                              }
                              className="w-7 h-7 flex items-center justify-center rounded-full bg-gray-100 text-gray-700 font-bold active:scale-90 transition-transform"
                            >
                              −
                            </button>

                            <span className="w-4 text-center font-black text-sm text-gray-800">
                              {supplementQty[`${product._id}_${item._id}`] || 0}
                            </span>

                            <button
                              onClick={() =>
                                increaseSupplement(item, sup.chose)
                              }
                              className="w-7 h-7 flex items-center justify-center rounded-full bg-red-500 text-white font-bold active:scale-90 transition-transform"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-sm text-gray-400 font-medium">
                  لا توجد إضافات متوفرة لهذا المنتج
                </div>
              )}
            </div>

            <div className="p-4 border-t bg-white shrink-0">
              <button
                onClick={
                  isRequis
                    ? () => {
                        updateCart(
                          product._id,
                          quantity,
                          product,
                          chooseList,
                          category,
                        );
                        setOpenedProductId(null);
                      }
                    : undefined
                }
                className={`w-full font-black py-3 rounded-xl shadow-md transition-all text-sm ${
                  isRequis
                    ? "bg-red-500 hover:bg-red-600 text-white"
                    : "bg-gray-300 text-gray-500 cursor-not-allowed"
                }`}
              >
                {isRequis
                  ? `تحديث السلة (${showTotal.toLocaleString()} ${product.currency})`
                  : "يرجى تحديد الخيارات الإجبارية"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export interface FloatingCartProps {
  cartItems: CartItem[];
  order: unknown | null;
}

/** القديم مقابل الجديد، محسوب من السيرفر */
const PREVIEW_ROWS: { key: keyof EditMoney; label: string }[] = [
  { key: "totalOrderPrice", label: "الماكلة" },
  { key: "discountAmount", label: "تخفيض المحل" },
  { key: "diffPromoCode", label: "الكود" },
  { key: "diffDiscounted", label: "خصم الزبون" },
  { key: "appOfferDiscount", label: "عرض التطبيق" },
  { key: "stampDiscount", label: "جائزة الطوابع" },
  { key: "referralDeliveryDiscount", label: "كوبون الدعوة" },
  { key: "grandTotal", label: "المجموع" },
  { key: "walletUsed", label: "من المحفظة" },
  { key: "cashToCollect", label: "الكاش اللي يخلصو الزبون" },
  { key: "restaurantNetAmount", label: "حق المطعم" },
  { key: "totalFeePlatform", label: "حق Bulek" },
];

function EditPreviewBox({ before, after }: { before?: EditMoney; after?: EditMoney }) {
  if (!before || !after) return null;
  const b = before;
  const a = after;
  return (
    <table className="w-full text-xs text-right" dir="rtl">
      <thead>
        <tr className="text-gray-500">
          <th className="font-semibold py-1"></th>
          <th className="font-semibold py-1">قبل</th>
          <th className="font-semibold py-1">بعد</th>
        </tr>
      </thead>
      <tbody>
        {PREVIEW_ROWS.filter((r) => r.key === "grandTotal" || r.key === "cashToCollect" || b[r.key] || a[r.key]).map((r) => {
          const changed = Math.round(b[r.key] ?? 0) !== Math.round(a[r.key] ?? 0);
          const strong = r.key === "cashToCollect" || r.key === "grandTotal";
          return (
            <tr key={r.key} className={strong ? "font-black text-gray-900" : "text-gray-700"}>
              <td className="py-0.5">{r.label}</td>
              <td className="py-0.5">{Math.round(b[r.key] ?? 0).toLocaleString()}</td>
              <td className={`py-0.5 ${changed ? "text-red-600 font-black" : ""}`}>
                {Math.round(a[r.key] ?? 0).toLocaleString()}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function FloatingCart({ cartItems, order }: FloatingCartProps) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [preview, setPreview] = useState<EditPreview | null>(null);
  const [choice, setChoice] = useState<AppOfferChoice | null>(null);
  const [busy, setBusy] = useState(false);

  // الأطباق تبدّلت ← المعاينة القديمة ما تصلحش
  useEffect(() => {
    setPreview(null);
    setChoice(null);
  }, [cartItems]);

  const askPreview = async (c: AppOfferChoice | null = choice) => {
    setBusy(true);
    setChoice(c);
    setPreview(await previewUpdateOrder(order as Order | null, cartItems, c));
    setBusy(false);
  };
  const confirmUpdate = async () => {
    setBusy(true);
    await UpdateOrder({ order: order as Order | null, cartItems, router, appOfferChoice: choice });
    setBusy(false);
  };

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [open]);

  const totalItems = cartItems.reduce(
    (a: number, i: CartItem) => a + (i.qentity || 0),
    0,
  );
  const totalPrice = cartItems.reduce(
    (a: number, i: CartItem) => a + (i.totalprice || 0),
    0,
  );

  if (totalItems === 0) return null;

  return (
    <>
      <div className="fixed bottom-4 left-0 right-0 mx-auto w-[92%] max-w-md z-[90] pb-safe pointer-events-auto">
        <div className="bg-gray-900 text-white p-3 rounded-2xl shadow-2xl flex justify-between items-center backdrop-blur-md bg-opacity-95 border border-gray-800">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="relative bg-red-600 p-2.5 rounded-xl shrink-0">
              <ShoppingBag size={18} />
              <span className="absolute -top-1.5 -right-1.5 bg-white text-red-600 text-[10px] font-black rounded-full min-w-4 h-4 px-1 flex items-center justify-center shadow-sm">
                {totalItems}
              </span>
            </div>
            <div className="text-right min-w-0 flex-1">
              <p className="text-[9px] uppercase opacity-55 font-black tracking-wider">
                إجمالي الطلب
              </p>
              <p className="font-black text-base text-red-400 truncate">
                {totalPrice.toLocaleString()} DZD
              </p>
            </div>
          </div>

          <button
            onClick={() => setOpen(true)}
            className="bg-red-500 hover:bg-red-600 px-[18px] py-2.5 rounded-xl font-black text-xs shadow-lg transition-all active:scale-95 shrink-0"
          >
            عرض السلة
          </button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-[110] flex items-end justify-center">
          <div
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
          />
          <div className="relative w-full max-w-md bg-white rounded-t-3xl p-4 flex flex-col max-h-[82vh] pb-safe shadow-2xl z-10">
            <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-2 shrink-0" />

            <div className="flex justify-between items-center pb-3 border-b shrink-0">
              <h2 className="font-black text-base text-gray-800">
                تفاصيل الطلب
              </h2>
              <button
                onClick={() => setOpen(false)}
                className="text-gray-400 font-bold p-1 hover:bg-gray-100 rounded-full"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto flex-1 py-3 space-y-2.5 touch-pan-y">
              {cartItems.map((item: CartItem, index: number) => {
                const sups = item.listSuplement || [];
                return (
                  <div
                    key={index}
                    className="bg-gray-50 rounded-xl p-3 border border-gray-100"
                  >
                    <div className="flex justify-between gap-4 font-black text-sm text-gray-800">
                      <span className="flex-1 text-right line-clamp-1 min-w-0">
                        {item.title}{" "}
                        <span className="text-red-500">× {item.qentity}</span>
                      </span>
                      <span className="text-gray-700 shrink-0">
                        {(item.totalprice || 0).toLocaleString()} DZD
                      </span>
                    </div>

                    {sups.length > 0 && (
                      <div className="mt-2 pr-2 border-r-2 border-red-200 space-y-1 text-xs text-gray-600 text-right">
                        {sups.map((sup, i) => {
                          const lineTotal = Number(sup.price) * (sup.qty || 0);
                          return (
                            <div
                              key={i}
                              className="flex justify-between items-center gap-2"
                            >
                              <span className="line-clamp-1 flex-1">
                                • {sup.title}{" "}
                                <span className="font-black text-gray-800">
                                  ({sup.qty})
                                </span>
                              </span>
                              <span className="font-semibold text-gray-500 shrink-0">
                                +{lineTotal.toLocaleString()} DZD
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t bg-white shrink-0 space-y-3">
              <div className="flex justify-between font-black text-base text-gray-900 px-1">
                <span>المجموع الإجمالي</span>
                <span className="text-red-600">
                  {totalPrice.toLocaleString()} DZD
                </span>
              </div>

              {preview && (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-2 space-y-1">
                  <EditPreviewBox before={preview.before} after={preview.after} />
                  {(preview.warnings ?? []).map((w) => (
                    <p key={w} className="text-xs font-bold text-amber-700 text-right" dir="rtl">
                      {UPDATE_ORDER_WARNINGS[w] ?? w}
                    </p>
                  ))}
                  {preview.code === "APP_OFFER_MIN" && preview.choices && (
                    <div className="grid grid-cols-2 gap-2 pt-1" dir="rtl">
                      {(
                        [
                          ["keep", "خلي العرض بالحساب الجديد"],
                          ["drop", "نحي العرض"],
                        ] as [AppOfferChoice, string][]
                      ).map(([c, label]) => (
                        <button
                          key={c}
                          disabled={busy || Boolean(preview.choices?.[c].conflict)}
                          onClick={() => askPreview(c)}
                          className="border border-red-300 bg-white rounded-lg p-2 text-xs font-bold text-gray-800 hover:bg-red-50 disabled:opacity-50"
                        >
                          {label}
                          <span className="block text-red-600 font-black mt-0.5">
                            {Math.round(preview.choices?.[c].after.cashToCollect ?? 0).toLocaleString()} DZD كاش
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {!preview.ok && (
                    <p className="text-xs font-bold text-red-600 text-right" dir="rtl">
                      {preview.message}
                    </p>
                  )}
                </div>
              )}

              {!preview?.ok ? (
                <button
                  disabled={busy}
                  onClick={() => askPreview()}
                  className="w-full bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white py-3.5 rounded-xl font-black text-sm shadow-md transition-all active:scale-[0.98]"
                >
                  {busy ? "…" : "شوف المبلغ الجديد"}
                </button>
              ) : (
                <button
                  disabled={busy}
                  onClick={confirmUpdate}
                  className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white py-3.5 rounded-xl font-black text-sm shadow-md transition-all active:scale-[0.98]"
                >
                  {busy ? "…" : `تأكيد: ${Math.round(preview.after?.cashToCollect ?? 0).toLocaleString()} DZD كاش`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

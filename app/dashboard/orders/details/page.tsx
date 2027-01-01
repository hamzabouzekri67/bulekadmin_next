"use client";
import React, { Suspense, useCallback } from "react";
import { useState, useEffect, useRef } from "react";
import { AnnuleOrder, GetOrdersPending } from "./api/GetDetailesOrder";
import { useParams, useSearchParams } from "next/navigation";
import { useUser } from "@/app/context/UserContext";
import { Order, Driver, ListOrder } from "@/app/types/Orders";
import { PageShimmer } from "./components/shimmerPage";
import { SearchDriver, RsearchDriver } from "./api/SearchDriver";
import { useSocket } from "@/app/hooks/useSocket";
import {
  DiscountRow,
  getDistanceKm,
  handleOpenGoogleMaps,
} from "../handlerOrders/orderUtils";
import Link from "next/link";
import CompensationPanel, { type CompensableOrder } from "./components/CompensationPanel";
import CampaignEditPanel, { type CampaignEditableOrder } from "./components/CampaignEditPanel";
import RedeliveryPanel, { type RedeliverableOrder } from "./components/RedeliveryPanel";
import OrderCorrectionPanel, { type CorrectableOrder } from "./components/OrderCorrectionPanel";
import ClientHistoryBadge from "../components/ClientHistoryBadge";

function isValidObjectId(id: string) {
  return /^[0-9a-fA-F]{24}$/.test(id);
}

export default function Page() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <OrderDetails />
    </Suspense>
  );
}

const OrderDetails = () => {
  //  const { orderId } = useParams();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("id");
  const validOrderId = orderId as string;
  const { user } = useUser();
  const didFetch = useRef(false);
  const [detailesOrders, setDetailesOrders] = useState<Order | null>(null);
  const [driver, setDriver] = useState<Driver | null>(null);
  const [loading, setLoading] = useState(true);
  const { socket, ready } = useSocket();
  const [currentDriver, setCurrentDriver] = useState<Driver[]>([]);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [apiResponse, setApiResponse] = useState(null);

  const [isSearchWarningOpen, setIsSearchWarningOpen] = useState(false);
  const [isBtnLoading, setIsBtnLoading] = useState(false);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");

  const cancelReasons = [
    "Erreur dans le contenu de la commande (خطأ في محتويات الطلب أو تفاصيله)",
    "Affluence excessive / Cuisine débordée (ضغط كبير في المطبخ / عدم القدرة على تلبية الطلب حالياً)",
    "Client injoignable par téléphone (الزبون لا يرد على الاتصالات الهاتفية لتأكيد الطلب)",
    "Adresse de livraison incorrecte ou hors zone (عنوان التوصيل غير صحيح أو خارج نطاق التغطية)",
    "Demande du client d'annuler la commande (الزبون طلب إلغاء الطلب بنفسه)",
  ];

  const handleCancelOrder = async (_id: string | undefined) => {
    if (!selectedReason || !_id) return;

    const data = await AnnuleOrder(user, _id, selectedReason);
    console.log("data:", data);

    if (data?.status && data?.result) {
      setDetailesOrders((prev) =>
        prev ? { ...prev, status: data.result.status } : null,
      );
    }
    setShowCancelModal(false);
  };

  const reloadOrderData = useCallback(() => {
    if (!user || !validOrderId || !isValidObjectId(validOrderId)) return;

    GetOrdersPending(
      user,
      validOrderId,
      setDetailesOrders,
      setLoading,
      setCurrentDriver,
      setDriver,
    );
  }, [user, validOrderId]);

  useEffect(() => {
    if (!user) return;
    if (!orderId || !isValidObjectId(validOrderId)) {
      //console.log("error");
      return;
    }
    setDriver(null);

    if (ready && socket) {
      socket?.off("timerUpdate");
      socket?.on("timerUpdate", (e) => {
        if (!e) return;
        if (e.orderId === validOrderId) {
          if (Array.isArray(e.driver)) {
            const formattedDrivers = e.driver.map((d: Driver) => ({
              ...d,
            }));
            setCurrentDriver(formattedDrivers);
          }
        }
      });

      socket?.off("searchExpired");
      socket?.on("searchExpired", (e) => {
        console.log(e);

        if (!e) return;
        setCurrentDriver([]);
        //  setIsBtnLoading(false);
      });
      //acceptedOrder_with_Driver
      socket?.off("send_admin");
      socket?.on("send_admin", (e) => {
        if (!e) return;
        const order: Order = e;
        if (order.driver && order._id === validOrderId) {
          order.driver.id = e.driver._id;
          setDriver(order.driver);
          setCurrentDriver([]);
          setIsBtnLoading(false);
        }
      });
    }

    didFetch.current = true;
    GetOrdersPending(
      user,
      validOrderId,
      setDetailesOrders,
      setLoading,
      setCurrentDriver,
      setDriver,
    );
  }, [user, ready, socket]);

  if (loading) return <PageShimmer />;

  const orderStatus = detailesOrders?.status;
  const closedOrder =
    orderStatus === "rejected" ||
    orderStatus === "completed" ||
    orderStatus === "Incompleted" ||
    orderStatus === "incompleted" ||
    orderStatus === "delivered";
  const superCancel =
    user?.role === "super_admin" && Boolean(detailesOrders) && !closedOrder;
  const agentCancel =
    user?.role !== "super_admin" &&
    orderStatus !== "pending" &&
    orderStatus !== "rejected" &&
    Boolean(detailesOrders?.driver);
  // نفس السيرفر (updateOrder): المكمّلة والملغية تتصحّح بـ order_correction، ماشي هنا
  const showUpdate = ["ready", "prepare", "delivery", "held"].includes(String(orderStatus ?? ""));

  // استخراج الأرقام الفرعية للمطعم إن وجدت
  const secondaryPhones = detailesOrders?.restaurantId.secondaryPhones;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8" dir="ltr">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2 text-gray-800">
            Order #{detailesOrders?.TrackingId}{" "}
            <span className="text-xs md:text-sm font-normal px-2 py-1 bg-blue-100 text-blue-600 rounded-full">
              ⚡ Active
            </span>
          </h1>
          <p className="text-xs md:text-sm text-gray-500">
            Ordered via Website • {detailesOrders?.listOrder?.length || 0}{" "}
            Products • Delivery with Bulek Eats
          </p>
          {detailesOrders && (
            <div className="mt-1">
              <ClientHistoryBadge history={detailesOrders.clientHistory} appVersion={detailesOrders.appVersion} />
            </div>
          )}
        </div>

        {(superCancel || agentCancel || showUpdate) && (
            <div className="flex flex-wrap gap-2">
              {(superCancel || agentCancel) && (
                <button
                  onClick={() => setShowCancelModal(true)}
                  className="sm:w-auto px-4 py-2 border border-red-200 bg-red-50 rounded-lg flex items-center justify-center gap-2 text-sm text-red-600 hover:bg-red-100 transition-colors"
                >
                  Annulé
                </button>
              )}

              {showUpdate && (
              <Link
                className="bg-gray-600 text-white text-sm py-2 px-4 rounded-md hover:bg-gray-700 transition-colors flex items-center justify-center"
                href={{
                  pathname: `/store/details`,
                  query: {
                    id: detailesOrders?.restaurantId?._id,
                    orderId: detailesOrders?._id || detailesOrders?.id,
                  },
                }}
              >
                Mettre à jour
              </Link>
              )}
            </div>
          )}
        {/* نافذة اختيار سبب الإلغاء (Modal) */}
        {showCancelModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
              <h3 className="text-lg font-bold text-gray-800">
                Sélectionner le motif d&apos;annulation
              </h3>
              <p className="text-sm text-gray-500">
                Veuillez choisir la raison pour laquelle vous souhaitez annuler
                cette commande :
              </p>

              <div className="space-y-2">
                {cancelReasons.map((reason, index) => (
                  <label
                    key={index}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      selectedReason === reason
                        ? "border-red-500 bg-red-50/50"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="cancelReason"
                      value={reason}
                      checked={selectedReason === reason}
                      onChange={(e) => setSelectedReason(e.target.value)}
                      className="text-red-600 focus:ring-red-500"
                    />
                    <span className="text-sm text-gray-700">{reason}</span>
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  onClick={() => setShowCancelModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-100"
                >
                  Fermer
                </button>
                <button
                  onClick={() => handleCancelOrder(detailesOrders?._id)}
                  disabled={!selectedReason}
                  className={`px-4 py-2 rounded-lg text-sm text-white transition-colors ${
                    selectedReason
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-gray-300 cursor-not-allowed"
                  }`}
                >
                  Confirmer l&apos;annulation
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Restaurant Card */}
          <div className="bg-white p-4 md:p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col sm:flex-row justify-between items-start gap-4">
            <div className="flex gap-4">
              <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center font-bold">
                RE
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">
                  {detailesOrders?.restaurantId?.nameEtabliss}
                </h3>
                <p className="text-xs md:text-sm text-gray-400">
                  {detailesOrders?.restaurantId?.typeEtabliss}
                </p>
              </div>
            </div>
            <div className="w-full sm:w-auto flex flex-col gap-1 items-end">
              <button className="px-3 py-1.5 border border-gray-200 bg-gray-50 rounded-md text-sm w-full sm:w-auto text-gray-700 hover:bg-gray-100">
                <a href={`tel:+${detailesOrders?.restaurantId?.phoneNumber}`}>
                  +{detailesOrders?.restaurantId?.phoneNumber}
                </a>
              </button>

              {/* عرض الأرقام الفرعية للمطعم */}
              {Array.isArray(secondaryPhones) ? (
                secondaryPhones.map((phone: string, idx: number) => (
                  <button
                    key={idx}
                    className="px-3 py-1 border border-gray-200 bg-gray-50 rounded-md text-xs text-gray-600 hover:bg-gray-100"
                  >
                    <a href={`tel:+${phone}`}>+{phone}</a>
                  </button>
                ))
              ) : secondaryPhones ? (
                <button className="px-3 py-1 border border-gray-200 bg-gray-50 rounded-md text-xs text-gray-600 hover:bg-gray-100">
                  <a href={`tel:+${secondaryPhones}`}>+{secondaryPhones}</a>
                </button>
              ) : null}
            </div>
          </div>

          {/* Customer Card */}
          <div className="bg-white p-4 md:p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col sm:flex-row justify-between items-start gap-4">
            <div className="flex gap-4">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold">
                CL
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">
                  {detailesOrders?.send?.firstName}{" "}
                  {detailesOrders?.send?.lastName}
                </h3>
                <p className="text-xs md:text-sm text-gray-400">
                  Individual Customer
                </p>
              </div>
            </div>
            <div className="w-full sm:w-auto">
              <button className="px-3 py-1.5 border border-gray-200 bg-gray-50 rounded-md text-sm w-full sm:w-auto text-gray-700 hover:bg-gray-100">
                <a href={`tel:+${detailesOrders?.send?.phoneNumber}`}>
                  +{detailesOrders?.send?.phoneNumber}
                </a>
              </button>
            </div>
          </div>

          {/* Customer Card with Map Link */}
          <div
            onClick={() => {
              const lat = detailesOrders?.postionsClient?.coordinates[1];
              const lng = detailesOrders?.postionsClient?.coordinates[0];
              if (lat && lng) {
                window.open(
                  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
                  "_blank",
                );
              }
            }}
            className="bg-white p-4 md:p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col sm:flex-row justify-between items-start gap-4 cursor-pointer hover:border-blue-300 hover:shadow-md transition-all duration-200 group"
          >
            <div className="flex gap-4">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold group-hover:bg-blue-600 group-hover:text-white transition-colors duration-200">
                MP
              </div>
              <div>
                <p className="text-xs md:text-sm text-gray-400 flex items-center gap-1 group-hover:text-blue-500 transition-colors">
                  🗺️ Distance (Click to view on Map)
                </p>
              </div>
            </div>

            <div className="w-full sm:w-auto bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100 font-semibold text-gray-700 flex items-center justify-center">
              {detailesOrders?.distance !== undefined &&
              detailesOrders?.distance !== null ? (
                <span>{detailesOrders.distance.toFixed()} m</span>
              ) : detailesOrders?.restaurantId?.postionsEtabliss?.coordinates &&
                detailesOrders?.postionsClient?.coordinates ? (
                <span>
                  {getDistanceKm(
                    detailesOrders.restaurantId.postionsEtabliss.coordinates[1],
                    detailesOrders.postionsClient.coordinates[1],
                    detailesOrders.restaurantId.postionsEtabliss.coordinates[0],
                    detailesOrders.postionsClient.coordinates[0],
                  )}{" "}
                </span>
              ) : (
                <span className="text-xs text-gray-400 font-normal">N/A</span>
              )}
            </div>
          </div>

          {/* Product Rent Table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 md:p-6 border-b border-gray-100">
              <h3 className="font-bold text-gray-800 text-sm md:text-base">
                Product Details ({detailesOrders?.listOrder?.length || 0})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-125">
                <thead className="bg-gray-50 text-xs md:text-sm uppercase text-gray-500">
                  <tr>
                    <th className="p-2 md:p-4">Item Details</th>
                    <th className="p-2 md:p-4">Quantity</th>
                    <th className="p-2 md:p-4">Charge</th>
                    <th className="p-2 md:p-4">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {detailesOrders?.listOrder?.map(
                    (product: ListOrder, index: number) => (
                      <ProductRow
                        key={index}
                        name={product.category}
                        sku={product.title}
                        qty={product.qentity}
                        charge={product.originalPrice}
                        total={product.totalprice}
                        currency={detailesOrders.currency}
                      />
                    ),
                  )}

                  {(!detailesOrders?.listOrder ||
                    detailesOrders.listOrder.length === 0) && (
                    <tr>
                      <td
                        colSpan={4}
                        className="p-4 text-center text-gray-500 text-sm"
                      >
                        Aucun produit trouvé
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Totals Section */}
            <div className="p-4 md:p-6 bg-gray-50 border-t border-gray-100 flex justify-end">
              <div className="w-full max-w-xs space-y-3 text-sm md:text-base">
                <div>
                  <p className="text-md font-semibold text-gray-800 mb-2 border-b pb-1">
                    Détail du paiement
                  </p>

                  {/* 1. Prix des articles */}
                  <div className="flex justify-between py-0.5 text-sm">
                    <p className="text-gray-500">Prix articles</p>
                    <p className="font-medium text-gray-700">
                      {detailesOrders?.totalOrderPrice}{" "}
                      {detailesOrders?.currency}
                    </p>
                  </div>

                  {/* تخفيض إعلانات الرئيسية (Home-ads) */}
                  <CampaignDiscountBox onDone={reloadOrderData} order={detailesOrders} />

                  {/* 2. Frais de livraison Base */}
                  <div className="flex justify-between py-0.5 text-sm">
                    <p className="text-gray-500">Frais livraison de base</p>
                    <p className="font-medium text-gray-700">
                      {detailesOrders?.feedelivery} {detailesOrders?.currency}
                    </p>
                  </div>

                  {/* رسوم السائق الجديدة وتطبيق الرسوم (newdriverFees & feeApplications) */}
                  {detailesOrders?.newdriverFees !== undefined &&
                    detailesOrders?.newdriverFees !== null && (
                      <div className="flex justify-between py-0.5 text-sm">
                        <p className="text-gray-500">Nouveau frais chauffeur</p>
                        <p className="font-medium text-gray-800">
                          {detailesOrders.newdriverFees}{" "}
                          {detailesOrders?.currency}
                        </p>
                      </div>
                    )}

                  {detailesOrders?.feeApplications && (
                    <div className="flex justify-between py-0.5 text-xs text-gray-500">
                      <span>Application des frais</span>
                      <span>{detailesOrders.feeApplications}</span>
                    </div>
                  )}

                  {/* 3. تفاصيل وحالات التوصيل المجاني والتخفيضات */}
                  {detailesOrders!.offerfee >=
                    Number.parseInt(detailesOrders?.feedelivery || "0") ||
                  detailesOrders?.deliverySettings?.hasFreeDeliveryThreshold ? (
                    /* حالة التوصيل المجاني بالكامل */
                    <div className="bg-green-50 p-2 rounded mt-1 mb-2 space-y-1 border border-green-200">
                      <div className="flex justify-between text-xs text-green-800 font-semibold">
                        <span>Statut livraison:</span>
                        <span className="uppercase">Gratuite</span>
                      </div>
                      {detailesOrders?.deliverySettings
                        ?.hasFreeDeliveryThreshold && (
                        <p className="text-[11px] text-green-600 italic">
                          * Offert par la boutique (Seuil atteint)
                        </p>
                      )}
                      {detailesOrders!.offerfee >=
                        Number.parseInt(detailesOrders?.feedelivery || "0") &&
                        !detailesOrders?.deliverySettings
                          ?.hasFreeDeliveryThreshold && (
                          <p className="text-[11px] text-green-600 italic">
                            * Offert via remise directe (-
                            {detailesOrders?.offerfee}{" "}
                            {detailesOrders?.currency})
                          </p>
                        )}
                    </div>
                  ) : (
                    /* حالة التخفيض الجزئي على التوصيل */
                    detailesOrders!.offerfee > 0 && (
                      <div className="bg-amber-50 p-2 rounded mt-1 mb-2 space-y-1 border border-amber-200 text-xs">
                        <div className="flex justify-between text-amber-800 font-medium">
                          <span>Remise sur livraison:</span>
                          <span className="text-red-600">
                            -{detailesOrders?.offerfee}{" "}
                            {detailesOrders?.currency}
                          </span>
                        </div>
                        <div className="flex justify-between text-gray-700 pt-1 border-t border-amber-200/60 font-semibold">
                          <span>Reste à payer livraison:</span>
                          <span>
                            {Number.parseInt(
                              detailesOrders?.feedelivery || "0",
                            ) - detailesOrders!.offerfee}{" "}
                            {detailesOrders?.currency}
                          </span>
                        </div>
                      </div>
                    )
                  )}

                  {/* 4. الضرائب والفوائد */}
                  <div className="flex justify-between py-0.5 text-sm">
                    <p className="text-gray-500">Taxe</p>
                    <p className="font-medium text-gray-700">
                      {detailesOrders?.orderTax} %
                    </p>
                  </div>
                  <div className="flex justify-between py-0.5 text-sm">
                    <p className="text-gray-500">Bénéfice (Taxe)</p>
                    <p className="font-medium text-red-600">
                      -{detailesOrders?.taxAmount} {detailesOrders?.currency}
                    </p>
                  </div>

                  {/* 5. التفاصيل الكاملة للكود الترويجي إن وجد */}
                  {detailesOrders?.promoCodes && (
                    <div className="mt-2 border-t pt-2 space-y-1 bg-gray-100/60 p-2 rounded border border-gray-200">
                      <div className="flex justify-between pb-1 border-b border-gray-200">
                        <p className="text-xs font-bold text-gray-600 uppercase">
                          Code utilisé
                        </p>
                        <p className="text-xs font-bold text-blue-600 px-1.5 py-0.5 bg-blue-50 rounded">
                          {detailesOrders?.promoCodes?.promoCode}
                        </p>
                      </div>

                      <div className="pt-1 space-y-0.5 text-xs">
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          Détails remises
                        </p>
                        <DiscountRow
                          label="Remise repas (App)"
                          value={detailesOrders?.appFoodpromo}
                          currency={detailesOrders?.currency}
                        />
                        <DiscountRow
                          label="Remise livraison (App)"
                          value={detailesOrders?.appDeliverypromo}
                          currency={detailesOrders?.currency}
                        />
                        <DiscountRow
                          label="Remise totale (Boutique)"
                          value={detailesOrders?.storTotalpromo}
                          currency={detailesOrders?.currency}
                        />
                        <DiscountRow
                          label="Remise livraison (Boutique)"
                          value={detailesOrders?.storeDeliverypromo}
                          currency={detailesOrders?.currency}
                        />
                      </div>

                      <div className="flex justify-between mt-1 pt-1 border-t border-dashed border-gray-300 text-xs font-bold">
                        <span className="text-gray-700">
                          Total déduit (Boutique)
                        </span>
                        <span className="text-red-600">
                          -{detailesOrders?.storTotalpromo}{" "}
                          {detailesOrders?.currency}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Config des remises directes du restaurant */}
                  {detailesOrders!.discountSettings?.hasOrderDiscount && (
                    <div className="bg-gray-50 border border-gray-200 rounded p-3 my-2 space-y-2">
                      <p className="font-semibold text-gray-700 text-xs uppercase tracking-wider">
                        ⚙️ Paramètres de remise
                      </p>

                      <div className="flex justify-between text-xs text-gray-600">
                        <span>Type de remise:</span>
                        <span>
                          {detailesOrders!.discountSettings.discountType ===
                          "percentage"
                            ? "Pourcentage (%)"
                            : "Montant fixe"}
                        </span>
                      </div>

                      <div className="flex justify-between text-xs text-gray-600">
                        <span>Valeur de la remise:</span>
                        <span className="font-bold text-red-600">
                          {detailesOrders!.discountSettings.discountValue}{" "}
                          {detailesOrders!.discountSettings.discountType ===
                          "percentage"
                            ? "%"
                            : detailesOrders!.currency}
                        </span>
                      </div>

                      {/* حسابات التوزيع وعرض السعر قبل وبعد الخصم */}
                      {(() => {
                        const totalDiscount =
                          detailesOrders!.discountAmount || 0;
                        const restSharePercent =
                          detailesOrders!.discountSettings.sponsoredBy
                            ?.restaurantShare || 0;
                        const platSharePercent =
                          detailesOrders!.discountSettings.sponsoredBy
                            ?.platformShare || 0;

                        // المبالغ المستقطعة من كل طرف
                        const restDeduction =
                          (totalDiscount * restSharePercent) / 100;
                        const platDeduction =
                          (totalDiscount * platSharePercent) / 100;

                        // السعر المبدئي للمتجر قبل خصم هذا العرض específico
                        const netBeforeThisDiscount =
                          detailesOrders!.restaurantNetAmount -
                          detailesOrders!.storTotalpromo;

                        // السعر النهائي للمتجر بعد تحمل حصته من الخصم
                        const netAfterThisDiscount =
                          netBeforeThisDiscount - restDeduction;

                        return (
                          <div className="space-y-2 pt-2 border-t border-gray-200">
                            {/* 1. السعر قبل الخصم */}
                            <div className="flex justify-between text-xs text-gray-500 italic">
                              <span>Prix avant cette remise:</span>
                              <span className="line-through">
                                {netBeforeThisDiscount.toFixed(2)}{" "}
                                {detailesOrders?.currency}
                              </span>
                            </div>

                            {/* 2. تفاصيل اقتطاع الأطراف */}
                            <div className="bg-white p-2 rounded border border-gray-100 space-y-1 text-xs">
                              <p className="font-medium text-gray-400 text-[10px] uppercase">
                                Répartition du rabais :
                              </p>
                              <div className="flex justify-between text-gray-600 pl-1">
                                <span>
                                  Prélevé du Restaurant ({restSharePercent}%) :
                                </span>
                                <span className="font-semibold text-red-500">
                                  -{restDeduction.toFixed(2)}{" "}
                                  {detailesOrders?.currency}
                                </span>
                              </div>
                              <div className="flex justify-between text-gray-600 pl-1">
                                <span>
                                  Prélevé de la Plateforme ({platSharePercent}%)
                                  :
                                </span>
                                <span className="font-semibold text-red-500">
                                  -{platDeduction.toFixed(2)}{" "}
                                  {detailesOrders?.currency}
                                </span>
                              </div>
                            </div>

                            {/* 3. نص توضيحي ديناميكي للمسؤولية */}
                            <p className="text-[11px] text-blue-600 font-medium italic bg-blue-50 p-1.5 rounded border border-blue-100">
                              * Le restaurant prend en charge{" "}
                              {restDeduction.toFixed(2)}{" "}
                              {detailesOrders?.currency} de ce montant.
                            </p>

                            {/* 4. السعر النهائي الصافي للمتجر */}
                            <div className="flex justify-between border-t border-dashed border-gray-300 pt-2 mt-1 text-sm font-bold">
                              <span className="text-gray-800">
                                Prix final (Net après remise) :
                              </span>
                              <span className="text-green-700 text-base">
                                {netAfterThisDiscount.toFixed(2)}{" "}
                                {detailesOrders?.currency}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* السعر النهائي الكلي أسفل الفاتورة مع تضمين المجموع النهائي الشامل */}
                  <div className="flex justify-between border-t border-gray-300 mt-2 pt-2 text-md font-bold">
                    <p className="text-gray-900">Prix final (Store)</p>
                    <p className="text-green-700 text-lg">
                      {detailesOrders?.restaurantNetAmount}{" "}
                      {detailesOrders?.currency}
                    </p>
                  </div>

                  {/* تسوية السائق: ما يحصّله وما يدفعه وما يبقى له */}
                  <DriverSettlementBox order={detailesOrders} />

                  <div className="flex justify-between border-t border-gray-300 mt-2 pt-2 text-md font-bold">
                    <p className="text-gray-900">Prix final (Net Global)</p>
                    <p className="text-green-700 text-lg">
                      {detailesOrders?.grandTotal}{" "}
                      {detailesOrders?.currency}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (Driver Info Section) */}
        <div className="space-y-4">
          {currentDriver && currentDriver.length > 0 ? (
            <div className="space-y-4">
              {currentDriver.map((drv: Driver) => (
                <div
                  key={drv.id}
                  className="flex flex-col items-center gap-3 py-6 bg-white rounded-xl shadow-sm border border-gray-200 w-full max-w-sm mx-auto animate-fadeIn"
                >
                  <div
                    className="w-20 h-20 text-white rounded-full flex items-center justify-center text-2xl font-bold animate-pulse"
                    style={{
                      backgroundColor: `#${drv.color?.code?.split("0xff")[1] || "AE19F3"}`,
                    }}
                  >
                    {drv.firstName?.[0]?.toUpperCase() || "?"}
                    {drv.lastName?.[0]?.toUpperCase() || "?"}
                  </div>
                  <h2 className="text-lg font-semibold text-gray-800">
                    {drv.firstName} {drv.lastName}
                  </h2>
                  <p className="text-gray-600 text-sm">
                    🚲{" "}
                    {drv.color?.name ||
                      drv.color?.code?.split("0xff")[1] ||
                      "N/A"}
                  </p>
                  <p className="text-xs text-orange-500 font-medium">
                    Le client sonne chez ce chauffeur maintenant...
                  </p>
                </div>
              ))}
            </div>
          ) : driver ? (
            <div className="space-y-4 bg-white p-4 rounded-xl shadow-sm border border-gray-200">
              <div className="flex justify-between items-center mb-2 border-b pb-1">
                <h3 className="font-bold text-sm md:text-base text-gray-800">
                  Driver Info
                </h3>
                <span className="text-xs md:text-sm bg-green-50 text-green-600 px-2 py-0.5 rounded font-medium">
                  Assigned
                </span>
              </div>
              <div className="flex flex-col gap-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 font-medium">Name:</span>
                  <span className="font-semibold text-gray-800">
                    {driver.firstName} {driver.lastName}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 font-medium">Phone:</span>
                  <a
                    href={`tel:+${driver.phoneNumber}`}
                    className="text-blue-600 hover:underline font-medium"
                  >
                    {driver.phoneNumber}
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 font-medium">Vehicle:</span>
                  <span className="text-gray-800">
                    {driver.Model || "Standard Bike"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 font-medium">Color:</span>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-4 h-4 rounded-full border"
                      style={{
                        backgroundColor: `#${driver.color?.code?.split("0xff")[1] || "000000"}`,
                      }}
                    />
                    <span className="text-gray-800">
                      {driver.color?.name || "N/A"}
                    </span>
                  </div>
                </div>

                {/* زر إعادة البحث في حال حدوث عطل للسائق الحالي */}
                {detailesOrders?.status !== "rejected" &&
                  detailesOrders?.status !== "completed" &&
                  detailesOrders?.status !== "Incompleted" && (
                    <div className="mt-2 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => setIsSearchWarningOpen(true)}
                        className="w-full py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 border border-amber-200"
                      >
                        ⚠️ Panne / Problème chauffeur (Rechercher un autre)
                      </button>
                    </div>
                  )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 py-6 bg-white p-5 rounded-xl shadow-sm border border-gray-200">
              <p className="text-gray-500 text-sm md:text-base text-center">
                Aucun chauffeur assigné pour le moment.
              </p>
              <button
                onClick={async () => {
                  if (!detailesOrders) return;
                  // setIsBtnLoading(true);
                  const checkSearch = await SearchDriver(detailesOrders);

                  const result = checkSearch.result || checkSearch;
                  if (result && result.status === false) {
                    setApiResponse(checkSearch);
                    setIsDialogOpen(true);
                  } else {
                    console.log("Searching started successfully...");
                    setTimeout(() => {
                      reloadOrderData();
                    }, 500);
                  }
                }}
                className={`w-full py-2.5 rounded-xl font-bold text-sm transition ${
                  isBtnLoading
                    ? "bg-gray-400 cursor-not-allowed text-white"
                    : "bg-red-600 text-white hover:bg-red-700"
                }`}
              >
                Search for Driver
              </button>
            </div>
          )}

          {/* تعويض الزبون في المحفظة (منتج ناقص، خطأ، تأخير...) */}
          {detailesOrders &&
            ["completed", "rejected", "Incompleted", "incompleted", "cancelled"].includes(detailesOrders.status) && (
              <div className="mt-4 space-y-2">
                {/* تصحيح حالة بالغلط: مكمّلة ← ترجع للليفرور · ملغية ← مكمّلة (العمولة مرة وحدة) */}
                <OrderCorrectionPanel
                  order={detailesOrders as unknown as CorrectableOrder}
                  onDone={() => reloadOrderData()}
                />
                {/* إرسال المنتج الناقص بدل المال (للطلبيات المكتملة فقط) — لا يجتمع مع التعويض */}
                <RedeliveryPanel
                  order={detailesOrders as unknown as RedeliverableOrder}
                  onDone={() => reloadOrderData()}
                />
                <CompensationPanel
                  order={detailesOrders as unknown as CompensableOrder}
                  onDone={() => reloadOrderData()}
                />
              </div>
            )}

          {/* نافذة التحذير الخاصة بحظر السائق المؤقت عند حدوث عطل وإعادة البحث */}
          {isSearchWarningOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fadeIn">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100 space-y-4">
                <div className="flex items-center gap-3 text-red-600">
                  <div className="p-3 bg-amber-50 rounded-full">⚠️</div>
                  <h3 className="text-lg font-bold text-gray-900">
                    Avertissement : Panne Chauffeur
                  </h3>
                </div>

                <p className="text-sm text-gray-600 leading-relaxed">
                  Attention : En relançant la recherche en raison d&apos;un
                  problème ou d&apos;une panne, le chauffeur actuel sera{" "}
                  <span className="font-bold text-red-600">
                    banni temporairement
                  </span>{" "}
                  du système pour une durée déterminée. Voulez-vous continuer ?
                </p>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setIsSearchWarningOpen(false)}
                    className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-200 transition"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={async () => {
                      if (!detailesOrders) return;
                      setIsSearchWarningOpen(false);
                      const checkSearch = await RsearchDriver(detailesOrders);

                      const result = checkSearch.result || checkSearch;
                      if (result && result.status === false) {
                        setApiResponse(checkSearch);
                        setIsDialogOpen(true);
                      } else {
                        console.log(
                          "Searching for new driver after breakdown started...",
                        );
                        setTimeout(() => {
                          reloadOrderData();
                        }, 500);
                      }
                    }}
                    className="flex-1 py-2.5 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 transition"
                  >
                    Relancer la recherche
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* مكون الـ Dialog الرئيسي */}
          <DriverDialog
            isOpen={isDialogOpen}
            onClose={() => setIsDialogOpen(false)}
            responseData={apiResponse}
          />
        </div>
      </div>
    </div>
  );
};

// Product Row Component
interface DetailesOrder {
  name: string | undefined;
  sku: string;
  qty: number;
  charge: number;
  total: number;
  currency: string;
}

const ProductRow = ({
  name,
  sku,
  qty,
  charge,
  total,
  currency,
}: DetailesOrder) => (
  <tr>
    <td className="p-2 md:p-4">
      <div className="font-medium">{name}</div>
      <div className="text-xs md:text-sm text-gray-400">{sku}</div>
    </td>
    <td className="p-2 md:p-4 text-sm">{qty}</td>
    <td className="p-2 md:p-4 text-sm">{`${charge} ${currency}`}</td>
    <td className="p-2 md:p-4 text-sm font-bold">{`${total} ${currency}`}</td>
  </tr>
);

interface DriverDialogProps {
  isOpen: boolean;
  onClose: () => void;
  responseData: ResponseData | null;
}

interface ApiResult {
  status: boolean;
  message: string;
  driversCount?: number;
}

interface ResponseData {
  result?: ApiResult;
  status?: boolean;
  message?: string;
  driversCount?: number;
}

function DriverDialog({
  isOpen,
  onClose,
  responseData,
}: DriverDialogProps) {
  if (!isOpen || !responseData) return null;

  const resultData = responseData.result || responseData;
  const { status, message } = resultData;

  // تخصيص العنوان والرسالة واللون حسب الـ message القادم من الـ Backend
  let title = "تنبيه";
  let description = message;
  let iconColor = "bg-amber-100 text-amber-600";

  console.log(responseData);

  switch (message) {
    case "driver_exist":
      title = "تم تعيين سائق مسبقاً";
      description = "عذراً، هذا الطلب يحتوي بالفعل على سائق ولن يتم تعديله.";
      iconColor = "bg-red-100 text-red-600";
      break;
    case "order_no_exist":
      title = "الطلب غير موجود";
      description = "لم يتم العثور على هذا الطلب في النظام، قد يكون محذوفاً.";
      iconColor = "bg-red-100 text-red-600";
      break;
    case "ville_no_exist":
      title = "المنطقة غير محددة";
      description =
        "يرجى تحديد المدينة أو المنطقة الخاصة بالطلب للبحث عن سائقين.";
      iconColor = "bg-orange-100 text-orange-600";
      break;
    case "driver_no_exist":
      title = "لا يوجد سائقون متاحون";
      description =
        "لا يوجد حالياً أي سائق متصل، حسابه مفعل، ولديه رصيد كافٍ في هذه المنطقة.";
      iconColor = "bg-blue-100 text-blue-600";
      break;
    case "expired":
      title = "انتهاء الصلاحية";
      description = "انتهت صلاحية البيانات المرسلة، يرجى إعادة المحاولة.";
      iconColor = "bg-gray-100 text-gray-600";
      break;

    case "worker_busy":
      title = "عملية البحث جارية";
      description =
        "النظام يقوم حالياً بالبحث عن سائق لهذا الطلب، يرجى الانتظار قليلاً.";
      iconColor = "bg-amber-100 text-amber-600";
      break;
    default:
      if (status) {
        title = "تم بنجاح";
        description = "تم العثور على سائقين متاحين للطلب بنجاح.";
        iconColor = "bg-green-100 text-green-600";
      }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm transition-opacity p-4">
      <div className="w-full max-w-sm transform overflow-hidden rounded-2xl bg-white p-6 text-right shadow-2xl transition-all">
        {/* الأيقونة */}
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${iconColor}`}
        >
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>

        {/* العنوان */}
        <h3 className="mt-4 text-center text-lg font-bold text-gray-900">
          {title}
        </h3>

        {/* الوصف */}
        <p className="mt-2 text-center text-sm text-gray-600 leading-relaxed">
          {description}
        </p>

        {/* زر الإغلاق */}
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-gray-800 focus:outline-none transition-colors"
          >
            حسناً
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* تخفيض إعلانات الرئيسية + تسوية السائق                                */
/* ------------------------------------------------------------------ */

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

function MoneyRow({
  label,
  value,
  currency,
  tone = "text-gray-700",
  bold = false,
  sign = "",
}: {
  label: string;
  value: number;
  currency?: string;
  tone?: string;
  bold?: boolean;
  sign?: string;
}) {
  return (
    <div className={`flex justify-between text-xs ${bold ? "font-bold" : ""}`}>
      <span className="text-gray-600">{label}</span>
      <span className={tone}>
        {sign}
        {Math.round(value)} {currency}
      </span>
    </div>
  );
}

/** تخفيض حملات إعلانات الرئيسية: السعر قبل/بعد، المنتجات المخفّضة، ومن يتحمل */
function CampaignDiscountBox({ order, onDone }: { order: Order | null | undefined; onDone?: () => void }) {
  if (!order) return null;
  const discount = num(order.campaignDiscount);
  if (discount <= 0) return null;
  const cur = order.currency;
  const storeShare = num(order.campaignStoreShare);
  const appShare = num(order.campaignPlatformShare);
  const original = num(order.originalFoodTotal) || num(order.totalOrderPrice) + discount;
  const lines = (order.listOrder ?? []).filter(
    (l) => num(l.campaignUnitDiscount) > 0 || num(l.freeQuantity) > 0,
  );

  return (
    <div className="bg-purple-50 border border-purple-200 rounded p-2 my-2 space-y-1">
      <p className="font-semibold text-purple-800 text-xs uppercase tracking-wider">
        📣 Remise publicité (Home-ads)
      </p>
      <MoneyRow label="Prix articles avant remise" value={original} currency={cur} tone="text-gray-500 line-through" />
      <MoneyRow label="Remise publicité" value={discount} currency={cur} tone="text-red-600" sign="-" />
      <MoneyRow label="Prix articles après remise" value={num(order.totalOrderPrice)} currency={cur} bold />
      {onDone && <CampaignEditPanel order={order as unknown as CampaignEditableOrder} onDone={onDone} />}

      {lines.length > 0 && (
        <div className="bg-white rounded border border-purple-100 p-1.5 space-y-0.5">
          {lines.map((l, i) => (
            <div key={i} className="flex justify-between text-[11px] text-gray-600">
              <span className="truncate pr-2">
                {l.title} × {l.qentity} ({num(l.campaignRestaurantShare)}% resto)
                {num(l.freeQuantity) > 0 && (
                  <span className="ml-1 rounded bg-purple-600 px-1 text-[10px] font-bold text-white">
                    1 acheté = 1 offert · {num(l.paidQuantity)} payé + {num(l.freeQuantity)} offert
                  </span>
                )}
              </span>
              <span className="text-red-500 whitespace-nowrap">
                -
                {num(l.freeQuantity) > 0
                  ? Math.round(num(l.originalLineTotal) - num(l.finalLineTotal))
                  : Math.round(num(l.campaignUnitDiscount) * num(l.qentity))}{" "}
                {cur}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-1 border-t border-purple-200 space-y-0.5">
        <MoneyRow label="À la charge du restaurant" value={storeShare} currency={cur} tone="text-red-500" sign="-" />
        <MoneyRow label="À la charge de l'application" value={appShare} currency={cur} tone="text-blue-600" />
      </div>
      <p className="text-[11px] text-purple-700 italic">
        * Commission calculée après la remise. La part de l&apos;application ({Math.round(appShare)} {cur}) est
        payée au restaurant par le chauffeur, puis déduite de la dette du chauffeur.
      </p>
    </div>
  );
}

/** نفس حساب الخادم (completedOrder) وتطبيق السائق */
function DriverSettlementBox({ order }: { order: Order | null | undefined }) {
  if (!order) return null;
  const cur = order.currency;
  const collect = num(order.grandTotal);
  const payRestaurant =
    num(order.totalOrderPrice) -
    num(order.taxAmount) -
    num(order.storeShareAmount) -
    num(order.storeDiscountShareAmount) -
    num(order.storTotalpromo) -
    // حصة المطعم من كاش باك الزبون: تُقتطع من دفع المطعم
    num(order.storeCashbackShareAmount) +
    num(order.campaignPlatformShare);
  const appCredit =
    num(order.offerfee) +
    num(order.appTotalpromo) +
    num(order.diffDiscounted) +
    num(order.platformShareAmount) +
    num(order.platformDiscountShareAmount) +
    num(order.campaignPlatformShare) +
    // diffPromoCode (إجمالي البرومو) لا يُعوَّض: حصة التطبيق appTotalpromo فقط
    num(order.deliveryCost) +
    // نفس bulek_backend driver_handler.order.ts (dec_balance)
    num(order.appOfferDiscount) +
    num(order.stampPlatformShare) +
    num(order.referralDeliveryDiscount);
  // + حصة المطعم من الكاش باك ومساهمتو في الطابع: بقاو مع السائق، يتسترجعو من رصيده
  const driverDebt =
    num(order.totalFeePlatform) - appCredit + num(order.storeCashbackShareAmount) + num(order.stampContribution);
  const cashFromClient = order.cashToCollect != null ? num(order.cashToCollect) : Math.max(0, collect - num(order.walletUsed));
  const driverGain = collect - payRestaurant - driverDebt;

  return (
    <div className="bg-sky-50 border border-sky-200 rounded p-2 my-2 space-y-1">
      <p className="font-semibold text-sky-800 text-xs uppercase tracking-wider">🛵 Règlement chauffeur</p>
      <MoneyRow label="Encaissé du client" value={collect} currency={cur} />
      {num(order.appOfferDiscount) > 0 && (
        <MoneyRow label="Offre de l'app (déjà déduite, payée par l'app)" value={num(order.appOfferDiscount)} currency={cur} tone="text-green-700" />
      )}
      {num(order.stampDiscount) > 0 && (
        <MoneyRow label="Carte de fidélité (déjà déduite)" value={num(order.stampDiscount)} currency={cur} tone="text-green-700" />
      )}
      {num(order.referralDeliveryDiscount) > 0 && (
        <MoneyRow label="Bon de parrainage livraison (déjà déduit, payé par l'app)" value={num(order.referralDeliveryDiscount)} currency={cur} tone="text-green-700" />
      )}
      <div dir="rtl" className="bg-white border border-sky-300 rounded px-2 py-1">
        <MoneyRow label="الكاش اللي يخلصو الزبون" value={cashFromClient} currency={cur} bold />
      </div>
      {/* محفظة الكاش باك: جزء دفعه الزبون من محفظته → يُضاف لمحفظة المستحقات للسائق */}
      {num(order.walletUsed) > 0 && (
        <div className="pl-3 space-y-0.5">
          <MoneyRow label="• en espèces" value={num(order.cashToCollect)} currency={cur} />
          <MoneyRow
            label="• via cashback client → solde remboursement chauffeur"
            value={num(order.walletUsed)}
            currency={cur}
            tone="text-purple-700"
          />
        </div>
      )}
      <MoneyRow label="Payé au restaurant" value={payRestaurant} currency={cur} tone="text-red-500" sign="-" />
      <MoneyRow label="Frais plateforme" value={num(order.totalFeePlatform)} currency={cur} tone="text-red-500" sign="-" />
      {num(order.storeCashbackShareAmount) > 0 && (
        <MoneyRow
          label="Cashback part restaurant (gardé par le chauffeur → débité de son solde)"
          value={num(order.storeCashbackShareAmount)}
          currency={cur}
          tone="text-red-500"
          sign="-"
        />
      )}
      {appCredit > 0 && (
        <MoneyRow label="Pris en charge par l'app" value={appCredit} currency={cur} tone="text-green-700" sign="+" />
      )}
      {num(order.campaignPlatformShare) > 0 && (
        <p className="text-[11px] text-sky-700 italic">
          * dont part app remise publicité : {Math.round(num(order.campaignPlatformShare))} {cur}
        </p>
      )}
      {num(order.deliveryCost) > 0 && (
        <p className="text-[11px] text-sky-700 italic">
          * dont soutien livraison (boost) : {Math.round(num(order.deliveryCost))} {cur}
        </p>
      )}
      <div className="border-t border-dashed border-sky-300 pt-1">
        <MoneyRow
          label={driverDebt >= 0 ? "Dette chauffeur envers l'app" : "L'app doit au chauffeur"}
          value={Math.abs(driverDebt)}
          currency={cur}
          tone={driverDebt >= 0 ? "text-red-600" : "text-green-700"}
          bold
        />
        <MoneyRow label="Gain net chauffeur" value={driverGain} currency={cur} tone="text-green-700" bold />
      </div>
      {num(order.cashbackEarned) > 0 && (
        <div className="text-[11px] text-purple-700 space-y-0.5">
          <p className="italic">
            🎁 Cashback gagné par le client : {Math.round(num(order.cashbackEarned))} {cur}
          </p>
          {/* الطلبات القديمة بلا تفصيل = كله من التطبيق */}
          {num(order.storeCashbackEarned) > 0 || num(order.appCashbackEarned) > 0 ? (
            <p>
              Payé par l&apos;app : {Math.round(num(order.appCashbackEarned))} {cur} · Payé par le restaurant :{" "}
              <b>{Math.round(num(order.storeCashbackEarned))} {cur}</b>
              {num(order.storeCashbackEarned) > 0 && " (déduit du paiement restaurant)"}
            </p>
          ) : (
            <p>Payé par l&apos;app</p>
          )}
        </div>
      )}
    </div>
  );
}

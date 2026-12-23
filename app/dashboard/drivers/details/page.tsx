"use client";

import React, { useState, useEffect, Suspense } from "react";
import DriverScoreCard from "./DriverScoreCard";
import { useParams, useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  Wallet,
  History,
  ShieldCheck,
  Phone,
  MapPin,
  ChevronRight,
  Calendar,
  CreditCard,
  Clock,
  Zap,
} from "lucide-react";
import {
  GetAmountList,
  GetDriverDetailes,
} from "./api/GetDetailesDriver";
import { AmountItem, PaymentInfo } from "@/app/types/PaymentInfo";
import { DriverData } from "@/app/types/Drivers";
import { PageShimmer } from "../../orders/details/components/shimmerPage";
import { useUser } from "@/app/context/UserContext";
import { dashPost } from "@/lib/dashApi";
import DriverAccount from "./DriverAccount";

export default function Page() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <DetailsContent />
    </Suspense>
  );
}

const DetailsContent = () => {
  const { user } = useUser();
  // const { driverId } = useParams();
  const searchParams = useSearchParams();
  const driverId = searchParams.get("id");
  console.log(driverId);

  console.log(driverId);

  const validOrderId = driverId as string;

  const [listPayement, setlistPayement] = useState<PaymentInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [listAmount, setListAmount] = useState<AmountItem[]>([]);
  const [driverDetailes, setDriverDetailes] = useState<DriverData | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState<AmountItem | null>(null);
  // مبلغ حر (≥ 500) — web_backend service/driver_topup.ts
  const [customMode, setCustomMode] = useState(false);
  const [customAmount, setCustomAmount] = useState("");
  const [sending, setSending] = useState(false);
  const [topupMsg, setTopupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // requestId واحد لكل نافذة تأكيد: النقر المزدوج لا يشحن مرتين
  const [requestId, setRequestId] = useState("");

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    GetDriverDetailes(
      validOrderId,
      setlistPayement,
      setLoading,
      setDriverDetailes,
    );
    GetAmountList(setListAmount);
  }, [user, validOrderId]);

  const MIN_CUSTOM = 500;
  const customValue = Math.floor(Number(customAmount) || 0);
  const customValid = Number.isInteger(Number(customAmount)) && customValue >= MIN_CUSTOM && customValue <= 100000;

  const openConfirm = (amount: AmountItem | null) => {
    setSelectedAmount(amount);
    setCustomMode(amount === null);
    setTopupMsg(null);
    setRequestId(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    setOpenDialog(true);
  };

  const ERR: Record<string, string> = {
    INSUFFICIENT_BALANCE: "رصيدك غير كافٍ لهذا الشحن",
    INVALID_CUSTOM_AMOUNT: "المبلغ يجب أن يكون عدداً صحيحاً بين 500 و 100000",
    INVALID_AMOUNT: "مبلغ غير صالح",
    INVALID_REQUEST: "طلب غير صالح، أعد المحاولة",
    NOT_FOUND: "السائق غير موجود",
    FORBIDDEN: "ليست لديك صلاحية",
    REASON_REQUIRED: "السبب مطلوب",
    ALREADY_REVERSED: "أُلغي هذا الشحن من قبل",
    NOT_OWNER: "يلغيه من قام بالشحن أو المسؤول الأعلى",
    TOO_LATE: "انتهت مهلة الإلغاء (24 ساعة) — تواصل مع المسؤول الأعلى",
    NOT_REVERSIBLE: "هذه العملية لا تُلغى من هنا",
  };

  const handleRecharge = async () => {
    if (!driverDetailes || sending) return;
    if (customMode && !customValid) {
      setTopupMsg({ ok: false, text: ERR.INVALID_CUSTOM_AMOUNT });
      return;
    }
    setSending(true);
    const r = await dashPost<{ total: number; balance: number }>("/dash/topUpDriver", {
      driverId: driverDetailes._id,
      requestId,
      ...(customMode ? { customAmount: customValue } : { amountId: selectedAmount?.id }),
    });
    setSending(false);
    if (r?.status) {
      setOpenDialog(false);
      setCustomAmount("");
      setTopupMsg({ ok: true, text: r.code === "ALREADY_DONE" ? "تمت العملية من قبل" : `تم شحن ${r.result?.total ?? ""} DZD` });
      GetDriverDetailes(validOrderId, setlistPayement, () => undefined, setDriverDetailes);
    } else setTopupMsg({ ok: false, text: (r?.code && ERR[r.code]) || "فشل الشحن" });
  };

  const reverse = async (trip: PaymentInfo & { kind?: string; reversedAt?: string | null }) => {
    if (!driverDetailes) return;
    const reason = prompt(`إلغاء شحن ${trip.balance} DZD — اكتب السبب:`);
    if (reason === null) return;
    if (!reason.trim()) {
      setTopupMsg({ ok: false, text: ERR.REASON_REQUIRED });
      return;
    }
    const r = await dashPost<{ reversed: number }>("/dash/reverseDriverTopUp", {
      driverId: driverDetailes._id,
      historyId: trip._id,
      reason: reason.trim(),
    });
    if (r?.status) {
      setTopupMsg({ ok: true, text: `أُلغي الشحن (${r.result?.reversed ?? trip.balance} DZD)` });
      GetDriverDetailes(validOrderId, setlistPayement, () => undefined, setDriverDetailes);
    } else setTopupMsg({ ok: false, text: (r?.code && ERR[r.code]) || "فشل الإلغاء" });
  };

  if (loading) return <PageShimmer />;

  return (
    <div
      className="bg-white min-h-screen text-gray-800 font-sans max-w-4xl mx-auto p-4 md:py-12"
      dir="ltr"
    >
      {/* 1. Header: Minimalist */}
      <header className="flex flex-col md:flex-row items-center gap-6 mb-12 border-b border-gray-50 pb-10">
        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center text-2xl font-bold text-gray-400">
          {driverDetailes?.firstName?.charAt(0)}
        </div>
        <div className="text-center md:text-left grow">
          <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
            <h1 className="text-2xl font-bold text-gray-900">
              {driverDetailes?.firstName} {driverDetailes?.lastName}
            </h1>
            <ShieldCheck size={18} className="text-green-500" />
          </div>
          <div className="flex flex-wrap justify-center md:justify-start gap-4 text-gray-500 text-sm">
            <span className="flex items-center gap-1.5">
              <Phone size={14} /> {driverDetailes?.phoneNumber}
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin size={14} /> {driverDetailes?.ville}
            </span>
          </div>
        </div>

        {/* Simple Balance Card */}
        <div className="bg-gray-50 px-8 py-4 rounded-2xl text-center md:text-right border border-gray-100">
          <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-1">
            Current Balance
          </p>
          <p className="text-2xl font-black text-gray-900">
            {driverDetailes?.balance}{" "}
            <span className="text-xs font-normal">DZD</span>
          </p>
        </div>
      </header>

      {/* إدارة الحساب: تعديل البيانات، الوثائق، تعطيل / تفعيل */}
      {driverDetailes?._id && (
        <DriverAccount
          driver={driverDetailes}
          onChanged={(patch) => setDriverDetailes((d) => (d ? { ...d, ...patch } : d))}
        />
      )}

      {driverDetailes?._id && <DriverScoreCard driverId={String(driverDetailes._id)} />}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
        {/* 2. Quick Recharge: Modern Chips Style */}
        <section className="md:col-span-1">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Zap size={16} className="text-orange-500 fill-orange-500" />{" "}
              Quick Recharge
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {listAmount.map((amount) => (
              <button
                key={amount.id}
                onClick={() => openConfirm(amount)}
                className="relative group flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-gray-50 bg-gray-50/30 hover:border-orange-500 hover:bg-white hover:shadow-md transition-all duration-200 overflow-hidden"
              >
                {/* الدائرة الخلفية التأثيرية عند التحويم */}
                <div className="absolute -right-2 -top-2 w-12 h-12 bg-orange-500/5 rounded-full group-hover:scale-[3] transition-transform duration-500" />

                <span className="text-lg font-black text-gray-900 group-hover:text-orange-600 transition-colors">
                  {amount.amount}
                </span>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">
                  DZD{amount.bonus > 0 ? ` +${amount.bonus}` : ""}
                </span>
              </button>
            ))}

            <button
              onClick={() => openConfirm(null)}
              className="col-span-2 mt-2 p-3 text-[11px] font-bold text-gray-600 border border-dashed border-gray-300 rounded-xl hover:bg-gray-50 transition-colors"
            >
              مبلغ آخر (500 DZD على الأقل)
            </button>
          </div>
          {topupMsg && (
            <p className={`mt-3 text-xs font-bold ${topupMsg.ok ? "text-green-700" : "text-red-600"}`} dir="rtl">
              {topupMsg.text}
            </p>
          )}
          <div>
          </div>
        </section>

        {/* 3. Activity: Simple List */}
        <section className="md:col-span-2">
          <h3 className="text-sm font-bold text-gray-900 mb-5 flex items-center gap-2">
            <Clock size={16} /> Recent Activity
          </h3>
          <div className="divide-y divide-gray-50">
            {listPayement.length > 0 ? (
              listPayement.map((trip, idx) => (
                <div
                  key={idx}
                  className="py-4 flex items-center justify-between hover:bg-gray-50 transition-colors px-2 rounded-lg"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-gray-50 relative overflow-hidden border border-gray-100">
                      <Image
                        src={trip.image || "/default.png"}
                        alt="store"
                        fill
                        className="object-cover opacity-80"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        {trip.nameEtabliss}
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        {trip.createdAt}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-sm font-bold ${trip.typeOperation === "Recharge" ? "text-blue-600" : "text-gray-900"}`}
                    >
                      {trip.typeOperation === "add" ? "+" : ""}
                      {trip.balance}
                    </p>
                    <p className="text-[10px] text-gray-400 uppercase tracking-tighter">
                      {trip.typeOperation}
                    </p>
                    {(trip as PaymentInfo & { kind?: string }).kind === "admin_topup" &&
                      ((trip as PaymentInfo & { reversedAt?: string | null }).reversedAt ? (
                        <p className="text-[10px] font-bold text-gray-400">أُلغي</p>
                      ) : (
                        <button
                          onClick={() => reverse(trip)}
                          className="mt-1 text-[10px] font-bold text-red-600 hover:underline"
                        >
                          إلغاء الشحن
                        </button>
                      ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-gray-400 text-sm italic">
                No recent activity found.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* 4. Simple Modal */}
      {openDialog && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 w-full max-w-sm shadow-xl border border-gray-100 text-center animate-in fade-in zoom-in-95 duration-200">
            <h2 className="text-lg font-bold text-gray-900 mb-2" dir="rtl">
              تأكيد الشحن
            </h2>
            {customMode ? (
              <div className="mb-6" dir="rtl">
                <input
                  type="number"
                  min={MIN_CUSTOM}
                  step={1}
                  autoFocus
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="مثال: 1500"
                  className="w-full text-center text-2xl font-black bg-gray-50 border border-gray-200 rounded-xl px-3 py-3 focus:outline-none focus:ring-2 focus:ring-gray-900"
                />
                <p className={`mt-2 text-xs ${customAmount && !customValid ? "text-red-600 font-bold" : "text-gray-400"}`}>
                  500 DZD على الأقل (حتى 100000)، عدد صحيح
                </p>
              </div>
            ) : (
              <p className="text-gray-500 text-sm mb-6" dir="rtl">
                شحن{" "}
                <span className="font-bold text-gray-900">
                  {(selectedAmount?.amount ?? 0) + (selectedAmount?.bonus ?? 0)} DZD
                </span>
                {selectedAmount?.bonus ? ` (${selectedAmount.amount} + بونص ${selectedAmount.bonus})` : ""} لـ{" "}
                {driverDetailes?.firstName}؟
              </p>
            )}
            {user?.role !== "super_admin" && (
              <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mb-4" dir="rtl">
                يُخصم من رصيدك:{" "}
                <b>{customMode ? customValue || 0 : (selectedAmount?.amount ?? 0) + (selectedAmount?.bonus ?? 0)} DZD</b>
              </p>
            )}
            {topupMsg && !topupMsg.ok && (
              <p className="text-xs font-bold text-red-600 mb-3" dir="rtl">
                {topupMsg.text}
              </p>
            )}
            <div className="flex flex-col gap-2">
              <button
                onClick={handleRecharge}
                disabled={sending || (customMode && !customValid)}
                className="w-full py-3 bg-gray-900 text-white rounded-xl font-bold text-sm hover:bg-black transition-colors disabled:opacity-40"
              >
                {sending ? "..." : "تأكيد الشحن"}
              </button>
              <button
                onClick={() => setOpenDialog(false)}
                className="w-full py-3 text-gray-400 font-semibold text-sm hover:text-gray-600 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

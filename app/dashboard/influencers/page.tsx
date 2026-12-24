"use client";

import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";

/**
 * أكواد المؤثرين (أفلييت): إنشاء كود + تقرير الأداء والعمولات.
 * web_backend service/affiliate.service.ts — التحقق والعمولة في bulek_backend service/affiliate.ts
 */

interface Row {
  id: string;
  code: string;
  trackingToken?: string;
  discountType?: string;
  value?: number;
  maxDiscountAmount?: number;
  foodPercent?: number;
  minOrderAmount?: number;
  influencerName: string;
  influencerPhone: string;
  discount: string;
  commissionPerOrder: number;
  uses: number;
  completed: number;
  cancelled: number;
  active: number;
  sales: number;
  earned: number;
  paid: number;
  owed: number;
  maxUsesTotal: number;
  expiresAt: string | null;
  isActive: boolean;
}

/** زر نسخ رابط التتبع العام للمؤثر (bulekeats.com/track/TOKEN) */
function CopyTrackLink({ token }: { token?: string }) {
  const [done, setDone] = useState(false);
  if (!token) return null;
  const copy = async () => {
    // الرابط على موقع التطبيق (bulekeatsSite: app/track/[token])
    const url = `${process.env.NEXT_PUBLIC_TRACK_BASE_URL || "https://bulekeats.com"}/track/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      window.prompt("انسخ الرابط:", url);
    }
  };
  return (
    <button
      onClick={copy}
      className={`mt-1 text-[11px] font-bold px-2 py-0.5 rounded-lg border ${done ? "border-green-300 text-green-700 bg-green-50" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
    >
      {done ? "✓ نُسخ" : "🔗 نسخ رابط التتبع"}
    </button>
  );
}

const ERR: Record<string, string> = {
  BAD_CODE: "الكود: 3 إلى 20 حرفاً لاتينياً أو أرقام",
  NO_NAME: "اكتب اسم المؤثر",
  BAD_TYPE: "نوع الخصم غير صالح",
  BAD_VALUE: "قيمة الخصم غير صالحة",
  BAD_EXPIRY: "تاريخ الانتهاء يجب أن يكون في المستقبل",
  CODE_EXISTS: "هذا الكود موجود مسبقاً",
  BAD_PROMO: "الكود غير موجود",
  BAD_AMOUNT: "مبلغ غير صالح",
  MORE_THAN_OWED: "المبلغ أكبر من المستحق",
};
const DA = (n: number) => `${n.toLocaleString("fr-DZ")} DA`;
const discountLabel = (d: string) => (d === "FREE_DELIVERY" ? "🚚 توصيل مجاني" : d.endsWith("%") ? `🍔 ${d} على الأكل` : `🚚 -${d} توصيل`);

export default function InfluencersPage() {
  const [days, setDays] = useState(0);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [edit, setEdit] = useState<Row | null>(null);
  const [pay, setPay] = useState<Row | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    const r = await dashPost<{ rows: Row[] }>("/dash/affiliateReport", { days });
    if (r?.status && r.result) {
      setRows(r.result.rows);
      setError("");
    } else setError("فشل التحميل");
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (row: Row) => {
    await dashPost("/dash/setAffiliateActive", { promoId: row.id, isActive: !row.isActive });
    load();
  };

  const totals = (rows ?? []).reduce(
    (t, r) => ({ uses: t.uses + r.uses, completed: t.completed + r.completed, earned: t.earned + r.earned, owed: t.owed + r.owed }),
    { uses: 0, completed: 0, earned: 0, owed: 0 },
  );

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <h1 className="text-xl font-black text-gray-900">🎤 أكواد المؤثرين</h1>
        <button onClick={() => setShowForm(true)} className="px-4 py-2 rounded-full bg-red-600 text-white text-sm font-bold">
          + كود جديد
        </button>
        <div className="ms-auto flex bg-white border border-gray-200 rounded-full p-1">
          {[0, 7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`px-3 py-1.5 rounded-full text-sm font-bold ${days === d ? "bg-black text-white" : "text-gray-600"}`}>
              {d === 0 ? "الكل" : `${d} يوماً`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <Kpi label="استعمالات" v={totals.uses} />
        <Kpi label="طلبات مُسلّمة" v={totals.completed} />
        <Kpi label="عمولات مكتسبة" v={DA(totals.earned)} />
        <Kpi label="مستحق للدفع" v={DA(totals.owed)} red />
      </div>

      {error && <p className="text-red-600 font-bold text-sm mb-3">{error}</p>}

      <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="text-start p-3">الكود / المؤثر</th>
              <th className="p-3">الخصم</th>
              <th className="p-3">العمولة/طلب</th>
              <th className="p-3">استعمالات</th>
              <th className="p-3">✅ مُسلّمة</th>
              <th className="p-3">❌ ملغاة</th>
              <th className="p-3">⏳ جارية</th>
              <th className="p-3">مكتسب</th>
              <th className="p-3">مدفوع</th>
              <th className="p-3">مستحق</th>
              <th className="p-3">الحالة</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {!rows && (
              <tr>
                <td colSpan={12} className="p-4 text-gray-400">…</td>
              </tr>
            )}
            {rows?.length === 0 && (
              <tr>
                <td colSpan={12} className="p-4 text-gray-400">لا توجد أكواد بعد</td>
              </tr>
            )}
            {rows?.map((r) => (
              <tr key={r.id} className="border-t border-gray-50">
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <span className="font-black tracking-wide">{r.code}</span>
                    <button onClick={() => setEdit(r)} title="تعديل" className="px-2 py-0.5 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-bold">
                      ✏️ تعديل
                    </button>
                  </div>
                  <div className="text-gray-500 text-xs">
                    {r.influencerName}
                    {r.influencerPhone && ` · ${r.influencerPhone}`}
                  </div>
                  {r.expiresAt && <div className="text-gray-400 text-[11px]">ينتهي {new Date(r.expiresAt).toLocaleDateString("ar-DZ")}</div>}
                  <CopyTrackLink token={r.trackingToken} />
                </td>
                <td className="p-3 text-center whitespace-nowrap">{discountLabel(r.discount)}</td>
                <td className="p-3 text-center">{DA(r.commissionPerOrder)}</td>
                <td className="p-3 text-center">
                  {r.uses}
                  {r.maxUsesTotal > 0 && <span className="text-gray-400"> / {r.maxUsesTotal}</span>}
                </td>
                <td className="p-3 text-center font-bold text-green-700">{r.completed}</td>
                <td className="p-3 text-center text-gray-500">{r.cancelled}</td>
                <td className="p-3 text-center text-amber-600">{r.active}</td>
                <td className="p-3 text-center">{DA(r.earned)}</td>
                <td className="p-3 text-center">{DA(r.paid)}</td>
                <td className="p-3 text-center font-black text-red-600">{DA(r.owed)}</td>
                <td className="p-3 text-center">
                  <button onClick={() => toggle(r)} className={`px-2.5 py-1 rounded-full text-xs font-bold ${r.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                    {r.isActive ? "مفعّل" : "متوقف"}
                  </button>
                </td>
                <td className="p-3 text-center">
                  <button disabled={r.owed <= 0} onClick={() => setPay(r)} className="px-3 py-1.5 rounded-full bg-black text-white text-xs font-bold disabled:bg-gray-200 disabled:text-gray-400">
                    سجّل دفع
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-3">
        العمولة تُحتسب فقط عند تسليم الطلب، مرة واحدة لكل طلب. الطلبات الملغاة لا تُحتسب. الكود صالح لأول طلب فقط، وكود مؤثر واحد لكل زبون / جهاز / رقم هاتف.
      </p>

      {showForm && (
        <CreateModal
          onClose={() => setShowForm(false)}
          onDone={() => {
            setShowForm(false);
            load();
          }}
        />
      )}
      {edit && (
        <CreateModal
          edit={edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            load();
          }}
        />
      )}
      {pay && (
        <PayModal
          row={pay}
          onClose={() => setPay(null)}
          onDone={() => {
            setPay(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function Kpi({ label, v, red }: { label: string; v: string | number; red?: boolean }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 text-center">
      <div className={`text-xl font-black ${red ? "text-red-600" : "text-gray-900"}`}>{v}</div>
      <div className="text-xs text-gray-500 mt-1">{label}</div>
    </div>
  );
}

const input = "w-full border border-gray-300 rounded-xl p-2.5 mt-1 mb-3";

function CreateModal({ onClose, onDone, edit }: { onClose: () => void; onDone: () => void; edit?: Row }) {
  const inMonth = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
  const n = (v?: number) => (v ? String(v) : "");
  const [f, setF] = useState(
    edit
      ? {
          code: edit.code,
          influencerName: edit.influencerName,
          influencerPhone: edit.influencerPhone,
          discountType: edit.discountType ?? "FREE_DELIVERY",
          value: n(edit.value),
          maxDiscountAmount: n(edit.maxDiscountAmount),
          foodPercent: n(edit.foodPercent),
          commissionPerOrder: String(edit.commissionPerOrder),
          expiresAt: edit.expiresAt ? edit.expiresAt.slice(0, 10) : inMonth,
          maxUsesTotal: n(edit.maxUsesTotal),
          minOrderAmount: n(edit.minOrderAmount),
        }
      : {
          code: "",
          influencerName: "",
          influencerPhone: "",
          discountType: "FREE_DELIVERY",
          value: "",
          maxDiscountAmount: "",
          foodPercent: "",
          commissionPerOrder: "100",
          expiresAt: inMonth,
          maxUsesTotal: "",
          minOrderAmount: "",
        },
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setBusy(true);
    setMsg("");
    const r = await dashPost<{ code: string }>(edit ? "/dash/updateAffiliateCode" : "/dash/addAffiliateCode", {
      ...f,
      ...(edit ? { promoId: edit.id } : {}),
      value: Number(f.value) || 0,
      maxDiscountAmount: Number(f.maxDiscountAmount) || 0,
      foodPercent: f.discountType === "PERCENT" ? 0 : Number(f.foodPercent) || 0,
      commissionPerOrder: Number(f.commissionPerOrder) || 0,
      maxUsesTotal: Number(f.maxUsesTotal) || 0,
      minOrderAmount: Number(f.minOrderAmount) || 0,
      expiresAt: new Date(`${f.expiresAt}T23:59:59`).toISOString(),
    });
    setBusy(false);
    if (r?.status) onDone();
    else setMsg(ERR[r?.code ?? ""] ?? "فشل الحفظ");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-black text-lg mb-4">{edit ? `✏️ تعديل ${edit.code}` : "🎤 كود مؤثر جديد"}</h2>
        <div className="grid grid-cols-2 gap-x-3">
          <label className="text-sm font-bold col-span-2">
            الكود
            <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })} placeholder="MOHA" className={`${input} font-black tracking-wider`} />
          </label>
          <label className="text-sm font-bold">
            اسم المؤثر
            <input value={f.influencerName} onChange={set("influencerName")} className={input} />
          </label>
          <label className="text-sm font-bold">
            الهاتف
            <input value={f.influencerPhone} onChange={set("influencerPhone")} className={input} dir="ltr" />
          </label>
          <label className="text-sm font-bold col-span-2">
            نوع الخصم للزبون
            <select value={f.discountType} onChange={set("discountType")} className={input}>
              <option value="FREE_DELIVERY">🚚 توصيل مجاني (100%)</option>
              <option value="PERCENT">🍔 نسبة على الأكل</option>
              <option value="DELIVERY_FIXED">🚚 مبلغ ثابت على التوصيل</option>
            </select>
          </label>
          {f.discountType !== "PERCENT" && (
            <>
              <label className="text-sm font-bold">
                + تخفيض على الأكل % (اختياري)
                <input type="number" min={0} max={100} value={f.foodPercent} onChange={set("foodPercent")} placeholder="0 = بلا" className={input} />
              </label>
              <label className="text-sm font-bold">
                حد أقصى لتخفيض الأكل DA
                <input type="number" value={f.maxDiscountAmount} onChange={set("maxDiscountAmount")} placeholder="0 = بلا حد" className={input} />
              </label>
              <p className="col-span-2 -mt-2 mb-3 text-[11px] text-gray-500">
                كي المحل عندو توصيل مجاني أوتوماتيكي، التخفيض على الأكل هو اللي يخلّي الزبون يكتب الكود. والطلبية تتسجل باسم المؤثر حتى كي الخصم 0.
              </p>
            </>
          )}
          {f.discountType !== "FREE_DELIVERY" && (
            <>
              <label className="text-sm font-bold">
                {f.discountType === "PERCENT" ? "النسبة %" : "المبلغ DA"}
                <input type="number" value={f.value} onChange={set("value")} className={input} />
              </label>
              {f.discountType === "PERCENT" ? (
                <label className="text-sm font-bold">
                  حد أقصى للخصم DA
                  <input type="number" value={f.maxDiscountAmount} onChange={set("maxDiscountAmount")} placeholder="0 = بلا حد" className={input} />
                </label>
              ) : (
                <div />
              )}
            </>
          )}
          <label className="text-sm font-bold col-span-2">
            عمولة المؤثر لكل طلب مُسلَّم (DA)
            <div className="flex gap-2 mt-1 mb-3">
              {[100, 150, 200].map((v) => (
                <button key={v} type="button" onClick={() => setF({ ...f, commissionPerOrder: String(v) })} className={`px-3 py-2 rounded-xl border text-sm font-bold ${f.commissionPerOrder === String(v) ? "bg-black text-white border-black" : "border-gray-300"}`}>
                  {v}
                </button>
              ))}
              <input type="number" value={f.commissionPerOrder} onChange={set("commissionPerOrder")} className="flex-1 border border-gray-300 rounded-xl p-2.5" />
            </div>
          </label>
          <label className="text-sm font-bold">
            ينتهي في
            <input type="date" value={f.expiresAt} onChange={set("expiresAt")} className={input} />
          </label>
          <label className="text-sm font-bold">
            حد الاستعمالات
            <input type="number" value={f.maxUsesTotal} onChange={set("maxUsesTotal")} placeholder="0 = بلا حد" className={input} />
          </label>
          <label className="text-sm font-bold col-span-2">
            أقل مبلغ للطلب DA
            <input type="number" value={f.minOrderAmount} onChange={set("minOrderAmount")} placeholder="0" className={input} />
          </label>
        </div>
        <p className="text-xs text-gray-400 mb-3">صالح لأول طلب فقط. لا يظهر في قائمة العروض العامة في التطبيق.</p>
        {msg && <p className="text-sm font-bold text-red-600 mb-3">{msg}</p>}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-full font-bold text-gray-700">إلغاء</button>
          <button onClick={save} disabled={busy || !f.code || !f.influencerName} className="px-5 py-2 rounded-full bg-red-600 text-white font-bold disabled:bg-gray-200 disabled:text-gray-400">
            {busy ? "…" : edit ? "حفظ" : "إنشاء"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PayModal({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(String(row.owed));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await dashPost("/dash/affiliatePayout", { promoId: row.id, amount: Number(amount) || 0 });
    setBusy(false);
    if (r?.status) onDone();
    else setMsg(ERR[r?.code ?? ""] ?? "فشل الحفظ");
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-sm p-5" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-black text-lg mb-1">💸 دفع لـ {row.influencerName}</h2>
        <p className="text-sm text-gray-500 mb-4">
          الكود {row.code} · المستحق {DA(row.owed)}
        </p>
        <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={input} />
        {msg && <p className="text-sm font-bold text-red-600 mb-3">{msg}</p>}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-full font-bold text-gray-700">إلغاء</button>
          <button onClick={save} disabled={busy} className="px-5 py-2 rounded-full bg-black text-white font-bold disabled:bg-gray-200">
            {busy ? "…" : "تأكيد الدفع"}
          </button>
        </div>
      </div>
    </div>
  );
}

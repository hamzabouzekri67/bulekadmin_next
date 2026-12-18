"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { dashPost } from "@/lib/dashApi";

/**
 * برنامج بطاقة الطوابع لمحل واحد (super_admin) = العقد مع المحل:
 * البداية، النهاية، ساعات الطوابع في النهار، النسب، طريقة الدفع، وحق المحل.
 * فارغ = الإعداد العام (صفحة «بطاقة الطوابع»). يقراها bulek_backend (service/stamp_card).
 */
type FundMode = "per_order" | "on_redeem";
type S = {
  enabled: boolean;
  percent: number | null;
  platformShare: number | null;
  fundMode: FundMode | null;
  startAt: string | null;
  endAt: string | null;
  stoppedAt: string | null;
  dailyFrom: string | null;
  dailyTo: string | null;
  credit: number;
};

const ERR: Record<string, string> = {
  END_BEFORE_START: "النهاية لازم تكون بعد البداية",
  HOURS_INCOMPLETE: "عمّر الساعتين (من / حتى) ولا خليهم فارغين",
  AMOUNT_TOO_HIGH: "المبلغ أكبر من حق المحل",
  NOTHING_TO_SAVE: "ما تبدّل والو",
};

/** ISO ← قيمة datetime-local (بتوقيت الجهاز) */
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);
const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("fr-DZ", { dateStyle: "medium", timeStyle: "short" }) : "—";
const days = (ms: number) => Math.max(0, Math.ceil(ms / 86_400_000));

/** نفس programOf في السيرفر (للعرض برك). redeemDays = 30 الافتراضي */
function phaseOf(s: S, redeemDays = 30): { label: string; cls: string } {
  const now = Date.now();
  const start = s.startAt ? new Date(s.startAt).getTime() : null;
  const stop = !s.enabled && s.stoppedAt ? new Date(s.stoppedAt).getTime() : null;
  const planned = s.endAt ? new Date(s.endAt).getTime() : null;
  const end = planned && stop ? Math.min(planned, stop) : planned ?? stop;
  if (!s.enabled && !stop) return { label: "⚪ مطفي", cls: "bg-gray-100 text-gray-600" };
  if (start && now < start) return { label: `🕒 مبرمج — يبدا بعد ${days(start - now)} يوم`, cls: "bg-blue-50 text-blue-700" };
  if (end && now >= end) {
    const until = end + redeemDays * 86_400_000;
    return now < until
      ? { label: `🟠 انتهى — الجوائز الجاهزة يتستعملو ${days(until - now)} يوم`, cls: "bg-amber-50 text-amber-700" }
      : { label: "⚫ انتهى", cls: "bg-gray-100 text-gray-600" };
  }
  return {
    label: end ? `🟢 جاري — باقي ${days(end - now)} يوم` : "🟢 جاري — بلا نهاية",
    cls: "bg-green-50 text-green-700",
  };
}

export default function StoreStampCard({ storeId }: { storeId: string }) {
  const [s, setS] = useState<S | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pay, setPay] = useState("");

  useEffect(() => {
    setS(null);
    dashPost<S>("/dash/storeStamp", { storeId }).then((r) => {
      if (r?.status && r.result) setS(r.result);
    });
  }, [storeId]);

  const call = async (path: string, body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    const r = await dashPost<S>(path, { storeId, ...body });
    setBusy(false);
    if (r?.status && r.result) {
      setS(r.result);
      setMsg({ ok: true, text: ok });
      return true;
    }
    const x = r as { code?: string; field?: string } | null;
    setMsg({
      ok: false,
      text: (x?.code && ERR[x.code]) || (x?.code === "INVALID_VALUE" ? `قيمة غير صحيحة (${x.field})` : "فشل الحفظ"),
    });
    return false;
  };

  const save = (next: S) =>
    call(
      "/dash/saveStoreStamp",
      {
        enabled: next.enabled,
        percent: next.percent,
        platformShare: next.platformShare,
        fundMode: next.fundMode,
        startAt: next.startAt,
        endAt: next.endAt,
        dailyFrom: next.dailyFrom,
        dailyTo: next.dailyTo,
      },
      "تم الحفظ",
    );

  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const inp = "mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm";

  if (!s) {
    return (
      <div dir="rtl" className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <Loader2 size={16} className="animate-spin text-gray-400" />
      </div>
    );
  }
  const ph = phaseOf(s);

  return (
    <div dir="rtl" className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-gray-800">🎟️ برنامج بطاقة الطوابع</div>
          <div className="text-xs text-gray-500">العقد مع المحل · الإعداد العام لازم يكون مشعّل تاني</div>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ph.cls}`}>{ph.label}</span>
      </div>

      {/* المدة */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs">
          <span className="font-semibold text-gray-700">البداية</span>
          <input
            type="datetime-local"
            className={inp}
            value={toLocal(s.startAt)}
            onChange={(e) => setS({ ...s, startAt: fromLocal(e.target.value) })}
          />
          <span className="mt-0.5 block text-[11px] text-gray-500">فارغ = من دوك</span>
        </label>
        <label className="text-xs">
          <span className="font-semibold text-gray-700">النهاية</span>
          <input
            type="datetime-local"
            className={inp}
            value={toLocal(s.endAt)}
            onChange={(e) => setS({ ...s, endAt: fromLocal(e.target.value) })}
          />
          <span className="mt-0.5 block text-[11px] text-gray-500">فارغ = بلا نهاية</span>
        </label>
      </div>

      {/* الساعات */}
      <div>
        <div className="text-xs font-semibold text-gray-700">ساعات الطوابع كل نهار</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span>من</span>
          <input
            type="time"
            className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm"
            value={s.dailyFrom ?? ""}
            onChange={(e) => setS({ ...s, dailyFrom: e.target.value || null })}
          />
          <span>حتى</span>
          <input
            type="time"
            className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm"
            value={s.dailyTo ?? ""}
            onChange={(e) => setS({ ...s, dailyTo: e.target.value || null })}
          />
          {(s.dailyFrom || s.dailyTo) && (
            <button type="button" className="text-gray-500 hover:underline" onClick={() => setS({ ...s, dailyFrom: null, dailyTo: null })}>
              كل النهار
            </button>
          )}
        </div>
        <span className="mt-0.5 block text-[11px] text-gray-500">
          {s.dailyFrom && s.dailyTo
            ? `الطلبيات من ${s.dailyFrom} حتى ${s.dailyTo} برك يجيبو طوابع. الجوائز الجاهزة يتستعملو في أي وقت.`
            : "فارغ = كل النهار. مثال 20:00 ← 02:00 يفوت نص الليل."}
        </span>
      </div>

      {/* النسب والدفع */}
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs">
          <span className="font-semibold text-gray-700">النسبة %</span>
          <input
            type="number"
            min={1}
            max={50}
            placeholder="العام"
            className={inp}
            value={s.percent ?? ""}
            onChange={(e) => setS({ ...s, percent: num(e.target.value) })}
          />
        </label>
        <label className="text-xs">
          <span className="font-semibold text-gray-700">حصة التطبيق %</span>
          <input
            type="number"
            min={0}
            max={100}
            placeholder="العام"
            className={inp}
            value={s.platformShare ?? ""}
            onChange={(e) => setS({ ...s, platformShare: num(e.target.value) })}
          />
        </label>
        <label className="col-span-2 text-xs">
          <span className="font-semibold text-gray-700">كيفاش يخلّص المحل الجائزة</span>
          <select
            className={inp}
            value={s.fundMode ?? ""}
            onChange={(e) => setS({ ...s, fundMode: (e.target.value || null) as FundMode | null })}
          >
            <option value="">العام</option>
            <option value="per_order">شوية مع كل طلبية (السائق يعطيه أقل)</option>
            <option value="on_redeem">دفعة وحدة كي يستعمل الزبون الجائزة</option>
          </select>
          <span className="mt-1 block text-[11px] text-gray-500">
            {s.fundMode === "per_order"
              ? "كل طلبية تجيب طابع: المحل ياخد أقل بحصتو من الطابع. طلبية الجائزة: ياخد ثمنو كامل."
              : s.fundMode === "on_redeem"
                ? "الطلبيات العادية: المحل ياخد ثمنو كامل. طلبية الجائزة: يتنقصلو حصتو من الجائزة كاملة."
                : "يتبع الإعداد العام (صفحة «بطاقة الطوابع»)."}
          </span>
        </label>
      </div>

      {/* الأزرار */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => save({ ...s, enabled: true })}
          disabled={busy}
          className="rounded-lg bg-[#e91818] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          {s.enabled ? "حفظ" : "حفظ وتشعيل"}
        </button>
        {s.enabled && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("إيقاف فوري؟ الطوابع يحبسو دوك، والجوائز الجاهزة يتستعملو 30 يوم.")) {
                void call("/dash/saveStoreStamp", { enabled: false }, "تم الإيقاف");
              }
            }}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 disabled:opacity-40"
          >
            إيقاف فوري
          </button>
        )}
        {!s.enabled && s.stoppedAt && <span className="text-xs text-gray-500">توقف: {fmt(s.stoppedAt)}</span>}
        {msg && <span className={`text-xs ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</span>}
      </div>

      {/* حق المحل */}
      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-gray-700">حق المحل عند Bulek</div>
            <div className="text-[11px] text-gray-500">
              مساهمات على بطاقات ما كملوش. يتنقص وحدو من المساهمات الجاية، ولا تخلّصو هنا.
            </div>
          </div>
          <div className="text-lg font-bold text-gray-800">{s.credit.toLocaleString("fr-DZ")} دج</div>
        </div>
        {s.credit > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={s.credit}
              placeholder={String(s.credit)}
              className="w-32 rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
              value={pay}
              onChange={(e) => setPay(e.target.value)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const amount = Number(pay || s.credit);
                if (!confirm(`تأكد بلي خلّصت المحل ${amount} دج (كاش ولا تحويل)؟`)) return;
                if (await call("/dash/payStoreStampCredit", { amount }, "تسجّل الدفع")) setPay("");
              }}
              className="rounded-lg bg-gray-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              تخلّص
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

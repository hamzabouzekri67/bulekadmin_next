"use client";
import { CalendarClock } from "lucide-react";

/** تاريخ ISO ↔ قيمة حقل datetime-local (بتوقيت الجهاز) */
export const isoToLocal = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const localToIso = (v: string) => (v ? new Date(v).toISOString() : null);

/** خطأ المدة (للتحقق قبل الحفظ) أو null */
export function durationError(enabled: boolean, start: string, end: string): string | null {
  if (!enabled || !end) return null;
  const e = new Date(end).getTime();
  if (e <= Date.now()) return "تاريخ نهاية العرض يجب أن يكون في المستقبل";
  if (e > Date.now() + 366 * 86_400_000) return "مدة العرض سنة كحد أقصى";
  if (start && new Date(start).getTime() >= e) return "تاريخ البداية يجب أن يسبق النهاية";
  return null;
}

/**
 * مدة العرض: دائم، أو من/إلى. ينتهي تلقائياً، وتذكير للمحل والأدمين قبل 24 ساعة
 * (bulek_backend service/offer_schedule.ts).
 */
export default function OfferDuration({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  onChange: (v: { start: string; end: string }) => void;
}) {
  const limited = !!end;
  const remaining = (() => {
    if (!end) return "";
    const ms = new Date(end).getTime() - Date.now();
    if (ms <= 0) return "منتهي";
    const days = Math.floor(ms / 86_400_000);
    const hours = Math.floor((ms % 86_400_000) / 3_600_000);
    return days > 0 ? `متبقٍ ${days} يوم و ${hours} ساعة` : `متبقٍ ${hours} ساعة`;
  })();

  return (
    <div className="md:col-span-3 space-y-3 rounded-xl border border-gray-200 p-3">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="flex items-center gap-1.5 font-semibold text-gray-800">
          <CalendarClock size={16} className="text-[#e91818]" /> مدة العرض · Durée
        </span>
        <label className="flex items-center gap-1.5">
          <input type="radio" checked={!limited} onChange={() => onChange({ start: "", end: "" })} />
          دائم
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            checked={limited}
            onChange={() =>
              onChange({ start, end: isoToLocal(new Date(Date.now() + 7 * 86_400_000).toISOString()) })
            }
          />
          محدد بتاريخ
        </label>
        {remaining && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">{remaining}</span>}
      </div>
      {limited && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-gray-500">
            يبدأ (اختياري — فارغ = الآن)
            <input
              type="datetime-local"
              className="mt-1 w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              value={start}
              onChange={(e) => onChange({ start: e.target.value, end })}
            />
          </label>
          <label className="block text-xs font-semibold text-gray-500">
            ينتهي
            <input
              type="datetime-local"
              className="mt-1 w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              value={end}
              onChange={(e) => e.target.value && onChange({ start, end: e.target.value })}
            />
          </label>
          <p className="text-[11px] text-gray-400 sm:col-span-2">
            يتوقف العرض تلقائياً عند النهاية، ويصل تذكير للمحل وأدمين المنطقة قبل 24 ساعة.
          </p>
        </div>
      )}
    </div>
  );
}

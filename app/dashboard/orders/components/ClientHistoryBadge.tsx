"use client";

/** سوابق الزبون (وقت الطلب) + نسخة التطبيق — تبان مع كل طلبية */
export default function ClientHistoryBadge({
  history,
  appVersion,
  compact = false,
}: {
  history?: { completed?: number; cancelled?: number } | null;
  appVersion?: string | null;
  compact?: boolean;
}) {
  const done = Number(history?.completed) || 0;
  const cancel = Number(history?.cancelled) || 0;
  const known = !!history;
  const pill = `inline-flex items-center gap-1 rounded-full px-2 ${compact ? "py-0 text-[10px]" : "py-0.5 text-xs"} font-bold`;
  return (
    <span className="inline-flex flex-wrap items-center gap-1" dir="rtl">
      {known && done === 0 && cancel === 0 && (
        <span className={`${pill} bg-amber-100 text-amber-800`}>🆕 أول طلبية · Nouveau</span>
      )}
      {known && done > 0 && <span className={`${pill} bg-green-100 text-green-800`}>✅ {done} توصّلت</span>}
      {known && cancel > 0 && (
        <span className={`${pill} ${cancel >= 2 && cancel >= done ? "bg-red-600 text-white" : "bg-red-100 text-red-700"}`}>
          ❌ {cancel} تلغات
        </span>
      )}
      <span className={`${pill} bg-gray-100 text-gray-600`} dir="ltr">
        📱 {appVersion ? `v${appVersion}` : "version ?"}
      </span>
    </span>
  );
}

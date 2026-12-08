"use client";
import { useCallback, useEffect, useState } from "react";
import { dashPost } from "@/lib/dashApi";

/** شكاوى الزبائن من مساعد Bulek AI — web_backend service/complaints.ts */
type Complaint = {
  _id: string;
  trackingId?: string | null;
  orderId?: string | null;
  category: string;
  message: string;
  ville?: string | null;
  clientName?: string;
  clientPhone?: string;
  status: "open" | "closed";
  createdAt: string;
  closeNote?: string;
};

const CAT: Record<string, string> = {
  late: "⏱️ تأخير",
  missing: "📦 منتج ناقص",
  quality: "🍔 جودة",
  driver: "🛵 السائق",
  payment: "💵 الدفع",
  app: "📱 التطبيق",
  other: "❓ أخرى",
};

export default function ComplaintsPage() {
  const [status, setStatus] = useState<"open" | "closed" | "">("open");
  const [rows, setRows] = useState<Complaint[]>([]);
  const [open, setOpen] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    const r = await dashPost<{ rows: Complaint[]; open: number }>("/dash/complaints", { status: status || undefined });
    setLoading(false);
    if (r?.status && r.result) {
      setRows(r.result.rows);
      setOpen(r.result.open);
    } else setErr(r?.code === "FORBIDDEN" ? "خارج مدنك" : "فشل التحميل");
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const close = async (c: Complaint) => {
    const note = prompt("ملاحظة الإغلاق (ما الذي تم؟)", "تم التواصل مع الزبون");
    if (note === null) return;
    const r = await dashPost("/dash/closeComplaint", { id: c._id, note });
    if (r?.status) load();
    else alert("فشل الإغلاق");
  };

  return (
    <div className="p-4 md:p-6 space-y-4" dir="rtl">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-black">📩 شكاوى الزبائن {open > 0 && <span className="text-red-600">({open} مفتوحة)</span>}</h1>
        <div className="flex gap-1">
          {(["open", "closed", ""] as const).map((s) => (
            <button
              key={s || "all"}
              onClick={() => setStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-bold border ${status === s ? "bg-gray-900 text-white" : "border-gray-200"}`}
            >
              {s === "open" ? "مفتوحة" : s === "closed" ? "مغلقة" : "الكل"}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="text-red-600 font-bold">{err}</p>}
      {loading ? (
        <p className="text-gray-500">...</p>
      ) : rows.length === 0 ? (
        <p className="text-gray-500">لا توجد شكاوى</p>
      ) : (
        <div className="space-y-2">
          {rows.map((c) => (
            <div key={c._id} className={`bg-white rounded-xl border p-4 space-y-1 ${c.status === "open" ? "border-red-200" : "border-gray-200 opacity-70"}`}>
              <div className="flex justify-between gap-2 flex-wrap text-sm">
                <span className="font-bold">
                  {CAT[c.category] ?? c.category}
                  {c.trackingId && <span className="text-gray-500"> · #{c.trackingId}</span>}
                  {c.ville && <span className="text-gray-500"> · {c.ville}</span>}
                </span>
                <span className="text-gray-500">{new Date(c.createdAt).toLocaleString("ar-DZ")}</span>
              </div>
              <p className="text-gray-900">{c.message}</p>
              <p className="text-sm text-gray-600">
                👤 {c.clientName || "—"} {c.clientPhone && <a className="text-blue-600 font-bold" href={`tel:+${c.clientPhone.replace(/^\+/, "")}`}>· {c.clientPhone}</a>}
              </p>
              {c.status === "open" ? (
                <button onClick={() => close(c)} className="mt-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-sm">
                  ✅ إغلاق الشكوى
                </button>
              ) : (
                c.closeNote && <p className="text-sm text-emerald-700">✅ {c.closeNote}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

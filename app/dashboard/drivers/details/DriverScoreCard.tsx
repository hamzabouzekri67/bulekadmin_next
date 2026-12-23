"use client";

import { useEffect, useState } from "react";
import { Preferences } from "@capacitor/preferences";

type DriverScore = {
  windowDays: number;
  offers: number;
  completed: number;
  accepted: number;
  ignored: number;
  rejected: number;
  rate: number;
  ignoresToday: number;
  warningAt: number;
  penaltyAt: number;
  penalized: boolean;
  level: "new" | "good" | "normal" | "weak" | "probation" | "penalized";
  probation?: boolean;
  color?: HealthColor;
};

type HealthColor = "green" | "yellow" | "orange" | "red";

const HEALTH: { key: HealthColor; label: string; bg: string; text: string }[] = [
  { key: "green", label: "أخضر — ممتاز", bg: "bg-green-500", text: "text-green-700" },
  { key: "yellow", label: "أصفر — عادي", bg: "bg-yellow-400", text: "text-yellow-700" },
  { key: "orange", label: "برتقالي — تحذير", bg: "bg-orange-500", text: "text-orange-700" },
  { key: "red", label: "أحمر — معاقب", bg: "bg-red-600", text: "text-red-700" },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const DRIVER_SCORE = process.env.NEXT_PUBLIC_DRIVER_SCORE ?? "/dash/driverScore";

const LEVELS: Record<DriverScore["level"], { label: string; cls: string }> = {
  good: { label: "ممتاز — أولوية", cls: "bg-green-100 text-green-700" },
  normal: { label: "عادي", cls: "bg-blue-100 text-blue-700" },
  new: { label: "جديد", cls: "bg-gray-100 text-gray-700" },
  weak: { label: "ضعيف", cls: "bg-orange-100 text-orange-700" },
  probation: { label: "تحت المراقبة — تعاقب البارح", cls: "bg-orange-100 text-orange-800" },
  penalized: { label: "معاقب — آخر واحد اليوم", cls: "bg-red-100 text-red-700" },
};

export default function DriverScoreCard({ driverId }: { driverId: string }) {
  const [score, setScore] = useState<DriverScore | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { value: token } = await Preferences.get({ key: "token" });
        const res = await fetch(`${API_URL}${DRIVER_SCORE}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          credentials: "include",
          body: JSON.stringify({ driverId }),
        });
        if (!res.ok) return;
        const data: { status?: boolean; result?: DriverScore | null } = await res.json();
        if (alive && data.status && data.result) setScore(data.result);
      } catch {
        /* البطاقة اختيارية */
      }
    })();
    return () => {
      alive = false;
    };
  }, [driverId]);

  if (!score) return null;
  const lvl = LEVELS[score.level];
  const health = HEALTH.find((h) => h.key === score.color) ?? HEALTH[0];
  const stats: [string, number, string][] = [
    ["كمّل", score.completed, "text-green-700"],
    ["قبل", score.accepted, "text-blue-700"],
    ["تجاهل", score.ignored, "text-red-600"],
    ["رفض", score.rejected, "text-orange-600"],
  ];

  return (
    <section dir="rtl" className="bg-white rounded-2xl border border-gray-100 p-5 mb-8">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-gray-900">تقييم السائق (آخر {score.windowDays} أيام)</h3>
        <span className={`px-3 py-1 rounded-full text-xs font-bold ${lvl.cls}`}>{lvl.label}</span>
      </div>
      <div className="mb-4">
        <div className="flex gap-1.5">
          {HEALTH.map((h) => (
            <div
              key={h.key}
              className={`h-2.5 flex-1 rounded-full ${h.bg} ${h.key === health.key ? "" : "opacity-20"}`}
            />
          ))}
        </div>
        <p className={`mt-2 text-sm font-bold ${health.text}`}>صحة الحساب: {health.label}</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-center">
        {stats.map(([label, value, cls]) => (
          <div key={label} className="bg-gray-50 rounded-xl py-3">
            <div className={`text-xl font-black ${cls}`}>{value}</div>
            <div className="text-xs text-gray-500">{label}</div>
          </div>
        ))}
        <div className="bg-gray-50 rounded-xl py-3">
          <div className="text-xl font-black text-gray-900">{score.rate}%</div>
          <div className="text-xs text-gray-500">نسبة الالتزام</div>
        </div>
        <div className="bg-gray-50 rounded-xl py-3">
          <div className={`text-xl font-black ${score.ignoresToday >= score.warningAt ? "text-red-600" : "text-gray-900"}`}>
            {score.ignoresToday}/{score.penaltyAt}
          </div>
          <div className="text-xs text-gray-500">تجاهلات اليوم</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-gray-400">
        {score.offers} طلبية وصلتلو. تحذير عند {score.warningAt} تجاهلات، و عند {score.penaltyAt} يولّي آخر واحد حتى يقبل ويكمّل طلبية.
      </p>
    </section>
  );
}

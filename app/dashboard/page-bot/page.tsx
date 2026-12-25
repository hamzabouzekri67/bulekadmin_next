"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Bot, Check, Link2, Loader2, MessageCircle, RefreshCw, ShieldCheck, Undo2, Users } from "lucide-react";
import {
  getPageBotSettings,
  listHandoffs,
  returnToBot,
  savePageBotSettings,
  type HandedOffConversation,
  type PageBotSettings,
  type PageBotTopic,
} from "./api";

/*
 * صلاحيات بوت الصفحة (Messenger + Instagram), super_admin.
 * البوت (bulek_backend/service/page_bot) يقراهم كل 30 ثانية.
 * أي موضوع مقفول ولا رسالة فيها صورة ← المحادثة تتحوّل للفريق.
 */

const EMPTY: PageBotSettings = {
  enabled: true,
  platforms: { messenger: true, instagram: true },
  topics: { customer: true, promo: true, restaurant: true, driver: true, technical: true },
  allowLinks: true,
  allowPhones: false,
  maxRepliesPerHour: 20,
  handoffMessage: "شكراً 🙏 بعثنا رسالتك للفريق، ويجاوبوك في أقرب وقت.",
  extraKnowledge: "",
};

const TOPICS: { key: PageBotTopic; label: string; hint: string }[] = [
  { key: "customer", label: "أسئلة الزبائن", hint: "كيفاش نطلب، التوصيل، الدفع، الحساب، وين راهي طلبيتي (بالرقم + الاسم)" },
  { key: "promo", label: "كود البرومو والمؤثرين", hint: "وين يتكتب الكود وكيفاش يخدم" },
  { key: "restaurant", label: "تسجيل مطعم ولا محل", hint: "الوثائق والخطوات" },
  { key: "driver", label: "تسجيل سائق", hint: "الوثائق والخطوات" },
  { key: "technical", label: "المشاكل التقنية", hint: "التطبيق ما يحلش، «إعادة المحاولة»" },
];

const ALWAYS_TEAM = [
  "دراهم ولا استرجاع",
  "طلبية فيها مشكل",
  "شكوى على سائق ولا محل",
  "زبون زعفان",
  "حذف الحساب",
  "العمولة والشراكة",
  "صور وملفات",
  "سؤال ما عندوش جوابو",
];

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:border-[#e91818] focus:ring-2 focus:ring-[#e91818]/10";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right hover:bg-gray-50"
    >
      <span>
        <span className="block text-sm font-semibold text-gray-800">{label}</span>
        {hint && <span className="block text-[11px] text-gray-500">{hint}</span>}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-[#e91818]" : "bg-gray-300"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "right-0.5" : "right-[22px]"}`} />
      </span>
    </button>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
        {icon} {title}
      </h2>
      {children}
    </section>
  );
}

const PLATFORM_LABEL = { messenger: "Messenger", instagram: "Instagram" } as const;

function timeAgo(iso?: string) {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `قبل ${m} د`;
  const h = Math.round(m / 60);
  return h < 24 ? `قبل ${h} سا` : `قبل ${Math.round(h / 24)} يوم`;
}

/** المحادثات اللي حوّلها البوت للفريق: البوت ساكت فيهم حتى نرجّعوهم */
function Handoffs({ onChange }: { onChange: () => void }) {
  const [rows, setRows] = useState<HandedOffConversation[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = () =>
    listHandoffs().then((r) => {
      if (r.status && r.result) setRows(r.result);
      else setErr(r.message ?? "تعذّر التحميل");
    });

  useEffect(() => {
    load();
  }, []);

  async function back(body: { id: string } | { all: true }, key: string) {
    if ("all" in body && !confirm("تعلّم قاع المحادثات «تم»؟")) return;
    setBusy(key);
    setErr(null);
    const r = await returnToBot(body);
    setBusy(null);
    if (!r.status) return setErr(r.message || "فشل");
    await load();
    onChange();
  }

  return (
    <Section icon={<Users size={18} />} title="محادثات تحتاج الفريق">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-500">البوت بعث خبر بلي هاد المحادثات تحتاج واحد من الفريق (والبوت يكمل يجاوب على الباقي). كي ترد بيدك من الصفحة، البوت يسكت ساعتين. «تم» تنحيها من القائمة.</p>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={13} /> تحديث
          </button>
          {!!rows?.length && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => back({ all: true }, "all")}
              className="flex items-center gap-1 rounded-lg bg-[#e91818] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#c41414] disabled:opacity-60"
            >
              {busy === "all" ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />} الكل تم
            </button>
          )}
        </div>
      </div>
      {err && <p className="text-xs text-red-700">{err}</p>}
      {rows === null ? (
        <Loader2 className="animate-spin text-[#e91818]" size={18} />
      ) : rows.length === 0 ? (
        <p className="rounded-xl bg-gray-50 px-3 py-4 text-center text-sm text-gray-500">حتى محادثة ما تحتاج الفريق</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((c) => (
            <li key={c._id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold text-gray-700">{PLATFORM_LABEL[c.platform] ?? c.platform}</span>
                  {c.handoffReason && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[#c41414]">{c.handoffReason}</span>}
                  <span className="text-gray-400">{timeAgo(c.lastAt || c.handoffAt)}</span>
                </div>
                <p className="mt-1 truncate text-sm text-gray-800">{c.lastText || "—"}</p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => back({ id: c._id }, c._id)}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-[#e91818] px-3 py-1.5 text-xs font-bold text-[#e91818] hover:bg-red-50 disabled:opacity-60"
              >
                {busy === c._id ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />} تم
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export default function PageBotPage() {
  const [cfg, setCfg] = useState<PageBotSettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    getPageBotSettings().then((r) => {
      if (r.status && r.result) setCfg({ ...EMPTY, ...r.result });
      else setMsg({ ok: false, text: r.message ?? "تعذّر تحميل الإعدادات" });
      setLoading(false);
    });
  }, []);

  const reloadStats = () =>
    getPageBotSettings().then((r) => {
      if (r.status && r.result) setCfg((c) => ({ ...c, stats: r.result!.stats }));
    });

  const set = <K extends keyof PageBotSettings>(k: K, v: PageBotSettings[K]) => setCfg((c) => ({ ...c, [k]: v }));

  async function save() {
    setSaving(true);
    setMsg(null);
    const r = await savePageBotSettings(cfg);
    setSaving(false);
    if (r.status && r.result) {
      setCfg({ ...EMPTY, ...r.result });
      setMsg({ ok: true, text: "تم الحفظ، البوت يطبّقها في أقل من دقيقة" });
    } else setMsg({ ok: false, text: r.message || "فشل الحفظ" });
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="animate-spin text-[#e91818]" />
      </div>
    );
  }

  return (
    <div dir="rtl" className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-red-50 p-2 text-[#e91818]">
            <Bot size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">بوت الصفحة</h1>
            <p className="text-sm text-gray-500">واش يقدر البوت يدير في Messenger و Instagram</p>
          </div>
        </div>
        {cfg.stats && (
          <div className="flex gap-2 text-xs">
            <span className="rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700">عند البوت: {cfg.stats.bot}</span>
            <span className="rounded-full bg-red-50 px-3 py-1 font-semibold text-[#c41414]">تحتاج الفريق: {cfg.stats.human}</span>
          </div>
        )}
      </header>

      <Handoffs onChange={reloadStats} />

      <Section icon={<MessageCircle size={18} />} title="التشغيل">
        <Toggle checked={cfg.enabled} onChange={(v) => set("enabled", v)} label="البوت يرد وحدو" hint="كي يكون مطفي، الرسائل تتسجل والفريق يجاوب بيدو" />
        <div className={`grid grid-cols-1 gap-1 sm:grid-cols-2 ${cfg.enabled ? "" : "pointer-events-none opacity-50"}`}>
          <Toggle checked={cfg.platforms.messenger} onChange={(v) => set("platforms", { ...cfg.platforms, messenger: v })} label="Messenger" />
          <Toggle checked={cfg.platforms.instagram} onChange={(v) => set("platforms", { ...cfg.platforms, instagram: v })} label="Instagram" />
        </div>
      </Section>

      <Section icon={<ShieldCheck size={18} />} title="المواضيع اللي يجاوب عليها">
        <p className="text-xs text-gray-500">موضوع مطفي ← البوت ما يجاوبش ويحوّل المحادثة للفريق.</p>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {TOPICS.map((t) => (
            <Toggle
              key={t.key}
              checked={cfg.topics[t.key]}
              onChange={(v) => set("topics", { ...cfg.topics, [t.key]: v })}
              label={t.label}
              hint={t.hint}
            />
          ))}
        </div>
      </Section>

      <Section icon={<Link2 size={18} />} title="واش يقدر يبعث">
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          <Toggle checked={cfg.allowLinks} onChange={(v) => set("allowLinks", v)} label="الروابط الرسمية" hint="الموقع وروابط التطبيقات في المتاجر برك. أي رابط آخر يتحبس ديما" />
          <Toggle checked={cfg.allowPhones} onChange={(v) => set("allowPhones", v)} label="أرقام تيليفون وإيميلات" hint="خليه مطفي: البوت ما يعطيش أرقام الزبائن ولا السائقين" />
        </div>
        <label className="block max-w-xs space-y-1 px-3">
          <span className="text-xs font-semibold text-gray-700">أكثر عدد ردود لكل زبون في الساعة</span>
          <input
            type="number"
            min={1}
            max={100}
            className={inputClass}
            value={cfg.maxRepliesPerHour}
            onChange={(e) => set("maxRepliesPerHour", Number(e.target.value))}
          />
          <span className="block text-[11px] text-gray-500">كي يفوتها، المحادثة تروح للفريق</span>
        </label>
      </Section>

      <Section icon={<Users size={18} />} title="التحويل للفريق">
        <div className="space-y-2">
          <span className="text-xs font-semibold text-gray-700">يحوّل ديما (ما يتبدّلش)</span>
          <div className="flex flex-wrap gap-2">
            {ALWAYS_TEAM.map((x) => (
              <span key={x} className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
                {x}
              </span>
            ))}
          </div>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-gray-700">الرسالة اللي تتبعث للزبون كي يتحوّل</span>
          <textarea rows={2} maxLength={500} className={inputClass} value={cfg.handoffMessage} onChange={(e) => set("handoffMessage", e.target.value)} />
        </label>
      </Section>

      <Section icon={<Bot size={18} />} title="معلومات زايدة للبوت">
        <p className="text-xs text-gray-500">
          البوت يعرف التطبيق، التسجيل والأسئلة الشايعة. اكتب هنا غير الجديد (مدينة جديدة، عرض، أوقات...). ما تكتبش روابط ولا أرقام إذا راهم مطفيين.
        </p>
        <textarea
          rows={6}
          maxLength={8000}
          className={inputClass}
          placeholder="مثال: من جانفي التوصيل متوفر في باتنة."
          value={cfg.extraKnowledge}
          onChange={(e) => set("extraKnowledge", e.target.value)}
        />
      </Section>

      <div className="sticky bottom-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-[#e91818] px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-[#c41414] disabled:opacity-60"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} حفظ
        </button>
        {msg && (
          <span className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
            {msg.ok ? <Check size={14} /> : <AlertCircle size={14} />} {msg.text}
          </span>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Preferences } from "@capacitor/preferences";
import Image from "next/image";
import { Ban, CheckCircle2, Clock, FileText, Loader2, Pencil, Save, Upload, X, ZoomIn } from "lucide-react";
import { dashPost } from "@/lib/dashApi";
import type { DriverData } from "@/app/types/Drivers";

/*
 * إدارة حساب السائق (web_backend service/driver_admin.ts):
 * تعديل البيانات، الوثائق، تعطيل / تفعيل الحساب.
 */

const ERR: Record<string, string> = {
  INVALID_NAME: "الاسم مطلوب",
  INVALID_PHONE: "رقم هاتف غير صالح (8 إلى 15 رقماً)",
  PHONE_TAKEN: "هذا الرقم مستعمل لسائق آخر",
  INVALID_VEHICLE: "نوع مركبة غير صالح (حروف لاتينية صغيرة، مثل moto)",
  NOTHING_TO_SAVE: "لا يوجد تغيير",
  REASON_REQUIRED: "سبب التعطيل مطلوب",
  NOT_REVIEWED: "السائق لم يُراجع بعد — اقبله من صفحة المراجعة",
  NOT_BANNED: "السائق غير محظور (انتهى الحظر أو أُلغي)",
  DRIVER_DELETED: "الحساب محذوف",
  NOT_FOUND: "السائق غير موجود",
  FORBIDDEN: "ليست لديك صلاحية على هذه المنطقة",
  NO_PERMISSION: "ليست لديك صلاحية تغيير الوثائق",
  INVALID_FILE: "صورة غير صالحة (8 ميغا كحد أقصى)",
  UPLOAD_FAILED: "فشل رفع الصورة",
};

/** خانات الوثائق: نفس ترتيب التسجيل (web_backend controller/driver.controller.ts) */
const SLOTS: { slot: string; label: string }[] = [
  { slot: "photo", label: "الصورة الشخصية" },
  { slot: "0", label: "وثيقة المركبة (البطاقة الرمادية)" },
  { slot: "1", label: "رخصة السياقة — أمام" },
  { slot: "2", label: "رخصة السياقة — خلف" },
];

/** رفع multipart مع التوكن (dashPost للـ JSON فقط) */
async function uploadDoc(driverId: string, slot: string, file: File) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "";
  const { value: token } = await Preferences.get({ key: "token" });
  const fd = new FormData();
  fd.append("driverId", driverId);
  fd.append("slot", slot);
  fd.append("file", file);
  try {
    const res = await fetch(`${base}/dash/updateDriverDocument`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    return (await res.json()) as { status: boolean; code?: string; result?: { slot: string; url: string } };
  } catch {
    return null;
  }
}

type Editable = {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  typeVehicle: string;
  Model: string;
  numberVehicle: string;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  completed: { label: "مفعّل", cls: "bg-green-100 text-green-700" },
  disabled: { label: "معطّل", cls: "bg-red-100 text-red-700" },
  sent: { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-700" },
  rejected: { label: "مرفوض", cls: "bg-gray-200 text-gray-600" },
  deleted: { label: "محذوف", cls: "bg-gray-200 text-gray-600" },
};

export default function DriverAccount({ driver, onChanged }: { driver: DriverData; onChanged: (d: Partial<DriverData>) => void }) {
  const d = driver as DriverData & Partial<Editable> & { disabledReason?: string | null };
  const initial: Editable = {
    firstName: d.firstName ?? "",
    lastName: d.lastName ?? "",
    phoneNumber: d.phoneNumber ?? "",
    typeVehicle: d.typeVehicle ?? "",
    Model: d.Model ?? "",
    numberVehicle: d.numberVehicle ?? "",
  };
  const [form, setForm] = useState<Editable>(initial);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [canDocs, setCanDocs] = useState(false);
  const [now] = useState(() => Date.now());
  const [uploading, setUploading] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingSlot = useRef<string>("");

  useEffect(() => {
    dashPost<string[]>("/dash/myPermissions").then((r) => setCanDocs(!!r?.status && (r.result ?? []).includes("drivers.documents")));
  }, []);

  const pickFile = (slot: string) => {
    pendingSlot.current = slot;
    fileRef.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    const slot = pendingSlot.current;
    if (!file || !slot) return;
    if (!confirm("استبدال هذه الوثيقة بالصورة المختارة؟ (القديمة تبقى في السجل)")) return;
    setUploading(slot);
    setMsg(null);
    const r = await uploadDoc(d._id, slot, file);
    setUploading(null);
    if (r?.status && r.result) {
      const url = r.result.url;
      if (slot === "photo") onChanged({ personPick: url } as Partial<DriverData>);
      else {
        const arr = [...((Array.isArray(d.document) ? d.document : []) as unknown as string[])];
        while (arr.length <= Number(slot)) arr.push("");
        arr[Number(slot)] = url;
        onChanged({ document: arr as unknown as DriverData["document"] });
      }
      setMsg({ ok: true, text: "تم تغيير الوثيقة" });
    } else setMsg({ ok: false, text: (r?.code && ERR[r.code]) || "فشل الرفع" });
  };

  const status = String(d.status ?? "");
  const st = STATUS[status] ?? { label: status || "—", cls: "bg-gray-100 text-gray-600" };
  const docs = (Array.isArray(d.document) ? (d.document as unknown[]) : []).map(String).filter((u) => u.trim().startsWith("http"));

  const save = async () => {
    // نرسل المتغيّر فقط
    const patch: Partial<Editable> = {};
    (Object.keys(form) as (keyof Editable)[]).forEach((k) => {
      if (form[k].trim() !== initial[k].trim()) patch[k] = form[k];
    });
    if (!Object.keys(patch).length) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await dashPost<Partial<Editable>>("/dash/updateDriverProfile", { driverId: d._id, ...patch });
    setBusy(false);
    if (r?.status) {
      onChanged(r.result ?? patch);
      setEditing(false);
      setMsg({ ok: true, text: "تم الحفظ" });
    } else setMsg({ ok: false, text: (r?.code && ERR[r.code]) || "فشل الحفظ" });
  };

  const setActive = async (active: boolean) => {
    let reason = "";
    if (!active) {
      const v = prompt("سبب تعطيل الحساب (يُحفظ في السجل):");
      if (v === null) return;
      reason = v.trim();
      if (!reason) {
        setMsg({ ok: false, text: ERR.REASON_REQUIRED });
        return;
      }
    } else if (!confirm("تفعيل حساب السائق؟ سيستطيع الاتصال واستقبال الطلبات.")) return;
    setBusy(true);
    setMsg(null);
    const r = await dashPost<{ status: string }>("/dash/setDriverAccountStatus", { driverId: d._id, active, reason });
    setBusy(false);
    if (r?.status) {
      onChanged({ status: (r.result?.status ?? (active ? "completed" : "disabled")) as DriverData["status"], ...(active ? {} : { online: false }) });
      setMsg({ ok: true, text: active ? "تم تفعيل الحساب" : "تم تعطيل الحساب — فُصل ولن يستقبل طلبات" });
    } else setMsg({ ok: false, text: (r?.code && ERR[r.code]) || "فشلت العملية" });
  };

  // حظر مؤقت 24 ساعة بعد «عطل / مشكلة السائق» — منفصل عن تعطيل الحساب
  const banned = d.isBanned === true && !!d.bannedUntil && new Date(d.bannedUntil).getTime() > now;

  const unban = async () => {
    if (!confirm("إلغاء الحظر المؤقت؟ سيستقبل السائق الطلبات من جديد.")) return;
    setBusy(true);
    setMsg(null);
    const r = await dashPost("/dash/unbanDriver", { driverId: d._id });
    setBusy(false);
    if (r?.status || r?.code === "NOT_BANNED") onChanged({ isBanned: false, bannedUntil: null });
    if (r?.status) setMsg({ ok: true, text: "تم إلغاء الحظر" });
    else setMsg({ ok: false, text: (r?.code && ERR[r.code]) || "فشلت العملية" });
  };

  const field = (k: keyof Editable, label: string, opts: { ltr?: boolean; list?: string } = {}) => (
    <label className="block">
      <span className="text-[11px] font-bold text-gray-500">{label}</span>
      {editing ? (
        <input
          dir={opts.ltr ? "ltr" : undefined}
          list={opts.list}
          value={form[k]}
          onChange={(e) => setForm({ ...form, [k]: e.target.value })}
          className="mt-0.5 w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
        />
      ) : (
        <span className="block mt-0.5 text-sm font-semibold text-gray-900" dir={opts.ltr ? "ltr" : undefined}>
          {form[k] || "—"}
        </span>
      )}
    </label>
  );

  return (
    <section className="mb-10 rounded-2xl border border-gray-100 p-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-gray-900">حساب السائق</h3>
          <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
          {banned && <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-700">محظور مؤقتاً</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!editing ? (
            <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold">
              <Pencil size={14} /> تعديل البيانات
            </button>
          ) : (
            <>
              <button onClick={save} disabled={busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-50">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} حفظ
              </button>
              <button
                onClick={() => {
                  setForm(initial);
                  setEditing(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-bold"
              >
                إلغاء
              </button>
            </>
          )}
          {status === "disabled" ? (
            <button onClick={() => setActive(true)} disabled={busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-600 text-white text-xs font-bold disabled:opacity-50">
              <CheckCircle2 size={14} /> تفعيل الحساب
            </button>
          ) : status === "completed" ? (
            <button onClick={() => setActive(false)} disabled={busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50">
              <Ban size={14} /> تعطيل الحساب
            </button>
          ) : null}
        </div>
      </div>

      {banned && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-xs text-orange-800">
            <Clock size={14} className="shrink-0" />
            <span>
              محظور مؤقتاً بسبب عطل أثناء طلب، لا يستقبل طلبات حتى{" "}
              <b dir="ltr">{new Date(String(d.bannedUntil)).toLocaleString("fr-FR", { timeZone: "Africa/Algiers", dateStyle: "short", timeStyle: "short" })}</b>
              {(d.panneCount ?? 0) > 0 && <> — عدد الأعطال: {d.panneCount}</>}
            </span>
          </p>
          <button onClick={unban} disabled={busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-600 text-white text-xs font-bold disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} إلغاء الحظر
          </button>
        </div>
      )}

      {status === "disabled" && d.disabledReason && (
        <p className="mb-4 text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">سبب التعطيل: {d.disabledReason}</p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {field("firstName", "الاسم")}
        {field("lastName", "اللقب")}
        {field("phoneNumber", "رقم الهاتف", { ltr: true })}
        {field("typeVehicle", "نوع المركبة", { ltr: true, list: "vehicle-types" })}
        {field("Model", "الموديل")}
        {field("numberVehicle", "رقم اللوحة", { ltr: true })}
      </div>
      <datalist id="vehicle-types">
        <option value="moto" />
        <option value="car" />
        <option value="truck" />
        <option value="bicycle" />
        <option value="van" />
      </datalist>
      {editing && (
        <p className="mt-2 text-[11px] text-gray-400">
          نوع المركبة يحدد الطلبات التي يستقبلها (صفحة مناطق الطرود → أنواع المركبات). رقم الهاتف لا يغيّر حساب دخوله.
        </p>
      )}

      <div className="mt-6">
        <h4 className="text-xs font-bold text-gray-700 mb-3 flex items-center gap-1.5">
          <FileText size={14} /> الوثائق ({docs.length})
          {!canDocs && <span className="font-normal text-gray-400">— التغيير بصلاحية من المسؤول الأعلى</span>}
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {SLOTS.map(({ slot, label }) => {
            const raw = slot === "photo" ? (d as unknown as { personPick?: string }).personPick : (Array.isArray(d.document) ? (d.document as unknown as string[])[Number(slot)] : "");
            const url = typeof raw === "string" && raw.startsWith("http") ? raw : "";
            return (
              <div key={slot} className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold text-gray-500">{label}</span>
                <button
                  type="button"
                  disabled={!url}
                  onClick={() => url && setZoom(url)}
                  className="group relative h-32 rounded-xl overflow-hidden border border-gray-100 bg-gray-50 disabled:cursor-default"
                >
                  {url ? (
                    <>
                      <Image src={url} alt={label} fill className="object-contain p-1" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 transition">
                        <ZoomIn size={20} className="text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] text-gray-400">لا توجد صورة</span>
                  )}
                  {uploading === slot && (
                    <span className="absolute inset-0 flex items-center justify-center bg-white/70">
                      <Loader2 className="animate-spin text-gray-700" size={20} />
                    </span>
                  )}
                </button>
                {canDocs && (
                  <button
                    type="button"
                    disabled={uploading !== null}
                    onClick={() => pickFile(slot)}
                    className="flex items-center justify-center gap-1 rounded-lg border border-gray-200 py-1 text-[11px] font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
                    <Upload size={12} /> تغيير
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {msg && <p className={`mt-4 text-xs font-bold ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}

      {zoom && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setZoom(null)}>
          <button className="absolute top-4 left-4 p-2 rounded-full bg-white/90" onClick={() => setZoom(null)}>
            <X size={18} />
          </button>
          <div className="relative w-full max-w-3xl h-[80vh]" onClick={(e) => e.stopPropagation()}>
            <Image src={zoom} alt="Document" fill className="object-contain" />
          </div>
        </div>
      )}
    </section>
  );
}

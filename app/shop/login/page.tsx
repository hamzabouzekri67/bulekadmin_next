"use client";

import { useEffect, useRef, useState } from "react";
import { shopHref, shopPost, shopToken } from "@/lib/shopApi";
import { useShop } from "../ShopContext";

/** دخول المحل بالبريد المؤكَّد + رمز من 6 أرقام (لا رسائل قصيرة) */
export default function ShopLogin() {
  const { t, err, lang, setLang } = useShop();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [hash, setHash] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [cool, setCool] = useState(0);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (shopToken.get()) window.location.href = shopHref("/shop");
  }, []);

  useEffect(() => {
    if (cool <= 0) return;
    const id = setTimeout(() => setCool(cool - 1), 1000);
    return () => clearTimeout(id);
  }, [cool]);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const r = await shopPost<{ hash: string }>("storeWebOtp", { email: email.trim(), lng: lang }, false);
    setBusy(false);
    if (!r.status || !r.result) return setMsg(err(r.code));
    setHash(r.result.hash);
    setDigits(Array(6).fill(""));
    setStep("code");
    setCool(60);
    setTimeout(() => boxes.current[0]?.focus(), 50);
  };

  const verify = async (code: string) => {
    if (busy || code.length !== 6) return;
    setBusy(true);
    setMsg(null);
    const r = await shopPost<{ token: string }>("storeWebVerify", { email: email.trim(), code, hash }, false);
    setBusy(false);
    if (!r.status || !r.result?.token) {
      setDigits(Array(6).fill(""));
      boxes.current[0]?.focus();
      return setMsg(err(r.code));
    }
    shopToken.set(r.result.token);
    window.location.href = shopHref("/shop");
  };

  const setDigit = (i: number, v: string) => {
    const clean = v.replace(/\D/g, "");
    const next = [...digits];
    if (clean.length > 1) {
      // لصق الرمز كاملاً
      clean.slice(0, 6).split("").forEach((c, k) => (next[k] = c));
      setDigits(next);
      boxes.current[Math.min(5, clean.length)]?.focus();
      if (clean.length >= 6) verify(next.join(""));
      return;
    }
    next[i] = clean;
    setDigits(next);
    if (clean && i < 5) boxes.current[i + 1]?.focus();
    if (next.every(Boolean)) verify(next.join(""));
  };

  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} className="min-h-screen grid place-items-center px-4">
      <div className="w-full max-w-md">
        <div className="flex justify-end mb-3">
          <button
            onClick={() => setLang(lang === "ar" ? "fr" : "ar")}
            className="text-xs font-bold px-3 py-1.5 rounded-full border border-[#E6E7EA] bg-white"
          >
            {lang === "ar" ? "Français" : "العربية"}
          </button>
        </div>
        <div className="bg-white rounded-[26px] border border-[#E6E7EA] shadow-sm p-7">
          <div className="w-14 h-14 rounded-2xl bg-[#191a1d] text-white grid place-items-center text-2xl font-black mb-5">B</div>
          <h1 className="text-2xl font-black">{t("login_title")}</h1>
          <p className="text-sm text-[#8A8F98] mt-1 mb-6">{step === "email" ? t("login_sub") : t("code_sent")}</p>

          {step === "email" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <label className="text-xs font-bold text-[#8A8F98]">{t("email")}</label>
              <input
                type="email"
                autoFocus
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="store@example.com"
                className="mt-1 w-full bg-[#F1F2F4] rounded-2xl px-4 py-3.5 text-base outline-none focus:ring-2 focus:ring-[#191a1d]"
              />
              <button
                disabled={busy || !email.trim()}
                className="mt-5 w-full py-3.5 rounded-full bg-[#FF0000] text-white font-extrabold text-base disabled:opacity-40 transition hover:brightness-95"
              >
                {busy ? "…" : t("send_code")}
              </button>
              <p className="mt-5 text-xs text-[#8A8F98] leading-relaxed">{t("no_email_hint")}</p>
            </form>
          ) : (
            <div>
              <p className="text-sm font-bold mb-3" dir="ltr">
                {email}
              </p>
              <div className="flex gap-2 justify-center" dir="ltr">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      boxes.current[i] = el;
                    }}
                    value={d}
                    inputMode="numeric"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Backspace" && !digits[i] && i > 0) boxes.current[i - 1]?.focus();
                    }}
                    className="w-12 h-14 text-center text-2xl font-black bg-[#F1F2F4] rounded-xl outline-none focus:ring-2 focus:ring-[#191a1d]"
                  />
                ))}
              </div>
              <button
                onClick={() => verify(digits.join(""))}
                disabled={busy || digits.some((x) => !x)}
                className="mt-6 w-full py-3.5 rounded-full bg-[#FF0000] text-white font-extrabold disabled:opacity-40"
              >
                {busy ? "…" : t("login")}
              </button>
              <div className="mt-4 flex justify-between text-sm">
                <button onClick={() => setStep("email")} className="font-bold text-[#8A8F98] hover:text-[#191a1d]">
                  {t("change_email")}
                </button>
                <button onClick={send} disabled={cool > 0 || busy} className="font-bold disabled:text-[#C9CCD1]">
                  {t("resend")}
                  {cool > 0 ? ` (${cool})` : ""}
                </button>
              </div>
            </div>
          )}
          {msg && <p className="mt-4 text-sm font-bold text-[#FF0000]">{msg}</p>}
        </div>
      </div>
    </div>
  );
}

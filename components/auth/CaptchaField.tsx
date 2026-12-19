"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, Loader2 } from "lucide-react";

interface CaptchaFieldProps {
  value: string;
  onChange: (value: string) => void;
  onTokenChange: (token: string) => void;
  refreshKey?: number;
}

export default function CaptchaField({
  value,
  onChange,
  onTokenChange,
  refreshKey = 0,
}: CaptchaFieldProps) {
  const [imageDataUrl, setImageDataUrl] = useState<string>("");
  const [captchaToken, setCaptchaToken] = useState<string>("");
  const [isValid, setIsValid] = useState<boolean | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);

  const loadCaptcha = useCallback(async () => {
    setLoading(true);
    setError(false);
    setIsValid(null);
    try {
      const res = await fetch(`/api/auth/captcha?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load CAPTCHA");
      const data = await res.json();
      setImageDataUrl(data.imageDataUrl || "");
      setCaptchaToken(data.captchaToken || "");
      onTokenChange(data.captchaToken || "");
      onChange("");
    } catch {
      setError(true);
      setCaptchaToken("");
      onTokenChange("");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadCaptcha();
  }, [loadCaptcha, refreshKey]);

  // Verify with server when user types the full 5 characters so the shield icon turns green securely
  useEffect(() => {
    const trimmed = value.trim();
    if (!captchaToken || trimmed.length < 5) {
      setIsValid(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/auth/captcha", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ captchaToken, captchaInput: trimmed }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setIsValid(Boolean(data.valid));
        }
      } catch {
        if (!cancelled) setIsValid(null);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, captchaToken]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-medium text-slate-300">
          Security Verification (CAPTCHA)
        </label>
        <span className="text-[10px] text-slate-400">Case-sensitive</span>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="relative flex-1 h-[62px] rounded-xl overflow-hidden border border-slate-700 bg-[#FAF9F5] flex items-center justify-center shadow-inner select-none">
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
              <span>Generating...</span>
            </div>
          ) : error || !imageDataUrl ? (
            <button
              type="button"
              onClick={loadCaptcha}
              className="text-xs font-medium text-rose-600 hover:underline px-3"
            >
              Failed to load. Tap to retry
            </button>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageDataUrl}
              alt="Text CAPTCHA verification code"
              draggable={false}
              className="w-full h-full object-contain pointer-events-none select-none"
            />
          )}
        </div>

        <button
          type="button"
          onClick={loadCaptcha}
          disabled={loading}
          title="Refresh CAPTCHA"
          aria-label="Refresh CAPTCHA"
          className="h-[62px] w-11 shrink-0 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 transition-transform duration-300 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="relative">
        <input
          type="text"
          required
          autoComplete="off"
          spellCheck={false}
          maxLength={6}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter the 5-character code above"
          className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border text-white placeholder-slate-400 text-sm tracking-widest font-mono focus:outline-none focus:ring-1 pl-10 transition ${
            isValid === true
              ? "border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500"
              : isValid === false
              ? "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500"
              : "border-slate-700 focus:border-indigo-500 focus:ring-indigo-500"
          }`}
        />
        <ShieldCheck
          className={`h-4 w-4 absolute left-3.5 top-3.5 transition-colors duration-200 ${
            isValid === true
              ? "text-emerald-400 drop-shadow-[0_0_6px_rgba(16,185,129,0.55)]"
              : isValid === false
              ? "text-rose-400"
              : "text-slate-400"
          }`}
        />
      </div>
    </div>
  );
}

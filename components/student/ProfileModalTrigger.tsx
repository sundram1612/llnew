"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { User, Phone, Mail, IdCard, Lock, X, Loader2, Save, Pencil } from "lucide-react";
import { toast } from "sonner";

interface ProfileModalTriggerProps {
  initialFullName: string;
  email: string;
  studentId?: string | null;
  initialPhone?: string | null;
}

export default function ProfileModalTrigger({
  initialFullName,
  email,
  studentId,
  initialPhone,
}: ProfileModalTriggerProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  // Displayed values updated instantly after save
  const [displayName, setDisplayName] = useState(initialFullName);
  const [displayPhone, setDisplayPhone] = useState(initialPhone || "");

  // Form states
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Freeze background scroll & allow Escape key to close while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        setIsOpen(false);
        setError(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, saving]);

  useEffect(() => {
    setDisplayName(initialFullName);
    setFullName(initialFullName);
  }, [initialFullName]);

  useEffect(() => {
    setDisplayPhone(initialPhone || "");
    setPhone(initialPhone || "");
  }, [initialPhone]);

  const openModal = () => {
    setFullName(displayName);
    setPhone(displayPhone);
    setError(null);
    setIsOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsOpen(false);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to update profile");
      }

      // Update immediately on screen + refresh Server Component data (e.g. Welcome banner)
      setDisplayName(data.user.fullName);
      setDisplayPhone(data.user.phone || "");
      setIsOpen(false);
      toast.success("Profile updated", {
        description: `Your details are now saved as ${data.user.fullName}.`,
      });
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update profile";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title="Click to edit your name and phone number"
        className="group text-right hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition cursor-pointer"
      >
        <div>
          <p className="text-xs font-semibold text-white flex items-center justify-end gap-1">
            <span>{displayName}</span>
            <Pencil className="h-3 w-3 text-slate-400 opacity-0 group-hover:opacity-100 transition" />
          </p>
          <p className="text-[11px] text-slate-400">{email}</p>
        </div>
      </button>

      {mounted &&
        isOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
            onClick={closeModal}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Edit Profile Details</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  You can update your name and phone number below.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {error}
                </div>
              )}

              {/* Editable: Full Name */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full Name *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                  />
                  <User className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>

              {/* Editable: Phone Number */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    maxLength={20}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 9876543210"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                  />
                  <Phone className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>

              {/* Read-only: Email */}
              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-400 mb-1.5">
                  <span>Email Address</span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                    <Lock className="h-3 w-3" /> Locked
                  </span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={email}
                    disabled
                    readOnly
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-800/60 border border-slate-800 text-sm text-slate-400 cursor-not-allowed"
                  />
                  <Mail className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                </div>
              </div>

              {/* Read-only: Student ID */}
              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-400 mb-1.5">
                  <span>Student ID</span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                    <Lock className="h-3 w-3" /> Locked
                  </span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={studentId || "Not Assigned"}
                    disabled
                    readOnly
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-800/60 border border-slate-800 text-sm font-mono text-slate-400 cursor-not-allowed"
                  />
                  <IdCard className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || fullName.trim().length < 2}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/25 transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}

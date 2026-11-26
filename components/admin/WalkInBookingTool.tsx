"use client";

import { useState, useEffect, useCallback } from "react";
import {
  UserCheck,
  Clock,
  Loader2,
  Sparkles,
  AlertTriangle,
  RefreshCw,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { BOOKING_UPDATED_EVENT, notifyBookingUpdated } from "@/lib/events";
import type { ResourceAvailability } from "@/lib/booking/availability";

const HOURS = Array.from({ length: 24 }, (_, i) => ({
  hour: i,
  label: `${i.toString().padStart(2, "0")}:00`,
  short: i === 0 ? "12A" : i < 12 ? `${i}A` : i === 12 ? "12P" : `${i - 12}P`,
}));

export default function WalkInBookingTool() {
  const [availability, setAvailability] = useState<ResourceAvailability[]>([]);
  const [summary, setSummary] = useState<{
    totalResources: number;
    fullyVacantCount: number;
    bookedSeatsCount: number;
    vacantNow: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form states
  const [compartment, setCompartment] = useState<"BOYS" | "GIRLS">("BOYS");
  const [selectedResourceId, setSelectedResourceId] = useState<string>("");
  const [startHour, setStartHour] = useState<number>(() => new Date().getHours());
  const [durationHours, setDurationHours] = useState<number>(4);
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [autoCheckIn, setAutoCheckIn] = useState(true);
  const [notes, setNotes] = useState("");

  const fetchAvailability = useCallback(async () => {
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const res = await fetch(`/api/availability?date=${todayStr}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: ResourceAvailability[] = data.resources || [];
        setAvailability(list);
        if (data.summary) {
          setSummary({
            totalResources: data.summary.totalResources,
            fullyVacantCount: data.summary.fullyVacantCount ?? data.summary.vacantNow,
            bookedSeatsCount: data.summary.bookedSeatsCount ?? 0,
            vacantNow: data.summary.vacantNow,
          });
        }
        setSelectedResourceId((prev) => {
          if (prev && list.some((r) => r.resourceId === prev)) return prev;
          const firstMatching = list.find((r) =>
            compartment === "BOYS" ? r.code.startsWith("B-") : r.code.startsWith("G-")
          );
          return firstMatching ? firstMatching.resourceId : "";
        });
      }
    } catch (e) {
      console.error("Failed to load room occupancy for walk-in:", e);
    } finally {
      setLoading(false);
    }
  }, [compartment]);

  const fetchNextStudentId = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/next-student-id", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.nextStudentId) {
          setStudentId(data.nextStudentId);
        }
      }
    } catch (e) {
      console.error("Failed to load next student ID:", e);
    }
  }, []);

  useEffect(() => {
    fetchAvailability();
  }, [fetchAvailability]);

  useEffect(() => {
    fetchNextStudentId();
  }, [fetchNextStudentId]);

  useEffect(() => {
    const handleUpdate = () => {
      fetchAvailability();
    };
    window.addEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
  }, [fetchAvailability]);

  const handleCompartmentChange = (comp: "BOYS" | "GIRLS") => {
    setCompartment(comp);
    const match = availability.find((r) =>
      comp === "BOYS" ? r.code.startsWith("B-") : r.code.startsWith("G-")
    );
    if (match) setSelectedResourceId(match.resourceId);
  };

  const filteredSeats = availability.filter((r) =>
    compartment === "BOYS" ? r.code.startsWith("B-") : r.code.startsWith("G-")
  );

  const selectedSeat = availability.find((r) => r.resourceId === selectedResourceId);
  const selectedHoursSet = new Set(
    Array.from({ length: durationHours }, (_, i) => (startHour + i) % 24)
  );
  const hasShiftConflict = selectedSeat
    ? selectedSeat.slots.some((s) => selectedHoursSet.has(s.hour) && s.status !== "VACANT")
    : false;

  const endHour = (startHour + durationHours) % 24;
  const shiftWindowLabel = `${startHour.toString().padStart(2, "0")}:00 – ${endHour
    .toString()
    .padStart(2, "0")}:00`;

  const handleSlotClick = (res: ResourceAvailability, hour: number) => {
    const isBoys = res.code.startsWith("B-");
    setCompartment(isBoys ? "BOYS" : "GIRLS");
    setSelectedResourceId(res.resourceId);
    setStartHour(hour);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedResourceId) {
      toast.error("Please pick a library seat.");
      return;
    }
    if (hasShiftConflict) {
      toast.error("Selected shift overlaps an existing booking or maintenance block. Please pick a vacant time.");
      return;
    }
    if (!studentName.trim() || !studentEmail.trim() || !studentId.trim()) {
      toast.error("Student name, email, and Student ID are required.");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters for student login.");
      return;
    }

    setSubmitting(true);

    try {
      const now = new Date();
      const startLocal = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        startHour,
        0,
        0,
        0
      );
      const endsAtLocal = new Date(startLocal.getTime() + durationHours * 60 * 60 * 1000);

      const res = await fetch("/api/admin/walk-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceId: selectedResourceId,
          startsAt: startLocal.toISOString(),
          endsAt: endsAtLocal.toISOString(),
          durationHours,
          studentName: studentName.trim(),
          studentEmail: studentEmail.trim(),
          studentId: studentId.trim(),
          password,
          notes: notes.trim() || "Walk-in Desk Reservation",
          autoCheckIn,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to create walk-in booking");
      }

      toast.success(`Walk-in confirmed: ${data.booking.reference}`, {
        description: `Assigned Seat ${data.booking.resource.code} (${shiftWindowLabel} Daily • Ongoing).`,
      });

      // Clear student fields and auto-load next sequential Student ID
      setStudentName("");
      setStudentEmail("");
      setPassword("");
      setNotes("");
      await Promise.all([fetchNextStudentId(), fetchAvailability()]);

      notifyBookingUpdated();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Walk-in booking failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-sky-400" />
              Desk Walk-in Reservation Tool
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Click any green vacant slot in the room occupancy grid below or choose the student&apos;s desired shift time.
            </p>
          </div>
          {summary && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-medium">
                ● {summary.fullyVacantCount} of {summary.totalResources} Seats Unbooked
              </span>
              {summary.bookedSeatsCount > 0 && (
                <span className="px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 font-medium">
                  {summary.bookedSeatsCount} With Active Shifts
                </span>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Compartment Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400">
                Compartment
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCompartmentChange("BOYS")}
                  className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-2 ${
                    compartment === "BOYS"
                      ? "bg-sky-500/20 text-sky-300 border-sky-500/40 shadow-sm"
                      : "bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  <span>Boys Section (B-01..50)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCompartmentChange("GIRLS")}
                  className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-2 ${
                    compartment === "GIRLS"
                      ? "bg-pink-500/20 text-pink-300 border-pink-500/40 shadow-sm"
                      : "bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  <span>Girls Section (G-01..50)</span>
                </button>
              </div>
            </div>

            {/* Seat Picker */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400">
                Assigned Seat
              </label>
              <select
                value={selectedResourceId}
                onChange={(e) => setSelectedResourceId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {filteredSeats.map((res) => (
                  <option key={res.resourceId} value={res.resourceId}>
                    Seat {res.code} — {res.isFullyVacant ? "Fully Vacant" : res.hasBookedShift ? "Has Booked Shifts" : "Check Slots"} ({res.zoneName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Desired Shift Start Time & Duration */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Desired Shift Start Time *
              </label>
              <div className="relative">
                <select
                  value={startHour}
                  onChange={(e) => setStartHour(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3.5 py-2.5 text-xs text-white font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {HOURS.map((h) => (
                    <option key={h.hour} value={h.hour}>
                      {h.label} ({h.short})
                    </option>
                  ))}
                </select>
                <Clock className="h-3.5 w-3.5 text-sky-400 absolute left-3 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Shift Duration ({shiftWindowLabel})
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 4, 8].map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setDurationHours(hrs)}
                    className={`py-2.5 text-xs font-semibold rounded-xl border transition ${
                      durationHours === hrs
                        ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                        : "bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800"
                    }`}
                  >
                    {hrs}h
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition">
                <input
                  type="checkbox"
                  checked={autoCheckIn}
                  onChange={(e) => setAutoCheckIn(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 text-sky-500 focus:ring-sky-500 bg-slate-900"
                />
                <div className="text-xs">
                  <p className="font-semibold text-white">Auto Check-In at Desk</p>
                  <p className="text-[11px] text-slate-400">Mark student checked in immediately</p>
                </div>
              </label>
            </div>
          </div>

          {hasShiftConflict && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-300">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>
                Seat <strong>{selectedSeat?.code}</strong> is already occupied or blocked during{" "}
                <strong>{shiftWindowLabel}</strong>. Click a green vacant slot below to pick an open shift.
              </span>
            </div>
          )}

          {/* Student Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Student Full Name *
              </label>
              <input
                type="text"
                name="walkin_student_name"
                autoComplete="off"
                required
                placeholder="e.g. Rahul Sharma"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Student Email *
              </label>
              <input
                type="email"
                name="walkin_student_email"
                autoComplete="off"
                readOnly
                onFocus={(e) => {
                  e.currentTarget.readOnly = false;
                }}
                required
                placeholder="e.g. rahul@university.edu"
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Student / Roll ID *
              </label>
              <input
                type="text"
                name="walkin_student_id"
                autoComplete="off"
                required
                placeholder="e.g. STU-2026-04"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Account Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="walkin_student_password"
                  autoComplete="new-password"
                  readOnly
                  onFocus={(e) => {
                    e.currentTarget.readOnly = false;
                  }}
                  required
                  minLength={6}
                  placeholder="Min 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-3.5 pr-9 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200 transition"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            <span className="text-xs text-slate-400">
              Shift <strong className="text-sky-300 font-mono">{shiftWindowLabel}</strong> (Ongoing Daily) • Atomic conflict check enabled.
            </span>
            <button
              type="submit"
              disabled={
                submitting ||
                hasShiftConflict ||
                !selectedResourceId ||
                !studentName.trim() ||
                !studentEmail.trim() ||
                !studentId.trim() ||
                password.length < 6
              }
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 transition shadow-lg shadow-sky-600/20"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Assigning Seat...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Confirm Walk-in Reservation</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Live Whole-Room Occupancy Matrix */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              Live Room Occupancy ({compartment === "BOYS" ? "Boys Compartment" : "Girls Compartment"})
            </h3>
            <p className="text-xs text-slate-400">
              Click any green vacant slot to auto-select that seat and desired start hour.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Vacant
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/80" />
              Booked
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/80" />
              Maintenance
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
              Selected
            </span>
            <button
              type="button"
              onClick={fetchAvailability}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="Refresh occupancy"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-6 w-6 text-sky-400 animate-spin" />
            <span>Loading room occupancy...</span>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[820px]">
                {/* 24h Header */}
                <div className="flex items-center border-b border-slate-800 bg-slate-950 sticky top-0 z-10">
                  <div className="w-36 shrink-0 px-3 py-2.5 text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                    Seat
                  </div>
                  <div
                    className="flex-1 gap-1 py-2 px-2"
                    style={{ display: "grid", gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
                  >
                    {HOURS.map((h) => (
                      <div
                        key={h.hour}
                        className="text-center font-mono text-[10px] text-slate-400"
                        title={h.label}
                      >
                        {h.short}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Seat Rows */}
                <div className="divide-y divide-slate-800/60 max-h-[380px] overflow-y-auto">
                  {filteredSeats.map((res) => {
                    const isSelected = selectedResourceId === res.resourceId;
                    const isBoys = res.code.startsWith("B-");

                    return (
                      <div
                        key={res.resourceId}
                        className={`flex items-center hover:bg-slate-800/40 transition ${
                          isSelected ? "bg-sky-950/30 border-l-4 border-sky-500" : ""
                        }`}
                      >
                        <div className="w-36 shrink-0 px-3 py-2 flex items-center justify-between">
                          <span
                            className={`font-mono font-bold text-xs ${
                              isBoys ? "text-sky-300" : "text-pink-300"
                            }`}
                          >
                            {res.code}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded ${
                              res.isFullyVacant
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-rose-500/10 text-rose-300"
                            }`}
                          >
                            {res.isFullyVacant ? "Open" : "Partial"}
                          </span>
                        </div>

                        <div
                          className="flex-1 gap-1 p-1.5"
                          style={{ display: "grid", gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
                        >
                          {res.slots.map((slot) => {
                            const isHourSelected = isSelected && selectedHoursSet.has(slot.hour);
                            let bgClass =
                              "bg-emerald-500/20 hover:bg-emerald-500/40 border border-emerald-500/30 cursor-pointer";

                            if (slot.status === "BOOKED") {
                              bgClass =
                                "bg-rose-500/35 border border-rose-500/50 cursor-not-allowed";
                            } else if (slot.status === "BLOCKED") {
                              bgClass =
                                "bg-amber-500/30 border border-amber-500/40 cursor-not-allowed";
                            } else if (isHourSelected) {
                              bgClass =
                                "bg-sky-500 border border-sky-300 ring-1 ring-sky-300/60";
                            }

                            return (
                              <button
                                key={slot.hour}
                                type="button"
                                disabled={slot.status !== "VACANT"}
                                onClick={() => handleSlotClick(res, slot.hour)}
                                title={`${res.code} at ${slot.label}: ${slot.status}${
                                  slot.status === "VACANT" ? " (Click to select shift start)" : ""
                                }`}
                                className={`h-6 rounded transition ${bgClass}`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

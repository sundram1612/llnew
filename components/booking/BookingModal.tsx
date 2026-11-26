"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { notifyBookingUpdated } from "@/lib/events";
import { 
  X, 
  Calendar, 
  Clock, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ArrowRight,
  Sparkles,
  Users
} from "lucide-react";
import { ResourceAvailability } from "@/lib/booking/availability";

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  resource: ResourceAvailability | null;
  dateStr: string; // YYYY-MM-DD
  initialStartHour: number;
  initialDuration: number;
  onBookingSuccess: () => void;
}

export default function BookingModal({
  isOpen,
  onClose,
  resource,
  dateStr,
  initialStartHour,
  initialDuration = 4,
  onBookingSuccess,
}: BookingModalProps) {
  const router = useRouter();
  const [startHour, setStartHour] = useState<number>(initialStartHour);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<{ reference: string } | null>(null);

  if (!isOpen || !resource) return null;

  const endHour = startHour + duration;

  const formatHour = (hour: number) => {
    const h = hour % 24;
    const period = h < 12 ? "AM" : "PM";
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${displayHour}:00 ${period}`;
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceId: resource.resourceId,
          date: dateStr,
          startHour,
          startMinute: 0,
          durationHours: duration,
          notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to reserve shift");
      }

      setConfirmedBooking(data.booking);
      toast.success(`Seat ${resource.code} reserved!`, {
        description: `Booking Reference: ${data.booking.reference}`,
      });
      notifyBookingUpdated(data.booking);
      router.refresh();
      onBookingSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create reservation";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const isBoys = resource.code.startsWith("B-");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-lg p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center font-mono font-bold text-base ${
              isBoys 
                ? "bg-sky-500/20 text-sky-400 border border-sky-500/30" 
                : "bg-pink-500/20 text-pink-400 border border-pink-500/30"
            }`}>
              {resource.code}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                Reserve Seat {resource.code}
              </h3>
              <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Users className="h-3.5 w-3.5" />
                {resource.zoneName} • Ground Floor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirmedBooking ? (
          /* Confirmation Success View */
          <div className="text-center py-6 space-y-4">
            <div className="h-16 w-16 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h4 className="text-xl font-bold text-white">Shift Reserved Successfully!</h4>
              <p className="text-xs text-slate-400">
                Your study seat has been locked and confirmed.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2 max-w-xs mx-auto">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Booking Reference
              </span>
              <p className="font-mono text-xl font-extrabold text-indigo-400 tracking-wider">
                {confirmedBooking.reference}
              </p>
              <p className="text-[11px] text-slate-400">
                {dateStr} • {formatHour(startHour)} to {formatHour(endHour)}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-lg shadow-indigo-600/30 transition"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Booking Form */
          <form onSubmit={handleConfirm} className="space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Date and Target Seat Summary */}
            <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-slate-300">
                <Calendar className="h-4 w-4 text-indigo-400" />
                <strong>Starts:</strong> {dateStr}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/20">
                Ongoing Reserved Shift
              </span>
            </div>

            {/* Monthly / Ongoing Policy Banner */}
            <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-[11px] text-indigo-300 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
              <span>
                <strong>Occupied Everyday Until Released:</strong> Reserving locks this daily shift for you <strong>every day</strong> until you or library administration remove it. Other students cannot book this seat at this shift on any day.
              </span>
            </div>

            {/* Duration Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                Shift Duration:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[2, 4, 6, 8].map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDuration(dur)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                      duration === dur
                        ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/20"
                        : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    {dur}h {dur === 4 && <span className="text-[10px] block opacity-80">(Normal)</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* Start Time Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-300">
                  Starting Time:
                </label>
                <span className="text-xs font-mono text-indigo-300 font-semibold">
                  {formatHour(startHour)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={23}
                value={startHour}
                onChange={(e) => setStartHour(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>12:00 AM (00:00)</span>
                <span>12:00 PM (12:00)</span>
                <span>11:00 PM (23:00)</span>
              </div>
            </div>

            {/* Live Shift Preview Card */}
            <div className="p-4 rounded-2xl bg-indigo-950/20 border border-indigo-500/30 space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-300">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4" /> Daily Shift Hours:
                </span>
                <span>{duration} Hours / Day</span>
              </div>
              <p className="text-sm font-bold text-white font-mono">
                {formatHour(startHour)} ➔ {formatHour(endHour)} (Everyday)
              </p>
              <p className="text-[11px] text-slate-400">
                Daily check-in opens 15 minutes before {formatHour(startHour)}.
              </p>
            </div>

            {/* Student Note */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Note (Optional):
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. UPSC prep, Semester exam revision"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 transition flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Reserving Shift...
                  </>
                ) : (
                  <>
                    <span>Confirm & Reserve Shift</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

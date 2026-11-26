"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  XCircle, 
  Building2, 
  Users,
  MapPin
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { BOOKING_UPDATED_EVENT, notifyBookingUpdated } from "@/lib/events";

export interface BookingItem {
  id: string;
  reference: string;
  startsAt: string;
  endsAt: string;
  status: string;
  notes: string | null;
  resource: {
    code: string;
    type: string;
    zone: {
      name: string;
    };
  };
}

interface MyBookingsListProps {
  initialBookings: BookingItem[];
}

export default function MyBookingsList({ initialBookings }: MyBookingsListProps) {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingItem[]>(initialBookings);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [cancellingBooking, setCancellingBooking] = useState<BookingItem | null>(null);

  const fetchBookings = useCallback(async () => {
    try {
      const res = await fetch("/api/bookings?scope=upcoming", {
        cache: "no-store",
        headers: { "Pragma": "no-cache" },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.bookings) {
          setBookings(data.bookings);
        }
      }
    } catch (e) {
      console.error("Failed to refresh bookings:", e);
    }
  }, []);

  // Sync when parent server component re-renders
  useEffect(() => {
    setBookings(initialBookings);
  }, [initialBookings]);

  // Listen to cross-component booking events (e.g. when slot is reserved in TimelineGrid)
  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<BookingItem | undefined>;
      if (customEvent.detail && typeof customEvent.detail === "object" && "id" in customEvent.detail) {
        setBookings((prev) => {
          const exists = prev.some((b) => b.id === (customEvent.detail as BookingItem).id);
          if (exists) return prev;
          return [customEvent.detail as BookingItem, ...prev];
        });
      }
      fetchBookings();
    };

    window.addEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
  }, [fetchBookings]);

  const handleCheckIn = async (bookingId: string) => {
    setActionLoadingId(bookingId);

    try {
      const res = await fetch(`/api/bookings/${bookingId}/check-in`, { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to check in");
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: "CHECKED_IN" } : b))
      );
      toast.success("Checked in successfully! Have a great study shift.", {
        description: "Your arrival has been recorded.",
      });
      notifyBookingUpdated();
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Check-in failed");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingBooking) return;

    setActionLoadingId(cancellingBooking.id);

    try {
      const res = await fetch(`/api/bookings/${cancellingBooking.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Student requested cancellation" }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to cancel booking");
      }

      // Optimistically remove from list immediately
      setBookings((prev) => prev.filter((b) => b.id !== cancellingBooking.id));
      
      toast.success("Reservation cancelled", {
        description: `Seat ${cancellingBooking.resource.code} has been freed on the 24/7 timeline.`,
      });

      setCancellingBooking(null);
      // Notify TimelineGrid so it immediately turns green!
      notifyBookingUpdated();
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Cancellation failed");
    } finally {
      setActionLoadingId(null);
    }
  };

  const activeOrUpcoming = bookings.filter((b) => ["CONFIRMED", "CHECKED_IN"].includes(b.status));

  if (activeOrUpcoming.length === 0) {
    return (
      <div className="p-8 rounded-3xl bg-slate-900/40 border border-slate-800 text-center space-y-3">
        <div className="h-12 w-12 rounded-full bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
          <Calendar className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-white">No active shift reservations</h3>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">
          Explore our 24/7 seat availability below and click any green vacant slot to book your shift.
        </p>
      </div>
    );
  }

  const now = new Date().getTime();

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activeOrUpcoming.map((b) => {
          const bStart = new Date(b.startsAt);
          const bEnd = new Date(b.endsAt);
          const startMs = bStart.getTime();
          const endMs = bEnd.getTime();
          const isMultiDay = endMs - startMs > 24 * 3600 * 1000;

          const today = new Date();
          let shiftStartToday = new Date(today.getFullYear(), today.getMonth(), today.getDate(), bStart.getHours(), bStart.getMinutes()).getTime();
          let shiftEndToday = new Date(today.getFullYear(), today.getMonth(), today.getDate(), bEnd.getHours(), bEnd.getMinutes()).getTime();
          if (shiftEndToday <= shiftStartToday) {
            shiftEndToday += 24 * 3600 * 1000;
          }

          const fifteenMinsBefore = isMultiDay ? shiftStartToday - 15 * 60 * 1000 : startMs - 15 * 60 * 1000;
          const isCheckInOpen = isMultiDay
            ? now >= fifteenMinsBefore && now <= shiftEndToday
            : now >= fifteenMinsBefore && now <= endMs;

          const isBoys = b.resource.code.startsWith("B-");
          const isLoading = actionLoadingId === b.id;

          const dailyStartStr = bStart.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
          const dailyEndStr = bEnd.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });

          return (
            <div
              key={b.id}
              className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition space-y-4 shadow-xl"
            >
              <div>
                {/* Header Badge Row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      {b.reference}
                    </span>
                    {isMultiDay ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                        Assigned Shift • Daily
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
                      b.status === "CHECKED_IN"
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-sky-500/10 text-sky-400 border-sky-500/20"
                    }`}
                  >
                    {b.status === "CHECKED_IN" ? "Checked In" : "Confirmed"}
                  </span>
                </div>

                {/* Seat Details */}
                <div className="mt-3 flex items-center gap-3">
                  <div
                    className={`h-11 w-11 rounded-2xl flex items-center justify-center font-mono font-bold text-base ${
                      isBoys
                        ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                        : "bg-pink-500/15 text-pink-400 border border-pink-500/30"
                    }`}
                  >
                    {b.resource.code}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                      Seat {b.resource.code} • {b.resource.zone.name}
                    </h4>
                    <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3 w-3 text-sky-400" /> Ground Floor Facility
                    </p>
                  </div>
                </div>

                {/* Timing */}
                <div className="mt-4 p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-xs text-slate-300 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 font-mono font-bold text-white">
                      <Clock className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                      <span>{dailyStartStr} ➔ {dailyEndStr} (Daily Shift)</span>
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono">
                    {isMultiDay
                      ? `Active Shift • Occupied daily until you or admin release seat`
                      : `Date: ${bStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                  </p>
                  {b.notes && (
                    <p className="text-[11px] text-slate-400 truncate pt-0.5">
                      Note: {b.notes}
                    </p>
                  )}
                </div>
              </div>

              {/* Actions: Check In and Cancel */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                {b.status === "CHECKED_IN" ? (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>You are checked in</span>
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      disabled={!isCheckInOpen || isLoading}
                      onClick={() => handleCheckIn(b.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                        isCheckInOpen
                          ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20"
                          : "bg-slate-800 text-slate-400 cursor-not-allowed"
                      }`}
                      title={isCheckInOpen ? "Confirm your arrival" : "Check-in opens 15 mins before shift start"}
                    >
                      {isLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isCheckInOpen
                          ? "Self Check-In"
                          : "Check-in at " +
                            new Date(fifteenMinsBefore).toLocaleTimeString("en-US", {
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: true,
                            })}
                      </span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => setCancellingBooking(b)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700/60 hover:border-rose-500/30 text-xs font-medium transition"
                >
                  Release Seat / Leave Shift
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sleek React Confirmation Modal */}
      {cancellingBooking && (
        <ConfirmModal
          isOpen={!!cancellingBooking}
          title="Release Seat / Leave Shift?"
          message="Are you sure you want to leave this shift and release your seat? The seat will be vacated on the 24/7 timeline immediately for other students."
          detail={`Seat ${cancellingBooking.resource.code} (${cancellingBooking.resource.zone.name}) • Ref: ${cancellingBooking.reference}`}
          confirmText="Yes, Release Seat"
          cancelText="Keep Reservation"
          variant="danger"
          loading={actionLoadingId === cancellingBooking.id}
          onConfirm={handleConfirmCancel}
          onCancel={() => setCancellingBooking(null)}
        />
      )}
    </>
  );
}

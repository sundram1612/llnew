"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Calendar, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  UserCheck, 
  Search,
  Filter,
  ShieldAlert
} from "lucide-react";
import { toast } from "sonner";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { BOOKING_UPDATED_EVENT, notifyBookingUpdated } from "@/lib/events";

interface AdminBooking {
  id: string;
  reference: string;
  startsAt: string;
  endsAt: string;
  status: string; // CONFIRMED | CHECKED_IN | CANCELLED
  source: string; // WEB | ADMIN | WALK_IN
  notes: string | null;
  user: {
    id: string;
    fullName: string;
    email: string;
    studentId: string | null;
  };
  resource: {
    code: string;
    zone: {
      name: string;
    };
  };
}

export default function LiveAdminBookings() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Override action state
  const [overrideTarget, setOverrideTarget] = useState<{
    booking: AdminBooking;
    action: "CHECK_IN" | "CANCEL";
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const res = await fetch(`/api/admin/bookings?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings || []);
      }
    } catch (e) {
      console.error("Failed to load admin bookings:", e);
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBookings();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchBookings]);

  useEffect(() => {
    const handleUpdate = () => {
      fetchBookings();
    };
    window.addEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
  }, [fetchBookings]);

  const handleConfirmOverride = async () => {
    if (!overrideTarget) return;
    setIsProcessing(true);

    try {
      const res = await fetch(`/api/admin/bookings/${overrideTarget.booking.id}/override`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: overrideTarget.action,
          reason: overrideReason.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Override failed");
      }

      toast.success(
        overrideTarget.action === "CHECK_IN"
          ? `Checked in ${overrideTarget.booking.user.fullName} (${overrideTarget.booking.resource.code})`
          : `Cancelled shift for ${overrideTarget.booking.user.fullName} (${overrideTarget.booking.resource.code})`,
        { description: "Database and live availability updated." }
      );

      setOverrideTarget(null);
      setOverrideReason("");
      fetchBookings();
      notifyBookingUpdated();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Override action failed");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Calendar className="h-5 w-5 text-emerald-400" />
            Live Library Shifts Management
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Real-time shift log across Ground Floor Boys & Girls compartments with staff overrides.
          </p>
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-2">
          {["ALL", "CONFIRMED", "CHECKED_IN", "CANCELLED"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                statusFilter === st
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800"
              }`}
            >
              {st === "ALL" ? "All Shifts" : st === "CHECKED_IN" ? "Checked-In" : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <input
          type="text"
          placeholder="Filter by student name, email, booking reference (BK-...), or seat code (B-05)..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      {/* Bookings Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-800/80">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="uppercase bg-slate-950 text-[11px] text-slate-400 border-b border-slate-800 font-semibold tracking-wider">
            <tr>
              <th className="px-4 py-3">Reference / Seat</th>
              <th className="px-4 py-3">Student Name</th>
              <th className="px-4 py-3">Shift Interval</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Staff Overrides</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 bg-slate-900/30">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <Loader2 className="h-5 w-5 text-emerald-400 animate-spin mx-auto" />
                </td>
              </tr>
            ) : bookings.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  No bookings found for the current query.
                </td>
              </tr>
            ) : (
              bookings.map((b) => {
                const starts = new Date(b.startsAt);
                const ends = new Date(b.endsAt);
                const isBoys = b.resource.zone.name.toLowerCase().includes("boys") || b.resource.code.startsWith("B-");

                return (
                  <tr key={b.id} className="hover:bg-slate-800/30 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded font-mono font-bold text-xs ${
                          isBoys
                            ? "bg-sky-500/10 text-sky-400 border border-sky-500/20"
                            : "bg-pink-500/10 text-pink-400 border border-pink-500/20"
                        }`}>
                          {b.resource.code}
                        </span>
                        <span className="font-mono text-slate-400">{b.reference}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-0.5">{b.resource.zone.name}</span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{b.user.fullName}</p>
                      <p className="font-mono text-[11px] text-slate-400">{b.user.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-200">
                        <Clock className="h-3 w-3 text-slate-400" />
                        <span>
                          {starts.toLocaleDateString([], { month: "short", day: "numeric" })},{" "}
                          {starts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {ends.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                        b.source === "WALK_IN"
                          ? "bg-sky-500/10 text-sky-400 border-sky-500/20"
                          : "bg-slate-800 text-slate-400 border-slate-700/60"
                      }`}>
                        {b.source}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        b.status === "CHECKED_IN"
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : b.status === "CONFIRMED"
                          ? "bg-sky-500/10 text-sky-400 border-sky-500/20"
                          : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                      }`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {b.status === "CONFIRMED" && (
                          <button
                            type="button"
                            onClick={() => setOverrideTarget({ booking: b, action: "CHECK_IN" })}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 border border-emerald-500/20 transition"
                          >
                            Desk Check-In
                          </button>
                        )}
                        {b.status !== "CANCELLED" && (
                          <button
                            type="button"
                            onClick={() => setOverrideTarget({ booking: b, action: "CANCEL" })}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-600 border border-rose-500/20 transition"
                          >
                            Vacate Seat
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(overrideTarget)}
        title={overrideTarget?.action === "CHECK_IN" ? "Staff Desk Check-In" : "Vacate Seat / Remove Student from Shift"}
        message={
          overrideTarget?.action === "CHECK_IN"
            ? `Perform staff check-in for ${overrideTarget?.booking.user.fullName} on Seat ${overrideTarget?.booking.resource.code}?`
            : `Remove ${overrideTarget?.booking.user.fullName} from Seat ${overrideTarget?.booking.resource.code}? The daily shift will be vacated immediately and reopened for other students.`
        }
        confirmText={overrideTarget?.action === "CHECK_IN" ? "Confirm Check-In" : "Vacate Seat"}
        variant={overrideTarget?.action === "CHECK_IN" ? "info" : "danger"}
        loading={isProcessing}
        onConfirm={handleConfirmOverride}
        onCancel={() => setOverrideTarget(null)}
      />
    </div>
  );
}

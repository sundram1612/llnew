"use client";

import { useState } from "react";
import { 
  UserX, 
  Clock, 
  Sparkles, 
  Loader2, 
  CheckCircle2, 
  AlertTriangle,
  RefreshCw
} from "lucide-react";
import { toast } from "sonner";
import { notifyBookingUpdated } from "@/lib/events";

interface ReleasedItem {
  id: string;
  reference: string;
  seatCode: string;
  compartment: string;
  studentName: string;
  shiftTime: string;
}

export default function NoShowReleasePanel() {
  const [running, setRunning] = useState(false);
  const [lastRunResult, setLastRunResult] = useState<{
    count: number;
    bookings: ReleasedItem[];
    timestamp: string;
  } | null>(null);

  const handleRunRelease = async () => {
    setRunning(true);
    try {
      const res = await fetch("/api/admin/no-show-release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graceMinutes: 15 }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to run no-show release");
      }

      setLastRunResult({
        count: data.releasedCount,
        bookings: data.releasedBookings || [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });

      if (data.releasedCount > 0) {
        toast.success(`Released ${data.releasedCount} no-show shift(s)`, {
          description: "Unclaimed seats are now vacant and open for other students.",
        });
        notifyBookingUpdated();
      } else {
        toast.info("No unclaimed shifts found", {
          description: "All active students have either checked in or are within their shift window.",
        });
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Cleanup failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserX className="h-5 w-5 text-amber-400" />
            Automated No-Show Release
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Vacate seats where students have failed to check in within 15 minutes of shift start.
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={handleRunRelease}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 disabled:opacity-50 transition shadow-lg shadow-amber-600/20 shrink-0"
        >
          {running ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Scanning Shifts...</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4" />
              <span>Run No-Show Cleanup Now</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
          <span className="text-slate-400 flex items-center gap-1.5 font-medium">
            <Clock className="h-3.5 w-3.5 text-indigo-400" />
            Check-In Grace Window
          </span>
          <p className="text-sm font-bold text-white">15 Minutes</p>
          <p className="text-[11px] text-slate-400">Past daily shift start time</p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
          <span className="text-slate-400 flex items-center gap-1.5 font-medium">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Action on Expiry
          </span>
          <p className="text-sm font-bold text-emerald-400">Vacates Seat to Green</p>
          <p className="text-[11px] text-slate-400">Immediately available to book</p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
          <span className="text-slate-400 flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 text-sky-400" />
            Background Cron Endpoint
          </span>
          <p className="text-xs font-mono font-bold text-sky-300 truncate">/api/cron/release-no-shows</p>
          <p className="text-[11px] text-slate-400">Can be triggered by scheduler</p>
        </div>
      </div>

      {lastRunResult && (
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-white">
              Last Scan Result ({lastRunResult.timestamp}):
            </span>
            <span className={lastRunResult.count > 0 ? "text-amber-400" : "text-emerald-400"}>
              {lastRunResult.count} Seat{lastRunResult.count === 1 ? "" : "s"} Vacated
            </span>
          </div>

          {lastRunResult.bookings.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {lastRunResult.bookings.map((b) => (
                <div key={b.id} className="p-2.5 rounded-lg bg-slate-900 border border-amber-500/20 text-xs space-y-0.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-white">Seat {b.seatCode}</span>
                    <span className="text-amber-400 font-mono text-[11px]">{b.reference}</span>
                  </div>
                  <p className="text-slate-300 text-[11px]">{b.studentName} • {b.compartment}</p>
                  <p className="text-slate-400 text-[10px]">{b.shiftTime}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

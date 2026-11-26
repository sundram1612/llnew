"use client";

import { useState } from "react";
import { Sliders, Save, CheckCircle2, AlertCircle, Loader2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface SeatCapacityControllerProps {
  initialBoys: number;
  initialGirls: number;
}

export default function SeatCapacityController({
  initialBoys,
  initialGirls,
}: SeatCapacityControllerProps) {
  const router = useRouter();
  const [boysLimit, setBoysLimit] = useState<number>(initialBoys);
  const [girlsLimit, setGirlsLimit] = useState<number>(initialGirls);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSuccess(null);
    setError(null);

    try {
      const res = await fetch("/api/admin/seat-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ boysLimit, girlsLimit }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update seat limits");

      setSuccess(`Updated! Now showing ${data.totalVisible} active seats (${data.boysLimit} Boys + ${data.girlsLimit} Girls)`);
      toast.success("Seat capacity updated", {
        description: `Now showing ${data.totalVisible} active seats (${data.boysLimit} Boys + ${data.girlsLimit} Girls)`,
      });
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An error occurred";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const total = boysLimit + girlsLimit;

  return (
    <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sliders className="h-5 w-5 text-indigo-400" />
            Adjust Active Seat Capacity (Ground Floor)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Easily change how many seats students can view and reserve in each compartment.
          </p>
        </div>
        <div className="px-3 py-1 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold">
          Total Active Seats: {total} / 100
        </div>
      </div>

      {success && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        {/* Boys Compartment Control */}
        <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-sky-300 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-sky-400" /> Boys Compartment
            </span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">
              {boysLimit} Seats Active
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={50}
            value={boysLimit}
            onChange={(e) => setBoysLimit(parseInt(e.target.value, 10))}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Min: 1</span>
            <input
              type="number"
              min={1}
              max={50}
              value={boysLimit}
              onChange={(e) => setBoysLimit(Math.max(1, Math.min(50, parseInt(e.target.value || "1", 10))))}
              className="w-16 px-2 py-1 rounded bg-slate-800 border border-slate-700 text-center font-mono text-xs text-white"
            />
            <span>Max: 50 (B-01..B-50)</span>
          </div>
        </div>

        {/* Girls Compartment Control */}
        <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-pink-300 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-pink-400" /> Girls Compartment
            </span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-pink-500/10 text-pink-400 border border-pink-500/20">
              {girlsLimit} Seats Active
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={50}
            value={girlsLimit}
            onChange={(e) => setGirlsLimit(parseInt(e.target.value, 10))}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Min: 1</span>
            <input
              type="number"
              min={1}
              max={50}
              value={girlsLimit}
              onChange={(e) => setGirlsLimit(Math.max(1, Math.min(50, parseInt(e.target.value || "1", 10))))}
              className="w-16 px-2 py-1 rounded bg-slate-800 border border-slate-700 text-center font-mono text-xs text-white"
            />
            <span>Max: 50 (G-01..G-50)</span>
          </div>
        </div>

        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-lg shadow-indigo-600/30 transition flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Saving changes...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" /> Save Seat Capacity
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

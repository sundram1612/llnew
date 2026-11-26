"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Wrench, 
  AlertTriangle, 
  Clock, 
  Trash2, 
  Plus, 
  Loader2, 
  Building2, 
  CheckCircle2,
  Calendar
} from "lucide-react";
import { toast } from "sonner";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { BOOKING_UPDATED_EVENT, notifyBookingUpdated } from "@/lib/events";

interface Resource {
  id: string;
  code: string;
  type: string;
  zone: {
    id: string;
    name: string;
  };
}

interface BlockItem {
  id: string;
  resourceId: string;
  reason: string;
  startsAt: string;
  endsAt: string;
  createdBy: string | null;
  resource: {
    code: string;
    zone: {
      name: string;
    };
  };
}

const COMMON_REASONS = [
  "Deep Sanitization & Cleaning",
  "Power Socket & Wire Repair",
  "Chair / Desk Maintenance",
  "Network / Reading Lamp Issue",
];

export default function MaintenanceBlocker() {
  const [blocks, setBlocks] = useState<BlockItem[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form states
  const [selectedCompartment, setSelectedCompartment] = useState<"ALL" | "BOYS" | "GIRLS">("ALL");
  const [selectedResourceId, setSelectedResourceId] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [durationPreset, setDurationPreset] = useState<"4h" | "8h" | "24h">("4h");

  // Deletion confirm modal
  const [unblockingItem, setUnblockingItem] = useState<BlockItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchBlocks = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/blocks");
      if (res.ok) {
        const data = await res.json();
        setBlocks(data.blocks || []);
      }
    } catch (e) {
      console.error("Failed to fetch maintenance blocks:", e);
    }
  }, []);

  const fetchResources = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/seats");
      if (res.ok) {
        const data = await res.json();
        setResources(data.resources || []);
        if (data.resources?.length > 0 && !selectedResourceId) {
          setSelectedResourceId(data.resources[0].id);
        }
      }
    } catch (e) {
      console.error("Failed to fetch seats:", e);
    }
  }, [selectedResourceId]);

  useEffect(() => {
    Promise.all([fetchBlocks(), fetchResources()]).finally(() => setLoading(false));
  }, [fetchBlocks, fetchResources]);

  useEffect(() => {
    const handleUpdate = () => {
      fetchBlocks();
    };
    window.addEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
  }, [fetchBlocks]);

  // Filtered resources based on compartment
  const filteredResources = resources.filter((r) => {
    if (selectedCompartment === "BOYS") {
      return r.zone.name.toLowerCase().includes("boys") || r.code.startsWith("B-");
    }
    if (selectedCompartment === "GIRLS") {
      return r.zone.name.toLowerCase().includes("girls") || r.code.startsWith("G-");
    }
    return true;
  });

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedResourceId) {
      toast.error("Please choose a seat to block.");
      return;
    }
    if (!reason.trim()) {
      toast.error("Please specify a maintenance reason.");
      return;
    }

    setSubmitting(true);

    try {
      const now = new Date();
      let hoursToAdd = 4;
      if (durationPreset === "8h") hoursToAdd = 8;
      if (durationPreset === "24h") hoursToAdd = 24;

      const startsAt = now.toISOString();
      const endsAt = new Date(now.getTime() + hoursToAdd * 60 * 60 * 1000).toISOString();

      const res = await fetch("/api/admin/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceId: selectedResourceId,
          reason: reason.trim(),
          startsAt,
          endsAt,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to create maintenance block");
      }

      toast.success(`Seat placed under maintenance (${durationPreset})`, {
        description: `Blocked for: ${reason.trim()}`,
      });

      setReason("");
      fetchBlocks();
      notifyBookingUpdated();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Maintenance block failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmUnblock = async () => {
    if (!unblockingItem) return;
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/admin/blocks/${unblockingItem.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to lift block");
      }

      toast.success(`Seat ${unblockingItem.resource.code} is now active and vacant`, {
        description: "Maintenance block removed successfully.",
      });

      setBlocks((prev) => prev.filter((b) => b.id !== unblockingItem.id));
      setUnblockingItem(null);
      notifyBookingUpdated();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to unblock");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Wrench className="h-5 w-5 text-amber-400" />
              Seat Maintenance Blocker
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Block any Ground Floor seat for cleaning or repairs. Blocked seats show as Yellow/Disabled on student matrix.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {blocks.length} Active Block{blocks.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {/* Schedule Block Form */}
        <form onSubmit={handleCreateBlock} className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-4">
          <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <Plus className="h-3.5 w-3.5 text-indigo-400" />
            Place Seat Into Maintenance
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Compartment filter */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Target Compartment
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["ALL", "BOYS", "GIRLS"] as const).map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => {
                      setSelectedCompartment(comp);
                      const matching = resources.filter((r) => {
                        if (comp === "BOYS") return r.code.startsWith("B-");
                        if (comp === "GIRLS") return r.code.startsWith("G-");
                        return true;
                      });
                      if (matching.length > 0) setSelectedResourceId(matching[0].id);
                    }}
                    className={`py-1.5 text-xs font-semibold rounded-lg border transition ${
                      selectedCompartment === comp
                        ? comp === "BOYS"
                          ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                          : comp === "GIRLS"
                          ? "bg-pink-500/20 text-pink-300 border-pink-500/40"
                          : "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
                        : "bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800"
                    }`}
                  >
                    {comp === "ALL" ? "All" : comp === "BOYS" ? "Boys" : "Girls"}
                  </button>
                ))}
              </div>
            </div>

            {/* Seat Dropdown */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Select Seat Code
              </label>
              <select
                value={selectedResourceId}
                onChange={(e) => setSelectedResourceId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {filteredResources.map((res) => (
                  <option key={res.id} value={res.id}>
                    Seat {res.code} — ({res.zone.name})
                  </option>
                ))}
              </select>
            </div>

            {/* Duration Preset */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Maintenance Window
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["4h", "8h", "24h"] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDurationPreset(preset)}
                    className={`py-1.5 text-xs font-semibold rounded-lg border transition ${
                      durationPreset === preset
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                        : "bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800"
                    }`}
                  >
                    {preset === "4h" ? "4 Hours" : preset === "8h" ? "8 Hours" : "24 Hours"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Reason input with quick tags */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-400">
              Reason / Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Socket repair, sanitization, inspection..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {COMMON_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-slate-700/60 transition"
                >
                  + {r}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting || !selectedResourceId || !reason.trim()}
              className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 disabled:opacity-50 transition shadow-lg shadow-amber-600/20"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Placing Under Maintenance...</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Activate Maintenance Block</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Active Blocks List */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Current Maintenance Blocks
          </h3>

          {loading ? (
            <div className="py-8 text-center">
              <Loader2 className="h-5 w-5 text-indigo-400 animate-spin mx-auto" />
            </div>
          ) : blocks.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-950/40 border border-slate-800/60 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              <span>All 100 library seats are fully operational. Zero maintenance blocks.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {blocks.map((b) => {
                const isBoys = b.resource.zone.name.toLowerCase().includes("boys") || b.resource.code.startsWith("B-");
                const starts = new Date(b.startsAt);
                const ends = new Date(b.endsAt);

                return (
                  <div
                    key={b.id}
                    className="p-4 rounded-xl bg-slate-950/80 border border-amber-500/30 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className={`px-2 py-0.5 rounded text-xs font-bold font-mono ${
                          isBoys
                            ? "bg-sky-500/10 text-sky-400 border border-sky-500/20"
                            : "bg-pink-500/10 text-pink-400 border border-pink-500/20"
                        }`}>
                          Seat {b.resource.code}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-400 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Maintenance
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-white mt-2">
                        {b.reason}
                      </p>

                      <div className="text-[11px] text-slate-400 mt-2 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3 w-3 text-slate-500" />
                          <span>
                            {starts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — {ends.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <div className="text-slate-400">
                          {b.resource.zone.name}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">
                        By {b.createdBy || "Admin"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setUnblockingItem(b)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition"
                      >
                        <Trash2 className="h-3 w-3 text-rose-400" />
                        <span>Lift Block</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal for unblocking */}
      <ConfirmModal
        isOpen={Boolean(unblockingItem)}
        title="Lift Maintenance Block"
        message={`Are you sure you want to lift maintenance for Seat ${unblockingItem?.resource.code}? The seat will immediately become available for student booking.`}
        confirmText="Lift Block & Activate Seat"
        variant="info"
        loading={isDeleting}
        onConfirm={handleConfirmUnblock}
        onCancel={() => setUnblockingItem(null)}
      />
    </div>
  );
}

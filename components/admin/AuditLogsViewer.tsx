"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  FileText, 
  Shield, 
  Clock, 
  Loader2, 
  RefreshCw 
} from "lucide-react";

interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  } | null;
}

export default function AuditLogsViewer() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/audit-logs");
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (e) {
      console.error("Failed to load audit logs:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const getActionBadge = (action: string) => {
    switch (action) {
      case "CREATE_BOOKING":
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      case "CANCEL_BOOKING":
        return "bg-rose-500/10 text-rose-400 border-rose-500/20";
      case "CREATE_BLOCK":
        return "bg-amber-500/10 text-amber-400 border-amber-500/20";
      case "DELETE_BLOCK":
        return "bg-sky-500/10 text-sky-400 border-sky-500/20";
      case "USER_SUSPEND":
        return "bg-purple-500/10 text-purple-400 border-purple-500/20";
      case "USER_ACTIVATE":
        return "bg-teal-500/10 text-teal-400 border-teal-500/20";
      case "CHECK_IN":
        return "bg-indigo-500/10 text-indigo-400 border-indigo-500/20";
      case "UPDATE_SEAT_CONFIG":
        return "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";
      default:
        return "bg-slate-800 text-slate-300 border-slate-700";
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-400" />
            Security & Operations Audit Trail
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Immutable log of staff actions, overrides, capacity adjustments, and cancellations.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchLogs}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800/80">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="uppercase bg-slate-950 text-[11px] text-slate-400 border-b border-slate-800 font-semibold tracking-wider">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Event Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 bg-slate-900/30">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center">
                  <Loader2 className="h-5 w-5 text-indigo-400 animate-spin mx-auto" />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                  No audit logs recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => {
                const date = new Date(log.createdAt);

                return (
                  <tr key={log.id} className="hover:bg-slate-800/30 transition">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {date.toLocaleDateString([], { month: "short", day: "numeric" })}{" "}
                      {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{log.actor?.fullName || "System Engine"}</p>
                      <p className="text-[10px] font-mono text-slate-400">{log.actor?.email || "internal"}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${getActionBadge(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                      {log.targetType}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {log.details || "—"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

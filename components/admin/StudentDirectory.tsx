"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Users, 
  Search, 
  ShieldAlert, 
  ShieldCheck, 
  Loader2, 
  Calendar,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";
import ConfirmModal from "@/components/ui/ConfirmModal";

interface StudentUser {
  id: string;
  fullName: string;
  email: string;
  studentId: string | null;
  role: string;
  status: string; // ACTIVE | SUSPENDED
  createdAt: string;
  _count: {
    bookings: number;
  };
}

export default function StudentDirectory() {
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");

  // Status toggle confirmation modal
  const [modifyingStudent, setModifyingStudent] = useState<StudentUser | null>(null);
  const [targetStatus, setTargetStatus] = useState<"ACTIVE" | "SUSPENDED">("ACTIVE");
  const [isUpdating, setIsUpdating] = useState(false);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setStudents(data.users || []);
      }
    } catch (e) {
      console.error("Failed to load students:", e);
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStudents();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchStudents]);

  const handleOpenStatusModal = (student: StudentUser, nextStatus: "ACTIVE" | "SUSPENDED") => {
    setModifyingStudent(student);
    setTargetStatus(nextStatus);
  };

  const handleConfirmStatusChange = async () => {
    if (!modifyingStudent) return;
    setIsUpdating(true);

    try {
      const res = await fetch(`/api/admin/users/${modifyingStudent.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to update student status");
      }

      toast.success(
        targetStatus === "SUSPENDED"
          ? `Account suspended for ${modifyingStudent.fullName}`
          : `Account reactivated for ${modifyingStudent.fullName}`,
        {
          description: targetStatus === "SUSPENDED" 
            ? "Student session has been revoked and booking privileges paused."
            : "Student can now log in and reserve study shifts.",
        }
      );

      setStudents((prev) =>
        prev.map((s) => (s.id === modifyingStudent.id ? { ...s, status: targetStatus } : s))
      );
      setModifyingStudent(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update account");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-purple-400" />
            Registered Student Directory
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Search, inspect booking histories, and manage student account privileges.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2">
          {(["ALL", "ACTIVE", "SUSPENDED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                statusFilter === st
                  ? st === "SUSPENDED"
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    : "bg-purple-500/20 text-purple-300 border-purple-500/40"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800"
              }`}
            >
              {st === "ALL" ? "All Students" : st === "ACTIVE" ? "Active" : "Suspended"}
            </button>
          ))}
        </div>
      </div>

      {/* Live Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <input
          type="text"
          placeholder="Search by student name, university email, or roll/student ID..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-800/80">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="uppercase bg-slate-950 text-[11px] text-slate-400 border-b border-slate-800 font-semibold tracking-wider">
            <tr>
              <th className="px-4 py-3">Student Name</th>
              <th className="px-4 py-3">Email Address</th>
              <th className="px-4 py-3">Student ID</th>
              <th className="px-4 py-3 text-center">Shifts Booked</th>
              <th className="px-4 py-3">Account Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 bg-slate-900/30">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <Loader2 className="h-5 w-5 text-purple-400 animate-spin mx-auto" />
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  No students found matching your criteria.
                </td>
              </tr>
            ) : (
              students.map((stu) => (
                <tr key={stu.id} className="hover:bg-slate-800/30 transition">
                  <td className="px-4 py-3 font-semibold text-white">
                    {stu.fullName}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-400">
                    {stu.email}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {stu.studentId ? (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700/60">
                        {stu.studentId}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="font-semibold text-white bg-slate-800 px-2 py-0.5 rounded">
                      {stu._count.bookings}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        stu.status === "ACTIVE"
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                      }`}
                    >
                      {stu.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {stu.status === "ACTIVE" ? (
                      <button
                        type="button"
                        onClick={() => handleOpenStatusModal(stu, "SUSPENDED")}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-600 border border-rose-500/20 transition"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenStatusModal(stu, "ACTIVE")}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 border border-emerald-500/20 transition"
                      >
                        Reactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(modifyingStudent)}
        title={targetStatus === "SUSPENDED" ? "Suspend Student Account" : "Reactivate Student Account"}
        message={
          targetStatus === "SUSPENDED"
            ? `Are you sure you want to suspend ${modifyingStudent?.fullName}? Their current login session will be revoked immediately and they will not be able to book any library shifts.`
            : `Are you sure you want to reactivate ${modifyingStudent?.fullName}? They will be permitted to log in and reserve library shifts again.`
        }
        confirmText={targetStatus === "SUSPENDED" ? "Confirm Suspension" : "Confirm Reactivation"}
        variant={targetStatus === "SUSPENDED" ? "danger" : "info"}
        loading={isUpdating}
        onConfirm={handleConfirmStatusChange}
        onCancel={() => setModifyingStudent(null)}
      />
    </div>
  );
}

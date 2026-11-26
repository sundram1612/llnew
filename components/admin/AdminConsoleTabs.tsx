"use client";

import { useState } from "react";
import { 
  Sliders, 
  Wrench, 
  UserCheck, 
  Users, 
  Calendar, 
  FileText,
  ShieldCheck
} from "lucide-react";
import SeatCapacityController from "@/components/admin/SeatCapacityController";
import MaintenanceBlocker from "@/components/admin/MaintenanceBlocker";
import WalkInBookingTool from "@/components/admin/WalkInBookingTool";
import StudentDirectory from "@/components/admin/StudentDirectory";
import LiveAdminBookings from "@/components/admin/LiveAdminBookings";
import AuditLogsViewer from "@/components/admin/AuditLogsViewer";
import NoShowReleasePanel from "@/components/admin/NoShowReleasePanel";

interface AdminConsoleTabsProps {
  initialBoys: number;
  initialGirls: number;
}

export default function AdminConsoleTabs({ initialBoys, initialGirls }: AdminConsoleTabsProps) {
  const [activeTab, setActiveTab] = useState<"capacity" | "walkin" | "students" | "shifts">("capacity");

  const tabs = [
    {
      id: "capacity" as const,
      label: "Capacity & Maintenance",
      icon: Sliders,
      description: "Dynamic seat counts & maintenance blocks",
    },
    {
      id: "walkin" as const,
      label: "Desk Walk-ins",
      icon: UserCheck,
      description: "Quick shift assignment for desk arrivals",
    },
    {
      id: "students" as const,
      label: "Student Directory",
      icon: Users,
      description: "User privilege and account management",
    },
    {
      id: "shifts" as const,
      label: "Live Shifts & Logs",
      icon: Calendar,
      description: "Today's bookings & staff audit trail",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive
                  ? "bg-purple-600 text-white shadow-lg shadow-purple-600/25 border border-purple-500"
                  : "bg-slate-900/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {activeTab === "capacity" && (
        <div className="space-y-6">
          <SeatCapacityController initialBoys={initialBoys} initialGirls={initialGirls} />
          <MaintenanceBlocker />
        </div>
      )}

      {activeTab === "walkin" && (
        <div>
          <WalkInBookingTool />
        </div>
      )}

      {activeTab === "students" && (
        <div>
          <StudentDirectory />
        </div>
      )}

      {activeTab === "shifts" && (
        <div className="space-y-6">
          <NoShowReleasePanel />
          <LiveAdminBookings />
          <AuditLogsViewer />
        </div>
      )}
    </div>
  );
}

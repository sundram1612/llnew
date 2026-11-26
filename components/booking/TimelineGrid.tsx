"use client";

import { useState, useEffect } from "react";
import BookingModal from "./BookingModal";
import { 
  Clock, 
  Calendar, 
  Loader2, 
  Info, 
  CheckCircle2, 
  Users 
} from "lucide-react";
import { HourSlot, ResourceAvailability } from "@/lib/booking/availability";
import { BOOKING_UPDATED_EVENT } from "@/lib/events";

interface ZoneItem {
  id: string;
  name: string;
  floor: string | null;
  description: string | null;
}

interface AvailabilityData {
  date: string;
  dayOfWeek: string;
  summary: {
    totalResources: number;
    vacantNow: number;
    fullyVacantCount?: number;
    bookedSeatsCount?: number;
    zonesCount: number;
  };
  zones: ZoneItem[];
  resources: ResourceAvailability[];
}

interface TimelineGridProps {
  onSelectSlot?: (resource: ResourceAvailability, startHour: number, durationHours: number) => void;
  selectedResourceId?: string | null;
  selectedStartHour?: number | null;
  selectedDuration?: number;
}

const HOURS = Array.from({ length: 24 }, (_, i) => ({
  hour: i,
  label: `${i.toString().padStart(2, "0")}:00`,
  short: i === 0 ? "12A" : i < 12 ? `${i}A` : i === 12 ? "12P" : `${i - 12}P`,
}));

const SHIFT_PRESETS = [
  { label: "Morning (08:00 - 12:00)", start: 8, duration: 4 },
  { label: "Afternoon (12:00 - 16:00)", start: 12, duration: 4 },
  { label: "Evening (16:00 - 20:00)", start: 16, duration: 4 },
  { label: "Night (20:00 - 00:00)", start: 20, duration: 4 },
  { label: "Late Night (00:00 - 04:00)", start: 0, duration: 4 },
  { label: "Dawn (04:00 - 08:00)", start: 4, duration: 4 },
];

export default function TimelineGrid({
  onSelectSlot,
  selectedResourceId,
  selectedStartHour,
  selectedDuration = 4,
}: TimelineGridProps) {
  const [data, setData] = useState<AvailabilityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split("T")[0];
  });
  const [selectedZone, setSelectedZone] = useState<string>("ALL");
  const [onlyVacantNow, setOnlyVacantNow] = useState(false);
  const [activeShiftPreset, setActiveShiftPreset] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [bookingTarget, setBookingTarget] = useState<{
    resource: ResourceAvailability;
    startHour: number;
    duration: number;
  } | null>(null);

  // Quick dates (Today, Tomorrow, Day After)
  const todayStr = new Date().toISOString().split("T")[0];
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split("T")[0];
  const dayAfterStr = new Date(Date.now() + 86400000 * 2).toISOString().split("T")[0];

  useEffect(() => {
    async function fetchAvailability() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedDate) params.set("date", selectedDate);
        if (selectedZone !== "ALL") params.set("zoneId", selectedZone);

        const res = await fetch(`/api/availability?${params.toString()}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error?.message || `Server returned ${res.status}`);
        }
        const json = await res.json();
        setData(json);
      } catch (err) {
        console.error("Availability fetch error:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchAvailability();
  }, [selectedDate, selectedZone, refreshKey]);

  // Real-time synchronization when any booking or block is updated
  useEffect(() => {
    const handleUpdate = () => {
      setRefreshKey((k) => k + 1);
    };
    window.addEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKING_UPDATED_EVENT, handleUpdate);
  }, []);

  const selectedPresetObj = SHIFT_PRESETS.find((p) => p.label === activeShiftPreset) || null;

  const filteredResources = (data?.resources || []).filter((r) => {
    if (!onlyVacantNow) return true;

    if (selectedPresetObj) {
      // Check if every hour in the selected 4h shift preset is VACANT
      for (let i = 0; i < selectedPresetObj.duration; i++) {
        const hr = (selectedPresetObj.start + i) % 24;
        const slot = r.slots.find((s) => s.hour === hr);
        if (!slot || slot.status !== "VACANT") return false;
      }
      return true;
    }

    // Default: show only seats that are completely unbooked / vacant across all 24 hours
    return r.isFullyVacant ?? r.slots.every((s) => s.status === "VACANT");
  });

  return (
    <div className="space-y-6">
      {/* Dynamic Controls Header */}
      <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
        {/* Date Selector Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-indigo-400" />
              Date:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  selectedDate === todayStr
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowStr)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  selectedDate === tomorrowStr
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(dayAfterStr)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  selectedDate === dayAfterStr
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Day After
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Quick Summary Pill */}
          {data && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-medium">
                ● {data.summary.fullyVacantCount ?? data.summary.vacantNow} of {data.summary.totalResources} Seats Unbooked
              </span>
              {(data.summary.bookedSeatsCount ?? 0) > 0 && (
                <span className="px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 font-medium">
                  {data.summary.bookedSeatsCount} Booked • {data.summary.vacantNow} Free This Hour
                </span>
              )}
            </div>
          )}
        </div>

        {/* 4-Hour Shift Presets */}
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            Standard 4h Shifts:
          </span>
          {SHIFT_PRESETS.map((p) => {
            const isActive = activeShiftPreset === p.label;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  if (isActive) {
                    setActiveShiftPreset(null);
                  } else {
                    setActiveShiftPreset(p.label);
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  isActive
                    ? "bg-sky-500 text-white shadow-md shadow-sky-500/30"
                    : "bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Compartment Switcher & Vacant Only Filter */}
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          {/* Compartment Tabs: Boys / Girls / All */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 mr-1 flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-slate-400" /> Section:
            </span>
            <button
              type="button"
              onClick={() => setSelectedZone("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                selectedZone === "ALL"
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "bg-slate-900 text-slate-400 hover:bg-slate-800 border border-slate-800"
              }`}
            >
              All Sections
            </button>
            {(data?.zones || []).map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setSelectedZone(z.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  selectedZone === z.id
                    ? z.name.toLowerCase().includes("boys")
                      ? "bg-sky-500 text-white shadow-md shadow-sky-500/20"
                      : "bg-pink-500 text-white shadow-md shadow-pink-500/20"
                    : "bg-slate-900 text-slate-400 hover:bg-slate-800 border border-slate-800"
                }`}
              >
                {z.name}
              </button>
            ))}
          </div>

          {/* Only Vacant Filter */}
          <div>
            <button
              type="button"
              onClick={() => setOnlyVacantNow(!onlyVacantNow)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                onlyVacantNow
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-white"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Show Only Vacant Seats</span>
            </button>
          </div>
        </div>
      </div>

      {/* Legend & Instructions */}
      <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 px-1">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            <strong className="text-slate-200">Green:</strong> Vacant (Click to reserve shift)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/80" />
            <strong className="text-slate-200">Red:</strong> Booked Shift
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/80" />
            <strong className="text-slate-200">Yellow:</strong> Maintenance
          </span>
        </div>
        <div className="flex items-center gap-2 mt-1 sm:mt-0">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/20">
            Assigned Shift • Occupied Daily Until Released
          </span>
          <span className="text-[11px] text-slate-400">
            Ground Floor 24/7 Library
          </span>
        </div>
      </div>

      {/* Timeline Matrix View */}
      {loading ? (
        <div className="py-20 rounded-2xl bg-slate-900/50 border border-slate-800 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="h-7 w-7 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-400">Computing 24/7 seat vacancy...</p>
        </div>
      ) : filteredResources.length === 0 ? (
        <div className="py-16 rounded-2xl bg-slate-900/40 border border-slate-800 text-center space-y-2">
          <Info className="h-6 w-6 text-slate-400 mx-auto" />
          <h4 className="text-sm font-semibold text-white">No vacant seats available right now</h4>
          <p className="text-xs text-slate-400">Try selecting a different time shift or date.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <div className="min-w-[850px]">
              {/* Header: 24 Hours Ruler */}
              <div className="flex items-center border-b border-slate-800 bg-slate-950/60 sticky top-0 z-10">
                <div className="w-48 shrink-0 px-4 py-3 text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Seat Number
                </div>
                <div 
                  className="flex-1 gap-1 py-2.5 px-2"
                  style={{ display: "grid", gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
                >
                  {HOURS.map((h) => (
                    <div
                      key={h.hour}
                      className="text-center font-mono text-[10px] text-slate-400 hover:text-slate-200 transition"
                      title={h.label}
                    >
                      {h.short}
                    </div>
                  ))}
                </div>
              </div>

              {/* Rows for Each Seat with clean styling */}
              <div className="divide-y divide-slate-800/60 max-h-[600px] overflow-y-auto pr-1">
                {filteredResources.map((res) => {
                  const isSelected = selectedResourceId === res.resourceId;
                  const isBoys = res.code.startsWith("B-");

                  return (
                    <div
                      key={res.resourceId}
                      className={`flex items-center hover:bg-slate-800/40 transition group ${
                        isSelected ? "bg-indigo-950/30 border-l-4 border-indigo-500" : ""
                      }`}
                    >
                      {/* Left Column: Seat Code & Section */}
                      <div className="w-48 shrink-0 px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className={`font-mono font-bold text-sm transition ${
                            isBoys ? "text-sky-300" : "text-pink-300"
                          }`}>
                            {res.code}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {res.zoneName.replace(" Compartment", "")}
                          </span>
                        </div>

                        {res.isVacantNow && (
                          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" title="Vacant right now" />
                        )}
                      </div>

                      {/* Right Grid: 24 Clickable Hourly Blocks */}
                      <div 
                        className="flex-1 gap-1 p-1.5"
                        style={{ display: "grid", gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
                      >
                        {res.slots.map((slot) => {
                          const isHourSelected =
                            isSelected &&
                            selectedStartHour !== null &&
                            slot.hour >= selectedStartHour! &&
                            slot.hour < selectedStartHour! + selectedDuration;

                          let bgClass = "bg-emerald-500/20 hover:bg-emerald-500/40 border border-emerald-500/30 cursor-pointer";

                          if (slot.status === "BOOKED") {
                            bgClass = slot.isMyBooking
                              ? "bg-indigo-500/40 border border-indigo-500 text-white cursor-not-allowed"
                              : "bg-rose-500/30 border border-rose-500/40 cursor-not-allowed";
                          } else if (slot.status === "BLOCKED") {
                            bgClass = "bg-amber-500/30 border border-amber-500/40 cursor-not-allowed";
                          } else if (isHourSelected) {
                            bgClass = "bg-indigo-600 border border-indigo-400 ring-2 ring-indigo-400/50";
                          }

                          return (
                            <button
                              key={slot.hour}
                              type="button"
                              disabled={slot.status !== "VACANT"}
                              onClick={() => {
                                if (slot.status === "VACANT") {
                                  if (onSelectSlot) {
                                    onSelectSlot(res, slot.hour, selectedDuration);
                                  }
                                  setBookingTarget({
                                    resource: res,
                                    startHour: slot.hour,
                                    duration: selectedDuration,
                                  });
                                }
                              }}
                              title={`${res.code} at ${slot.label}: ${slot.status}${
                                slot.status === "VACANT" ? " (Click to select shift)" : ""
                              }`}
                              className={`h-7 rounded flex items-center justify-center text-[10px] font-mono transition-all duration-150 ${bgClass}`}
                            >
                              {slot.status === "VACANT" && (
                                <span className="opacity-0 group-hover:opacity-60 text-[9px] text-emerald-300">
                                  +
                                </span>
                              )}
                            </button>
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

      {/* Booking Quick Reservation Modal */}
      {bookingTarget && (
        <BookingModal
          isOpen={!!bookingTarget}
          onClose={() => setBookingTarget(null)}
          resource={bookingTarget.resource}
          dateStr={selectedDate}
          initialStartHour={bookingTarget.startHour}
          initialDuration={bookingTarget.duration}
          onBookingSuccess={() => {
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}

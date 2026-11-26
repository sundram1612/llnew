"use client";

import { useState } from "react";
import { Clock, Sun, Moon, Sunrise, Sunset, Sparkles, CheckCircle2, ShieldCheck, ArrowRight } from "lucide-react";
import Link from "next/link";

interface ShiftData {
  id: string;
  name: string;
  time: string;
  icon: typeof Sun;
  tag: string;
  accent: string;
  description: string;
  idealFor: string;
}

const SHIFTS: ShiftData[] = [
  {
    id: "morning",
    name: "Morning Shift",
    time: "08:00 AM – 12:00 PM",
    icon: Sunrise,
    tag: "Fresh Start",
    accent: "from-amber-500/20 to-orange-500/10 text-amber-300 border-amber-500/30",
    description: "Begin your day with maximum cognitive energy and natural morning tranquility.",
    idealFor: "Competitive exam revision, formula practice, problem solving",
  },
  {
    id: "afternoon",
    name: "Afternoon Shift",
    time: "12:00 PM – 04:00 PM",
    icon: Sun,
    tag: "Peak Focus",
    accent: "from-sky-500/20 to-blue-500/10 text-sky-300 border-sky-500/30",
    description: "Beat the afternoon slump in an air-cooled, distraction-free environment.",
    idealFor: "Reading comprehension, research papers, syllabus coverage",
  },
  {
    id: "evening",
    name: "Evening Shift",
    time: "04:00 PM – 08:00 PM",
    icon: Sunset,
    tag: "Post-Class",
    accent: "from-purple-500/20 to-indigo-500/10 text-purple-300 border-purple-500/30",
    description: "Consolidate your day's college lectures and complete daily practice problems.",
    idealFor: "Lecture notes recap, assignment completion, peer prep",
  },
  {
    id: "night",
    name: "Night Shift",
    time: "08:00 PM – 12:00 AM",
    icon: Moon,
    tag: "Prime Grind",
    accent: "from-indigo-500/20 to-blue-500/10 text-indigo-300 border-indigo-500/30",
    description: "The most popular study block. Quiet ambient lighting and steady concentration.",
    idealFor: "Mock tests, deep problem sets, distraction-free memorization",
  },
  {
    id: "late-night",
    name: "Late Night Shift",
    time: "12:00 AM – 04:00 AM",
    icon: Sparkles,
    tag: "Night Owl",
    accent: "from-fuchsia-500/20 to-purple-500/10 text-fuchsia-300 border-fuchsia-500/30",
    description: "Total silence. Continuous 24/7 ground floor access with 0 interruptions.",
    idealFor: "Night-owl scholars, marathon coding, undisturbed deep work",
  },
  {
    id: "dawn",
    name: "Dawn Shift",
    time: "04:00 AM – 08:00 AM",
    icon: Sunrise,
    tag: "Early Bird",
    accent: "from-emerald-500/20 to-teal-500/10 text-emerald-300 border-emerald-500/30",
    description: "Seize the quietest hours before the world wakes up. Pure mental clarity.",
    idealFor: "High-retention subjects, vocabulary, conceptual breakthroughs",
  },
];

export default function InteractiveShiftExplorer() {
  const [selectedShift, setSelectedShift] = useState<ShiftData>(SHIFTS[0]);

  return (
    <div className="p-6 sm:p-8 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-8 shadow-2xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold mb-2">
            <Clock className="h-3.5 w-3.5" />
            24-Hour Continuous Shift Simulator
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            How Library Shifts Work
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Standard 4-hour slots or flexible custom hours across the entire 24/7 day.
          </p>
        </div>

        <Link
          href="/login"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/30 transition self-start sm:self-auto"
        >
          Sign In to Book <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Shift Pills Switcher */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {SHIFTS.map((shift) => {
          const isSelected = selectedShift.id === shift.id;
          const Icon = shift.icon;

          return (
            <button
              key={shift.id}
              type="button"
              onClick={() => setSelectedShift(shift)}
              className={`p-3 rounded-2xl text-left border transition-all duration-200 flex flex-col justify-between h-24 ${
                isSelected
                  ? "bg-slate-800/90 border-indigo-500 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500/40"
                  : "bg-slate-950/60 border-slate-800/80 hover:bg-slate-800/50 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-4 w-4 ${isSelected ? "text-indigo-400" : "text-slate-400"}`} />
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-900/80 text-slate-400 border border-slate-800">
                  {shift.tag}
                </span>
              </div>
              <div>
                <p className={`text-xs font-bold truncate ${isSelected ? "text-white" : "text-slate-300"}`}>
                  {shift.name}
                </p>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                  {shift.time.split(" – ")[0]}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Shift Interactive Showcase Card */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-950 to-slate-900 border border-slate-800/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${selectedShift.accent} border flex items-center justify-center shadow-lg`}>
              <selectedShift.icon className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white">{selectedShift.name}</h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  4 Hours
                </span>
              </div>
              <p className="text-xs text-indigo-300 font-mono mt-0.5">{selectedShift.time}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/90 px-3 py-1.5 rounded-xl border border-slate-800">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Guaranteed Zero Conflict</span>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pt-1">
          {selectedShift.description}
        </p>

        <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-400">
            <span className="font-semibold text-slate-200">Recommended for:</span>
            <span className="text-indigo-200">{selectedShift.idealFor}</span>
          </div>
          <div className="text-[11px] text-slate-400">
            * Custom shift duration (1h to 8h) also supported after login
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Users, Shield, Clock, CheckCircle2, Sparkles, BookOpen, ChevronDown } from "lucide-react";

interface FAQItem {
  question: string;
  answer: string;
  category: "shifts" | "compartments" | "rules";
}

const FAQS: FAQItem[] = [
  {
    category: "shifts",
    question: "Can I choose any shift or only 4-hour shifts?",
    answer:
      "The standard shift is 4 hours (e.g. 08:00–12:00, 12:00–16:00, etc.), but our system is 100% dynamic. You can book custom vacant time slots (1h, 2h, 3h, 6h) anytime across the 24-hour day.",
  },
  {
    category: "compartments",
    question: "How are the Boys and Girls compartments arranged?",
    answer:
      "The library is located entirely on the Ground Floor and features two independent, dedicated compartments: 50 individual partitioned study desks for boys and 50 dedicated desks for girls.",
  },
  {
    category: "rules",
    question: "How does the 15-minute self check-in work?",
    answer:
      "Once your shift is booked, a Check-In button activates on your dashboard 15 minutes before your shift starts. Confirming your arrival marks your seat as active.",
  },
  {
    category: "rules",
    question: "What happens if two students try to book the exact same seat at the same second?",
    answer:
      "Our PostgreSQL backend enforces strict transaction-level collision locks. Even under simultaneous clicks, the database allows only one confirmed reservation and gracefully alerts the other student with nearby vacant options.",
  },
];

export default function InteractiveFeatures() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [activeTab, setActiveTab] = useState<"all" | "shifts" | "compartments" | "rules">("all");

  const filtered = activeTab === "all" ? FAQS : FAQS.filter((f) => f.category === activeTab);

  return (
    <div className="space-y-6">
      {/* Compartment Showcase Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Boys Compartment Card */}
        <div className="p-6 rounded-3xl bg-slate-900/70 border border-slate-800 hover:border-sky-500/40 transition space-y-4">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
              Ground Floor • Section A
            </span>
            <span className="text-xs font-mono text-slate-400">Seats B-01 to B-50</span>
          </div>
          <h3 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-sky-400" />
            Boys Study Compartment
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Quiet study hall equipped with individual divider desks, ergonomic seating, and continuous 24/7 shift availability.
          </p>
          <ul className="text-xs text-slate-300 space-y-2 pt-2 border-t border-slate-800/80">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>50 Individual Partitioned Study Desks</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>24/7 Day & Night Shift Access</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Strict Silence & Study Environment</span>
            </li>
          </ul>
        </div>

        {/* Girls Compartment Card */}
        <div className="p-6 rounded-3xl bg-slate-900/70 border border-slate-800 hover:border-pink-500/40 transition space-y-4">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-pink-500/10 text-pink-400 border border-pink-500/20">
              Ground Floor • Section B
            </span>
            <span className="text-xs font-mono text-slate-400">Seats G-01 to G-50</span>
          </div>
          <h3 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-pink-400" />
            Girls Study Compartment
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Dedicated safe study section with private partitioned desks, secure entry, and 24-hour shift reservations.
          </p>
          <ul className="text-xs text-slate-300 space-y-2 pt-2 border-t border-slate-800/80">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>50 Dedicated Partitioned Study Desks</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Secure, Dedicated Environment</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Round-the-Clock Shift Flexibility</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Interactive FAQ Accordion */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-white flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-indigo-400" />
              Frequently Asked Questions
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Everything you need to know about 24/7 seat booking and shift management.
            </p>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            {(["all", "shifts", "compartments", "rules"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition ${
                  activeTab === tab
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const isOpen = openIndex === idx;

            return (
              <div
                key={item.question}
                className="rounded-2xl bg-slate-950/70 border border-slate-800/80 overflow-hidden transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between text-xs sm:text-sm font-semibold text-white hover:text-indigo-300 transition"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform duration-200 shrink-0 ml-3 ${
                      isOpen ? "rotate-180 text-indigo-400" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs text-slate-400 leading-relaxed border-t border-slate-900 pt-3">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

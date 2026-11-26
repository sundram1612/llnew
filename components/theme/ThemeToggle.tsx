"use client";

import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? theme === "dark" : true;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className={`group relative inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-300 select-none ${
        isDark
          ? "bg-slate-800/80 hover:bg-slate-800 border-slate-700/80 text-slate-200 hover:border-amber-400/40 shadow-sm"
          : "bg-white hover:bg-slate-100 border-slate-200 text-slate-700 hover:border-indigo-300 shadow-sm"
      } ${className}`}
    >
      <span className="relative flex h-4 w-4 items-center justify-center overflow-hidden">
        <Sun
          className={`h-4 w-4 text-amber-500 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark
              ? "rotate-90 scale-0 opacity-0 absolute"
              : "rotate-0 scale-100 opacity-100 group-hover:rotate-12"
          }`}
        />
        <Moon
          className={`h-4 w-4 text-indigo-400 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark
              ? "rotate-0 scale-100 opacity-100 group-hover:-rotate-12"
              : "-rotate-90 scale-0 opacity-0 absolute"
          }`}
        />
      </span>
      <span className="hidden sm:inline tracking-tight">
        {isDark ? "Dark" : "Light"}
      </span>
    </button>
  );
}

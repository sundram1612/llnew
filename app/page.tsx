import { prisma } from "@/lib/db";
import { ensureLibraryBootstrapped } from "@/lib/db/bootstrap";
import { getCurrentUser } from "@/lib/auth/session";
import Link from "next/link";
import InteractiveShiftExplorer from "@/components/landing/InteractiveShiftExplorer";
import InteractiveFeatures from "@/components/landing/InteractiveFeatures";
import LogoutButton from "@/components/auth/LogoutButton";
import ThemeToggle from "@/components/theme/ThemeToggle";

export const dynamic = "force-dynamic";
import { 
  Building2, 
  Clock, 
  Sparkles, 
  MapPin, 
  Compass,
  User,
  ShieldCheck,
  ArrowRight,
  Users,
  CheckCircle2
} from "lucide-react";

export default async function HomePage() {
  await ensureLibraryBootstrapped();

  const [currentUser, zones, totalResources, activeBookings, location, settings] = await Promise.all([
    getCurrentUser(),
    prisma.zone.findMany({
      include: {
        resources: {
          where: { status: "ACTIVE" },
        },
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.resource.count({ where: { status: "ACTIVE" } }),
    prisma.booking.count({ where: { status: { in: ["CONFIRMED", "CHECKED_IN"] } } }),
    prisma.location.findFirst(),
    // Safe fallback for settings
    (prisma as unknown as { appSetting?: { findMany: () => Promise<Array<{ key: string; value: string }>> } })
      .appSetting?.findMany
      ? (prisma as unknown as { appSetting: { findMany: () => Promise<Array<{ key: string; value: string }>> } }).appSetting.findMany()
      : Promise.resolve([
          { key: "visible_seats_boys", value: "45" },
          { key: "visible_seats_girls", value: "45" },
        ]),
  ]);

  const boysLimit = settings.find((s) => s.key === "visible_seats_boys")?.value || "45";
  const girlsLimit = settings.find((s) => s.key === "visible_seats_girls")?.value || "45";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-sky-400 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Building2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                StudySpot
              </span>
              <span className="ml-2 px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full">
                24/7 Open
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            {currentUser ? (
              <div className="flex items-center gap-3">
                <Link
                  href={currentUser.role === "ADMIN" ? "/admin" : "/dashboard"}
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition"
                >
                  {currentUser.role === "ADMIN" ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-purple-400" />
                  ) : (
                    <User className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  <span>{currentUser.fullName}</span>
                </Link>

                <LogoutButton />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition flex items-center gap-1"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* Hero Section */}
        <section className="text-center sm:text-left space-y-5 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            Ground Floor 24/7 Study Space • Boys & Girls Compartments
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Reserve Your Study Shift{" "}
            <span className="bg-gradient-to-r from-sky-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
              Anytime, 24 Hours a Day
            </span>
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed">
            Choose standard 4-hour shifts or book any vacant time window. Dedicated Ground Floor sections 
            for boys and girls designed for peaceful, uninterrupted concentration.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {currentUser ? (
              <Link
                href={currentUser.role === "ADMIN" ? "/admin" : "/dashboard"}
                className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-xl shadow-indigo-600/30 transition flex items-center gap-2"
              >
                <span>Go to My Dashboard & View Seats</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-xl shadow-indigo-600/30 transition flex items-center gap-2"
                >
                  <span>Sign In to View & Book Seats</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  className="px-5 py-3 rounded-2xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-semibold transition"
                >
                  Create Student Account
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Live Overview Stats */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Library Facility</p>
              <h3 className="text-lg font-bold text-white mt-1 truncate">{location?.name || "Main Library"}</h3>
              <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                <MapPin className="h-3 w-3 text-sky-400" /> Ground Floor (24/7)
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Active Study Seats</p>
                <h3 className="text-2xl font-bold text-white mt-1">{totalResources}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                <Compass className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Boys: {boysLimit} • Girls: {girlsLimit}</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Compartments</p>
                <h3 className="text-2xl font-bold text-white mt-1">{zones.length}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Dedicated Boys & Girls Halls</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Active Bookings Today</p>
                <h3 className="text-2xl font-bold text-emerald-400 mt-1">{activeBookings}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Live reserved shifts today</p>
          </div>
        </section>

        {/* Interactive 24-Hour Shift Explorer */}
        <section>
          <InteractiveShiftExplorer />
        </section>

        {/* Interactive Compartment Showcase & FAQ */}
        <section>
          <InteractiveFeatures />
        </section>

        {/* Access Gateway Card */}
        <section className="p-8 rounded-3xl bg-gradient-to-r from-indigo-950/60 via-slate-900 to-slate-900 border border-indigo-500/30 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">
              Student & Admin Portal
            </span>
            <h3 className="text-2xl font-extrabold text-white">
              Ready to view live seat vacancies?
            </h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Seat availability and real-time 24-hour visual timelines are private to authenticated students and administrators.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {currentUser ? (
              <Link
                href="/dashboard"
                className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-xl shadow-indigo-600/30 transition flex items-center gap-2"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-xl shadow-indigo-600/30 transition flex items-center gap-2"
              >
                <span>Sign In to Continue</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-8 text-center text-xs text-slate-400">
        StudySpot • 24/7 Ground Floor Library Booking System
      </footer>
    </div>
  );
}

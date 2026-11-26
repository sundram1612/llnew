import { getCurrentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import AdminConsoleTabs from "@/components/admin/AdminConsoleTabs";
import LogoutButton from "@/components/auth/LogoutButton";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { 
  Building2, 
  Users, 
  Calendar, 
  Clock, 
  ShieldCheck, 
  CheckCircle2, 
  Compass,
  LayoutDashboard
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const settingsPromise = (prisma as unknown as { appSetting?: { findMany: () => Promise<Array<{ key: string; value: string }>> } })
    .appSetting?.findMany
    ? (prisma as unknown as { appSetting: { findMany: () => Promise<Array<{ key: string; value: string }>> } }).appSetting.findMany()
    : Promise.resolve([
        { key: "visible_seats_boys", value: "45" },
        { key: "visible_seats_girls", value: "45" },
      ]);

  const [totalStudents, totalActiveResources, totalBookings, settings] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.resource.count({ where: { status: "ACTIVE" } }),
    prisma.booking.count(),
    settingsPromise,
  ]);

  const boysLimit = parseInt(settings.find((s) => s.key === "visible_seats_boys")?.value || "45", 10);
  const girlsLimit = parseInt(settings.find((s) => s.key === "visible_seats_girls")?.value || "45", 10);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Admin Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
                <ShieldCheck className="h-5 w-5 text-white" />
              </div>
              <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                StudySpot
              </span>
            </Link>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded-full">
              Admin Console
            </span>
          </div>

          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Student View</span>
            </Link>
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-white">{user.fullName}</p>
              <p className="text-[11px] text-purple-400">Library Administrator</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Library Administration</h1>
          <p className="text-sm text-slate-400 mt-1">
            Ground Floor Facility • Boys & Girls Compartments • Live Seat & User Controls
          </p>
        </div>

        {/* Stats Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Registered Students</p>
                <h3 className="text-2xl font-bold text-white mt-1">{totalStudents}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Active student directory</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Active Visible Seats</p>
                <h3 className="text-2xl font-bold text-sky-400 mt-1">{totalActiveResources}</h3>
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
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Shift Bookings</p>
                <h3 className="text-2xl font-bold text-emerald-400 mt-1">{totalBookings}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Calendar className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Today & upcoming shifts</p>
          </div>
        </section>

        {/* Tabbed Admin Workstation */}
        <section>
          <AdminConsoleTabs initialBoys={boysLimit} initialGirls={girlsLimit} />
        </section>
      </main>
    </div>
  );
}

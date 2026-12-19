import { getCurrentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import TimelineGrid from "@/components/booking/TimelineGrid";
import LogoutButton from "@/components/auth/LogoutButton";
import ThemeToggle from "@/components/theme/ThemeToggle";

export const dynamic = "force-dynamic";
import MyBookingsList from "@/components/student/MyBookingsList";
import ProfileModalTrigger from "@/components/student/ProfileModalTrigger";
import { 
  Building2, 
  Calendar, 
  Clock, 
  ShieldCheck, 
  UserCheck, 
  ArrowRight, 
  Sparkles,
  Zap,
  CheckCircle2,
  MapPin
} from "lucide-react";

export default async function DashboardPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const isAdminPreview = user.role === "ADMIN";

  // Fetch student's upcoming bookings
  const myBookings = await prisma.booking.findMany({
    where: {
      userId: user.id,
      status: { in: ["CONFIRMED", "CHECKED_IN"] },
    },
    include: {
      resource: {
        include: {
          zone: true,
        },
      },
    },
    orderBy: { startsAt: "asc" },
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-sky-400 flex items-center justify-center shadow-lg shadow-indigo-500/20">
                <Building2 className="h-5 w-5 text-white" />
              </div>
              <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                StudySpot
              </span>
            </Link>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20 rounded-full">
              {isAdminPreview ? "Student View (Admin)" : "Student Portal"}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <ThemeToggle />
            {isAdminPreview && (
              <Link
                href="/admin"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-300 hover:text-white bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Console</span>
              </Link>
            )}
            <ProfileModalTrigger
              initialFullName={user.fullName}
              email={user.email}
              studentId={user.studentId}
              initialPhone={user.phone}
            />
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Welcome Banner */}
        <section className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/40 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium mb-3">
              <UserCheck className="h-3.5 w-3.5" />
              Student ID: {user.studentId || "Verified"}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Welcome back, {user.fullName}!
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Select standard 4-hour shifts or book any custom vacant slot 24/7.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#book-seat"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-lg shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <Sparkles className="h-4 w-4" />
              Book a Seat / Shift
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Quick Stats Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Upcoming Reservations</p>
                <h3 className="text-2xl font-bold text-white mt-1">{myBookings.length}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                <Calendar className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Active or confirmed for today</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Account Status</p>
                <h3 className="text-2xl font-bold text-emerald-400 mt-1 capitalize">{user.status.toLowerCase()}</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Full booking privileges active</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Default Shift Window</p>
                <h3 className="text-2xl font-bold text-indigo-400 mt-1">4 Hours</h3>
              </div>
              <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Custom vacant slots allowed</p>
          </div>
        </section>

        {/* My Bookings List */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Clock className="h-5 w-5 text-indigo-400" />
              My Upcoming Study Shifts
            </h2>
          </div>

          <MyBookingsList 
            initialBookings={myBookings.map((b) => ({
              id: b.id,
              reference: b.reference,
              startsAt: b.startsAt.toISOString(),
              endsAt: b.endsAt.toISOString(),
              status: b.status,
              notes: b.notes,
              resource: {
                code: b.resource.code,
                type: b.resource.type,
                zone: {
                  name: b.resource.zone.name,
                },
              },
            }))} 
          />
        </section>

        {/* Dynamic 24/7 Availability & Vacancy Timeline */}
        <section id="book-seat" className="space-y-4 pt-6 border-t border-slate-800 scroll-mt-20">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-400" />
              Available 24/7 Library Seats & Vacant Slots
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Select any date and choose your 4-hour shift or pick custom vacant time windows.
            </p>
          </div>

          <TimelineGrid />
        </section>
      </main>
    </div>
  );
}

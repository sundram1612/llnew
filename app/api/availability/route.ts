import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { generate24HourSlots, subtractIntervals, ResourceAvailability } from "@/lib/booking/availability";
import { getBusyIntervalForDay, createOngoingEndDate, ONGOING_END_YEAR } from "@/lib/booking/monthly";

/**
 * Silently upgrades any CONFIRMED/CHECKED_IN bookings that still use a
 * short/fixed endsAt (not year 2099) to the ongoing model.
 * This is a one-time background correction; subsequent calls are no-ops.
 */
async function autoMigrateLegacyBookings(): Promise<void> {
  try {
    const legacy = await prisma.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
        endsAt: { lt: new Date(ONGOING_END_YEAR, 0, 1) },
      },
      select: { id: true, startsAt: true, endsAt: true },
    });

    for (const b of legacy) {
      const durationMs = b.endsAt.getTime() - b.startsAt.getTime();
      const durationHours = Math.max(1, Math.round(durationMs / (1000 * 60 * 60)));
      const newEndsAt = createOngoingEndDate(b.startsAt, durationHours);
      await prisma.booking.update({ where: { id: b.id }, data: { endsAt: newEndsAt } });
    }
  } catch {
    // Non-fatal — availability continues even if migration fails
  }
}

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date"); // YYYY-MM-DD
    const zoneId = searchParams.get("zoneId");

    const session = await getSession();
    const currentUserId = session?.userId;

    // Auto-upgrade legacy (non-2099) bookings to the ongoing model (non-blocking, silent)
    void autoMigrateLegacyBookings();

    // Parse target day (default to today)
    const targetDate = dateParam ? new Date(`${dateParam}T00:00:00`) : new Date();
    const dayStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0);
    const dayEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);

    // Fetch dynamic seat capacity settings configured by admin (with safe fallback)
    const settingsPromise = (prisma as unknown as { appSetting?: { findMany: () => Promise<Array<{ key: string; value: string }>> } })
      .appSetting?.findMany
      ? (prisma as unknown as { appSetting: { findMany: () => Promise<Array<{ key: string; value: string }>> } }).appSetting.findMany()
      : Promise.resolve([
          { key: "visible_seats_boys", value: "45" },
          { key: "visible_seats_girls", value: "45" },
        ]);

    const [settings, zones] = await Promise.all([
      settingsPromise,
      prisma.zone.findMany({ orderBy: { sortOrder: "asc" } }),
    ]);

    const boysLimit = parseInt(settings.find((s) => s.key === "visible_seats_boys")?.value || "45", 10);
    const girlsLimit = parseInt(settings.find((s) => s.key === "visible_seats_girls")?.value || "45", 10);

    // Build resource filter
    const resourceFilter: Record<string, unknown> = {
      status: "ACTIVE",
    };

    if (zoneId && zoneId !== "ALL") {
      resourceFilter.zoneId = zoneId;
    }

    // Query resources and active bookings for the day
    // NOTE: For CONFIRMED/CHECKED_IN bookings we do NOT filter by endsAt >= dayStart
    // because ongoing bookings (endsAt = 2099) and legacy bookings must both be included.
    // The isHourInBookingShift check inside generate24HourSlots correctly limits which
    // hours are occupied for a given day regardless of the booking's stored date range.
    const [allResources, bookings, blocks] = await Promise.all([
      prisma.resource.findMany({
        where: resourceFilter,
        include: { zone: true },
        orderBy: [{ zone: { sortOrder: "asc" } }, { code: "asc" }],
      }),
      prisma.booking.findMany({
        where: {
          status: { in: ["CONFIRMED", "CHECKED_IN"] },
          // Include all active bookings — both ongoing (2099) and older fixed-date bookings.
          // The startsAt filter is kept to exclude future-scheduled bookings not yet started.
          startsAt: { lte: dayEnd },
        },
        select: {
          id: true,
          reference: true,
          resourceId: true,
          userId: true,
          startsAt: true,
          endsAt: true,
          status: true,
        },
      }),
      prisma.resourceBlock.findMany({
        where: {
          startsAt: { lte: dayEnd },
          endsAt: { gte: dayStart },
        },
      }),
    ]);

    // Enforce dynamic visible seat limit set by admin per compartment
    const resources = allResources.filter((res) => {
      const isBoys = res.zone.name.toLowerCase().includes("boys") || res.code.startsWith("B-");
      const seatNum = parseInt(res.code.replace(/^[A-Za-z]+-/, ""), 10) || 1;
      if (isBoys) {
        return seatNum <= boysLimit;
      } else {
        return seatNum <= girlsLimit;
      }
    });

    const now = new Date();

    // Map each resource to its dynamic 24-hour timeline and vacant intervals
    const availability: ResourceAvailability[] = resources.map((res) => {
      const resBookings = bookings.filter((b) => b.resourceId === res.id);
      const resBlocks = blocks.filter((b) => b.resourceId === res.id);

      const slots = generate24HourSlots(dayStart, resBookings, resBlocks, currentUserId);

      // Compute contiguous vacant intervals for this day
      const busyIntervals = [
        ...resBookings.flatMap((b) => getBusyIntervalForDay(b, dayStart)),
        ...resBlocks.map((b) => ({ start: b.startsAt, end: b.endsAt })),
      ];

      const free = subtractIntervals({ start: dayStart, end: dayEnd }, busyIntervals);

      const freeIntervals = free.map((f) => {
        const durationMinutes = Math.round((f.end.getTime() - f.start.getTime()) / (1000 * 60));
        const startHour = f.start.getHours().toString().padStart(2, "0");
        const startMin = f.start.getMinutes().toString().padStart(2, "0");
        const endHour = f.end.getHours().toString().padStart(2, "0");
        const endMin = f.end.getMinutes().toString().padStart(2, "0");

        return {
          start: `${startHour}:${startMin}`,
          end: `${endHour}:${endMin}`,
          durationMinutes,
        };
      });

      const currentHourSlot = slots.find((s) => s.hour === now.getHours());
      const isVacantNow = currentHourSlot ? currentHourSlot.status === "VACANT" : true;
      const hasBookedShift = slots.some((s) => s.status === "BOOKED");
      const isFullyVacant = slots.every((s) => s.status === "VACANT");
      const seatNum = parseInt(res.code.replace(/^[A-Za-z]+-/, ""), 10) || 1;

      return {
        resourceId: res.id,
        code: res.code,
        type: res.type,
        capacity: res.capacity,
        seatNumber: seatNum,
        notes: res.notes,
        zoneId: res.zoneId,
        zoneName: res.zone.name,
        isVacantNow,
        hasBookedShift,
        isFullyVacant,
        slots,
        freeIntervals,
      };
    });

    const totalSeats = availability.length;
    const vacantNowCount = availability.filter((a) => a.isVacantNow).length;
    const bookedSeatsCount = availability.filter((a) => (a as ResourceAvailability & { hasBookedShift?: boolean }).hasBookedShift).length;
    const fullyVacantCount = availability.filter((a) => (a as ResourceAvailability & { isFullyVacant?: boolean }).isFullyVacant).length;

    return NextResponse.json({
      date: targetDate.toISOString().split("T")[0],
      dayOfWeek: targetDate.toLocaleDateString("en-US", { weekday: "long" }),
      summary: {
        totalResources: totalSeats,
        vacantNow: vacantNowCount,
        fullyVacantCount,
        bookedSeatsCount,
        zonesCount: zones.length,
        boysVisible: boysLimit,
        girlsVisible: girlsLimit,
      },
      zones: zones.map((z) => ({
        id: z.id,
        name: z.name,
        floor: z.floor,
        description: z.description,
      })),
      resources: availability,
    });
  } catch (error) {
    console.error("Availability query error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to fetch 24/7 availability" } },
      { status: 500 }
    );
  }
}

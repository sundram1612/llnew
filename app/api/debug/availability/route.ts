import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isMultiDayOrOngoing, isHourInBookingShift } from "@/lib/booking/monthly";

export const dynamic = "force-dynamic";

/**
 * DEBUG ENDPOINT — remove after fix confirmed.
 * GET /api/debug/availability
 */
export async function GET() {
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const bookings = await prisma.booking.findMany({
    where: {
      status: { in: ["CONFIRMED", "CHECKED_IN"] },
      startsAt: { lte: dayEnd },
      endsAt: { gte: dayStart },
    },
    select: {
      id: true,
      reference: true,
      resourceId: true,
      startsAt: true,
      endsAt: true,
      status: true,
    },
    take: 20,
  });

  const currentHour = now.getHours();

  const debugInfo = {
    serverTime: now.toString(),
    serverUTC: now.toISOString(),
    timezoneOffset: now.getTimezoneOffset(),
    currentHour,
    dayStart: dayStart.toString(),
    dayEnd: dayEnd.toString(),
    totalActiveBookings: bookings.length,
    bookings: bookings.map((b) => {
      const isMultiDay = isMultiDayOrOngoing(b.startsAt, b.endsAt);
      const startHour = b.startsAt.getHours();
      const endHour = b.endsAt.getHours();
      const isCurrentHourBooked = isHourInBookingShift(currentHour, b);
      return {
        reference: b.reference,
        status: b.status,
        startsAt_raw: b.startsAt.toISOString(),
        startsAt_local: b.startsAt.toString(),
        startsAt_getHours: startHour,
        endsAt_raw: b.endsAt.toISOString(),
        endsAt_local: b.endsAt.toString(),
        endsAt_getHours: endHour,
        isMultiDay,
        isCurrentHourBooked,
        shiftStr: `${startHour.toString().padStart(2,"0")}:00-${endHour.toString().padStart(2,"0")}:00`,
      };
    }),
  };

  return NextResponse.json(debugInfo, { status: 200 });
}

import { prisma } from "@/lib/db";

export interface ReleaseResult {
  releasedCount: number;
  releasedBookings: {
    id: string;
    reference: string;
    seatCode: string;
    compartment: string;
    studentName: string;
    shiftTime: string;
  }[];
}

/**
 * Automatically releases seats where students failed to check in within the grace period (default 15 mins).
 * Marks the shift as NO_SHOW and frees the seat on the 24/7 availability timeline.
 */
export async function releaseNoShowBookings(graceMinutes: number = 15): Promise<ReleaseResult> {
  const now = new Date();

  // Find all active CONFIRMED bookings
  const confirmedBookings = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
    },
    include: {
      user: {
        select: {
          fullName: true,
          email: true,
        },
      },
      resource: {
        include: {
          zone: true,
        },
      },
    },
  });

  const releasedBookings: ReleaseResult["releasedBookings"] = [];

  for (const b of confirmedBookings) {
    const startHour = b.startsAt.getHours();
    const startMin = b.startsAt.getMinutes();
    const endHour = b.endsAt.getHours();
    const endMin = b.endsAt.getMinutes();

    // Shift start for today
    const shiftStartToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      startHour,
      startMin,
      0
    );

    const cutoffTime = new Date(shiftStartToday.getTime() + graceMinutes * 60 * 1000);

    // If current time is past the grace window and booking has no check-in
    if (now.getTime() > cutoffTime.getTime()) {
      // Check if current time is still relevant to today's shift (e.g. today's shift started)
      const isPastDayStart = now.getTime() >= shiftStartToday.getTime();

      if (isPastDayStart) {
        // Mark as NO_SHOW and vacate the shift
        await prisma.booking.update({
          where: { id: b.id },
          data: {
            status: "NO_SHOW",
            notes: b.notes ? `${b.notes} | Auto-released: No-show (> ${graceMinutes}m)` : `Auto-released: No-show (> ${graceMinutes}m)`,
          },
        });

        await prisma.auditLog.create({
          data: {
            action: "NO_SHOW_RELEASE",
            targetType: "BOOKING",
            targetId: b.id,
            details: `Auto-released Seat ${b.resource.code} (${b.resource.zone.name}) for ${b.user.fullName}. Student did not check in within ${graceMinutes} mins of shift start.`,
          },
        });

        const startStr = shiftStartToday.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
        const endStr = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMin).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

        releasedBookings.push({
          id: b.id,
          reference: b.reference,
          seatCode: b.resource.code,
          compartment: b.resource.zone.name,
          studentName: b.user.fullName,
          shiftTime: `${startStr} – ${endStr}`,
        });
      }
    }
  }

  return {
    releasedCount: releasedBookings.length,
    releasedBookings,
  };
}

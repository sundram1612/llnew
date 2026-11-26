import { prisma } from "@/lib/db";
import crypto from "crypto";
import { doDailyShiftsOverlap } from "./monthly";

export function generateBookingReference(): string {
  const code = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BK-${code}`;
}

export interface CreateBookingParams {
  userId: string;
  resourceId: string;
  startsAt: Date;
  endsAt: Date;
  notes?: string;
  source?: "WEB" | "ADMIN" | "WALK_IN";
}

export async function createBookingService({
  userId,
  resourceId,
  startsAt,
  endsAt,
  notes,
  source = "WEB",
}: CreateBookingParams) {
  if (endsAt <= startsAt) {
    throw new Error("Shift end time must be after start time");
  }

  // Execute in an atomic transaction to guarantee no race conditions or double bookings
  return await prisma.$transaction(async (tx) => {
    // 1. Verify seat is ACTIVE
    const resource = await tx.resource.findUnique({
      where: { id: resourceId },
      include: { zone: true },
    });

    if (!resource || resource.status !== "ACTIVE") {
      throw new Error("This seat is currently not available for reservation");
    }

    // 2. Check for conflicting active bookings (CONFIRMED or CHECKED_IN)
    const existingBookings = await tx.booking.findMany({
      where: {
        resourceId,
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
    });

    const newStartHour = startsAt.getHours();
    const newEndHour = endsAt.getHours();

    const conflictingBooking = existingBookings.find((b) =>
      doDailyShiftsOverlap(b.startsAt.getHours(), b.endsAt.getHours(), newStartHour, newEndHour)
    );

    if (conflictingBooking) {
      throw new Error("This seat has already been booked for this daily shift interval during this monthly period. Please pick another vacant seat or time.");
    }

    // 3. Check for maintenance blocks
    const existingBlocks = await tx.resourceBlock.findMany({
      where: {
        resourceId,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
    });

    const conflictingBlock = existingBlocks.find((b) =>
      doDailyShiftsOverlap(b.startsAt.getHours(), b.endsAt.getHours(), newStartHour, newEndHour)
    );

    if (conflictingBlock) {
      throw new Error(`This seat is scheduled for maintenance: ${conflictingBlock.reason}`);
    }

    // 4. Generate unique reference
    let reference = generateBookingReference();
    let isUnique = false;
    while (!isUnique) {
      const existing = await tx.booking.findUnique({ where: { reference } });
      if (!existing) isUnique = true;
      else reference = generateBookingReference();
    }

    // 5. Create the confirmed booking
    const booking = await tx.booking.create({
      data: {
        reference,
        userId,
        resourceId,
        startsAt,
        endsAt,
        notes: notes?.trim() || null,
        status: "CONFIRMED",
        source,
      },
      include: {
        resource: {
          include: { zone: true },
        },
      },
    });

    // 6. Audit log
    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "CREATE_BOOKING",
        targetType: "BOOKING",
        targetId: booking.id,
        details: `Booked ${resource.code} (${resource.zone.name}) from ${startsAt.toISOString()} to ${endsAt.toISOString()}`,
      },
    });

    return booking;
  });
}

export async function checkInBookingService(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { resource: true },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  if (booking.userId !== userId) {
    throw new Error("Unauthorized to check into this booking");
  }

  if (booking.status === "CHECKED_IN") {
    return booking; // already checked in
  }

  if (booking.status !== "CONFIRMED") {
    throw new Error(`Cannot check in. Current booking status is ${booking.status}`);
  }

  const now = new Date();
  const fifteenMinutesBefore = new Date(booking.startsAt.getTime() - 15 * 60 * 1000);

  // Allowed from 15 mins before start until end of shift
  if (now < fifteenMinutesBefore) {
    throw new Error("Check-in opens 15 minutes before your shift starts");
  }

  if (now > booking.endsAt) {
    throw new Error("This shift has already ended");
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: "CHECKED_IN",
      checkedInAt: now,
    },
    include: {
      resource: { include: { zone: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: userId,
      action: "CHECK_IN",
      targetType: "BOOKING",
      targetId: booking.id,
      details: `Checked into seat ${booking.resource.code}`,
    },
  });

  return updated;
}

export async function cancelBookingService(bookingId: string, userId: string, reason?: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { resource: true },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  if (booking.userId !== userId) {
    throw new Error("Unauthorized to cancel this booking");
  }

  if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(booking.status)) {
    throw new Error(`Cannot cancel. Booking is already ${booking.status.toLowerCase()}`);
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelledBy: userId,
      notes: reason ? `${booking.notes ? booking.notes + " | " : ""}Cancelled: ${reason}` : booking.notes,
    },
    include: {
      resource: { include: { zone: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: userId,
      action: "CANCEL_BOOKING",
      targetType: "BOOKING",
      targetId: booking.id,
      details: `Cancelled reservation for seat ${booking.resource.code}`,
    },
  });

  return updated;
}
